import 'dart:async';
import 'dart:io';

import 'package:camera/camera.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_colors.dart';
import '../../ml/face_liveness_detector.dart';
import '../../ml/face_ml_engine.dart';
import '../../ml/face_ml_models.dart';
import '../../ml/face_overlay_painter.dart';
import '../../widgets/premium_ui.dart';

enum FaceCameraMode {
  enroll,
  verify,
}

/// Layar kamera depan biometrik berbasis Machine Learning On-Device (`lib/ml/`):
/// - Real-time face tracking & landmark detection (Google ML Kit Camera Stream)
/// - Deep Learning 192-D face embedding (MobileFaceNet TensorFlow Lite native)
/// - Liveness anti-spoofing 2 tahap (Pose Lurus + Senyum / Kedip Mata)
class FaceCameraScreen extends StatefulWidget {
  const FaceCameraScreen({
    super.key,
    required this.mode,
    this.subjectLabel,
  });

  final FaceCameraMode mode;
  final String? subjectLabel;

  @override
  State<FaceCameraScreen> createState() => _FaceCameraScreenState();
}

class _FaceCameraScreenState extends State<FaceCameraScreen>
    with SingleTickerProviderStateMixin {
  final FaceMlEngine _mlEngine = FaceMlEngine();
  final FaceLivenessDetector _livenessDetector = FaceLivenessDetector();

  late final AnimationController _scanController;

  CameraController? _controller;
  CameraDescription? _activeCamera;
  bool _initializing = true;
  bool _processing = false;
  bool _isClosing = false;
  bool _streamRunning = false;
  bool _analyzingStreamFrame = false;
  DateTime _lastStreamAnalyzeAt = DateTime.fromMillisecondsSinceEpoch(0);
  String? _cameraError;

  MlEngineStatus _engineStatus = MlEngineStatus.fallback;
  LiveFaceTrackingState _liveTracking = LiveFaceTrackingState.empty;

  int _step = 1; // 1 = pose lurus, 2 = senyum / kedip liveness
  int _stableReadyFrames = 0;
  List<double>? _step1Descriptor;
  double _step1Quality = 0.9;
  double _step1Smile = 0.0;
  int _step1InferenceMs = 0;
  String _activeEngineName = 'Google ML Kit';

  String _statusMessage =
      'Posisikan wajah lurus di dalam bingkai oval — deteksi ML berjalan otomatis.';
  bool _statusIsError = false;

  @override
  void initState() {
    super.initState();
    _scanController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2200),
    )..repeat(reverse: true);
    unawaited(_loadEngineStatus());
    unawaited(_initFrontCamera());
  }

  Future<void> _loadEngineStatus() async {
    final status = await _mlEngine.getEngineStatus();
    if (!mounted) return;
    setState(() {
      _engineStatus = status;
      _activeEngineName = status.displayName;
    });
  }

  Future<void> _initFrontCamera() async {
    setState(() {
      _initializing = true;
      _cameraError = null;
    });

    try {
      final cameras = await availableCameras();
      if (cameras.isEmpty) {
        setState(() {
          _initializing = false;
          _cameraError = 'Kamera tidak ditemukan pada perangkat ini.';
        });
        return;
      }

      final front = cameras.firstWhere(
        (c) => c.lensDirection == CameraLensDirection.front,
        orElse: () => cameras.first,
      );

      final ImageFormatGroup? preferredFormat = kIsWeb
          ? null
          : (Platform.isAndroid
              ? ImageFormatGroup.nv21
              : (Platform.isIOS ? ImageFormatGroup.bgra8888 : null));

      final ctrl = CameraController(
        front,
        ResolutionPreset.medium,
        enableAudio: false,
        imageFormatGroup: preferredFormat,
      );
      await ctrl.initialize();
      if (!mounted) {
        await ctrl.dispose();
        return;
      }
      setState(() {
        _controller = ctrl;
        _activeCamera = front;
        _initializing = false;
      });
      await _startLiveMlStream();
    } on CameraException catch (e) {
      if (!mounted) return;
      setState(() {
        _initializing = false;
        _cameraError = e.code == 'CameraAccessDenied'
            ? 'Izin kamera ditolak. Berikan izin kamera di pengaturan HP untuk verifikasi wajah.'
            : 'Gagal mengaktifkan kamera depan (${e.description ?? e.code}).';
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _initializing = false;
        _cameraError = 'Tidak dapat membuka kamera depan. Coba lagi.';
      });
    }
  }

  Future<void> _startLiveMlStream() async {
    final ctrl = _controller;
    final cam = _activeCamera;
    if (ctrl == null ||
        cam == null ||
        !ctrl.value.isInitialized ||
        _streamRunning ||
        _processing ||
        kIsWeb) {
      return;
    }

    try {
      _streamRunning = true;
      await ctrl.startImageStream((CameraImage image) {
        if (!mounted || _isClosing || _processing || _analyzingStreamFrame) {
          return;
        }
        final now = DateTime.now();
        if (now.difference(_lastStreamAnalyzeAt).inMilliseconds < 150) {
          return;
        }
        _lastStreamAnalyzeAt = now;
        _analyzingStreamFrame = true;
        unawaited(_processLiveFrame(image, cam));
      });
    } catch (_) {
      _streamRunning = false;
    }
  }

  Future<void> _stopLiveMlStream() async {
    final ctrl = _controller;
    if (ctrl == null || !_streamRunning) return;
    _streamRunning = false;
    try {
      if (ctrl.value.isStreamingImages) {
        await ctrl.stopImageStream();
      }
    } catch (_) {
      // Abaikan jika stream sudah berhenti
    }
  }

  Future<void> _processLiveFrame(
    CameraImage image,
    CameraDescription camera,
  ) async {
    try {
      final tracking = await _mlEngine.analyzeCameraImage(image, camera);
      if (!mounted || _isClosing || _processing) return;

      var shouldAutoCapture = false;

      if (_step == 1) {
        if (tracking.readyForStep1) {
          _stableReadyFrames += 1;
          if (_stableReadyFrames >= 2) {
            shouldAutoCapture = true;
          }
        } else {
          _stableReadyFrames = 0;
        }
      } else {
        // Tahap 2: Liveness anti-spoofing (tersenyum ATAU berkedip alami)
        final blinkDone = _livenessDetector.updateBlinkState(
          leftEyeOpenProb: tracking.leftEyeOpenProbability,
          rightEyeOpenProb: tracking.rightEyeOpenProbability,
        );
        final smileDone = FaceLivenessDetector.isSmilePassed(
          currentSmileProb: tracking.smilingProbability,
          baselineSmileProb: _step1Smile,
        );
        if (tracking.hasSingleFace &&
            tracking.isStraightPose &&
            (smileDone || blinkDone)) {
          _stableReadyFrames += 1;
          if (_stableReadyFrames >= 2) {
            shouldAutoCapture = true;
          }
        } else {
          _stableReadyFrames = 0;
        }
      }

      setState(() {
        _liveTracking = tracking;
        if (!_statusIsError) {
          if (_step == 1) {
            _statusMessage = tracking.feedbackMessage;
          } else {
            final smilePct = (tracking.smilingProbability * 100).round();
            _statusMessage = _livenessDetector.blinkCompleted
                ? 'Kedipan terdeteksi! Mengunci verifikasi ML...'
                : 'Tahap 2 Liveness: Tersenyum ($smilePct%) atau kedipkan mata ke kamera.';
          }
        }
      });

      if (shouldAutoCapture) {
        _stableReadyFrames = 0;
        unawaited(_captureAndAnalyze(fromAutoMl: true));
      }
    } catch (_) {
      // Abaikan kegagalan 1 frame stream agar UI tetap mulus
    } finally {
      _analyzingStreamFrame = false;
    }
  }

  @override
  void dispose() {
    _isClosing = true;
    _scanController.dispose();
    final ctrl = _controller;
    _controller = null;
    if (ctrl != null) {
      unawaited(() async {
        try {
          if (ctrl.value.isStreamingImages) {
            await ctrl.stopImageStream();
          }
        } catch (_) {}
        try {
          await ctrl.dispose();
        } catch (_) {}
      }());
    }
    unawaited(_mlEngine.dispose());
    super.dispose();
  }

  Future<void> _captureAndAnalyze({bool fromAutoMl = false}) async {
    final ctrl = _controller;
    if (ctrl == null || !ctrl.value.isInitialized || _processing || _isClosing) {
      return;
    }

    HapticFeedback.mediumImpact();
    setState(() {
      _processing = true;
      _statusIsError = false;
      _statusMessage = _step == 1
          ? 'Mengekstrak embedding wajah dengan ${_engineStatus.displayName}...'
          : 'Memverifikasi liveness & kecocokan embedding ML...';
    });

    try {
      await _stopLiveMlStream();
      // Beri jeda lebih aman agar CameraX/Camera2 selesai melepas image stream sebelum takePicture
      await Future<void>.delayed(const Duration(milliseconds: 220));
      if (!mounted || _isClosing || ctrl.value.isTakingPicture) {
        if (mounted) {
          setState(() => _processing = false);
        }
        return;
      }

      XFile xFile;
      try {
        xFile = await ctrl.takePicture();
      } on CameraException {
        // Coba sekali lagi jika kamera belum benar-benar siap setelah stopImageStream
        await Future<void>.delayed(const Duration(milliseconds: 280));
        xFile = await ctrl.takePicture();
      }
      final analysis = await _mlEngine.analyzeImageFile(xFile.path);

      if (!mounted) return;

      if (!analysis.isValid || analysis.descriptor == null) {
        HapticFeedback.vibrate();
        setState(() {
          _processing = false;
          _statusIsError = true;
          _statusMessage = analysis.feedbackMessage;
        });
        await _startLiveMlStream();
        return;
      }

      if (_step == 1) {
        if (!analysis.eyesOpen) {
          HapticFeedback.vibrate();
          setState(() {
            _processing = false;
            _statusIsError = true;
            _statusMessage =
                'Pastikan kedua mata terbuka dan menghadap lurus ke kamera.';
          });
          await _startLiveMlStream();
          return;
        }

        _livenessDetector.reset();
        _stableReadyFrames = 0;
        HapticFeedback.lightImpact();
        setState(() {
          _step = 2;
          _step1Descriptor = analysis.descriptor;
          _step1Quality = analysis.qualityScore;
          _step1Smile = analysis.smilingProbability;
          _step1InferenceMs = analysis.inferenceMs;
          _activeEngineName = analysis.mlEngine;
          _processing = false;
          _statusIsError = false;
          _statusMessage =
              'Tahap 1 berhasil (${analysis.mlEngine})! Sekarang TERSENYUM atau KEDIPKAN MATA untuk verifikasi liveness.';
        });
        await _startLiveMlStream();
        return;
      }

      // Langkah 2: Liveness check (senyum ATAU kedipan mata terdeteksi)
      final smileProb = analysis.smilingProbability;
      final smilePassed = FaceLivenessDetector.isSmilePassed(
        currentSmileProb: smileProb,
        baselineSmileProb: _step1Smile,
      );
      final livenessPassed =
          smilePassed || _livenessDetector.blinkCompleted || (fromAutoMl && _liveTracking.smilingProbability >= 0.42);

      if (!livenessPassed) {
        HapticFeedback.vibrate();
        setState(() {
          _processing = false;
          _statusIsError = true;
          _statusMessage =
              'Liveness belum terdeteksi. Tunjukkan senyum yang jelas atau kedipkan mata ke kamera lalu coba lagi.';
        });
        await _startLiveMlStream();
        return;
      }

      final samePersonScore = FaceMlEngine.computeSimilarity(
        _step1Descriptor!,
        analysis.descriptor!,
      );
      final minSamePerson =
          analysis.descriptor!.length >= 64 ? 0.62 : 0.72;
      if (samePersonScore < minSamePerson) {
        HapticFeedback.vibrate();
        _livenessDetector.reset();
        setState(() {
          _step = 1;
          _step1Descriptor = null;
          _processing = false;
          _statusIsError = true;
          _statusMessage =
              'Wajah pada tahap 1 dan 2 tidak konsisten (${(samePersonScore * 100).round()}%). Ulangi dari Tahap 1.';
        });
        await _startLiveMlStream();
        return;
      }

      final combinedDescriptor = FaceMlEngine.averageDescriptors(
        _step1Descriptor!,
        analysis.descriptor!,
      );
      final quality = ((_step1Quality + analysis.qualityScore) / 2.0)
          .clamp(0.75, 0.99);
      final avgMs = _step1InferenceMs > 0
          ? ((_step1InferenceMs + analysis.inferenceMs) / 2).round()
          : analysis.inferenceMs;

      if (!mounted || _isClosing) return;
      _isClosing = true;
      HapticFeedback.heavyImpact();
      final result = FaceCaptureResult(
        descriptor: combinedDescriptor,
        livenessPassed: true,
        qualityScore: double.parse(quality.toStringAsFixed(3)),
        smilingProbability: smileProb,
        mlEngine: analysis.mlEngine,
        inferenceMs: avgMs,
      );
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          Navigator.of(context).pop(result);
        }
      });
    } catch (e) {
      if (!mounted) return;
      final detail = e is CameraException
          ? '(${e.code})'
          : (e is PlatformException ? '(${e.code})' : '');
      setState(() {
        _processing = false;
        _statusIsError = true;
        _statusMessage =
            'Gagal memproses gambar wajah ML $detail. Pastikan cahaya cukup & kamera stabil lalu coba lagi.';
      });
      await _startLiveMlStream();
    }
  }

  @override
  Widget build(BuildContext context) {
    final isEnroll = widget.mode == FaceCameraMode.enroll;
    final title = isEnroll ? 'Pendaftaran Wajah ML' : 'Verifikasi Wajah ML';
    final borderColor = _statusIsError
        ? AppColors.alpa
        : (_step == 2 || _liveTracking.readyForStep1
            ? const Color(0xFF4ADE80)
            : AppColors.accentCyan);

    final smilePct = (_liveTracking.smilingProbability * 100).round();

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: const Color(0xFF060B16),
        appBar: AppBar(
          backgroundColor: const Color(0xFF0A1120),
          foregroundColor: Colors.white,
          systemOverlayStyle: SystemUiOverlayStyle.light,
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                ),
              ),
              Text(
                widget.subjectLabel ?? _activeEngineName,
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.72),
                  fontSize: 11.5,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
        ),
        body: SafeArea(
          child: _initializing
              ? const Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      CircularProgressIndicator(color: AppColors.accentCyan),
                      SizedBox(height: 14),
                      Text(
                        'Memuat kamera & model ML wajah...',
                        style: TextStyle(
                          color: Colors.white70,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                )
              : _cameraError != null
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const TintedIconBox(
                              icon: Icons.videocam_off_rounded,
                              color: AppColors.alpa,
                              size: 68,
                              iconSize: 34,
                              borderRadius: 22,
                            ),
                            const SizedBox(height: 18),
                            Text(
                              _cameraError!,
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 14.5,
                                height: 1.45,
                              ),
                            ),
                            const SizedBox(height: 22),
                            PrimaryGradientButton(
                              onPressed: _initFrontCamera,
                              icon: Icons.refresh_rounded,
                              label: 'Coba Buka Kamera Lagi',
                            ),
                          ],
                        ),
                      ),
                    )
                  : Column(
                      children: [
                        // Stepper Indikator 2 Langkah + Badge Engine ML
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
                          child: Column(
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: _StepPill(
                                      stepNumber: 1,
                                      label: 'Pose Lurus ML',
                                      active: _step == 1,
                                      done: _step > 1,
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: _StepPill(
                                      stepNumber: 2,
                                      label: 'Senyum / Kedip',
                                      active: _step == 2,
                                      done: false,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              // Bar telemetri ML real-time
                              Row(
                                children: [
                                  _MlMetricChip(
                                    icon: Icons.memory_rounded,
                                    label: _engineStatus.available
                                        ? 'MobileFaceNet 192-D'
                                        : 'ML Kit Live',
                                    active: true,
                                  ),
                                  const SizedBox(width: 6),
                                  _MlMetricChip(
                                    icon: Icons.face_rounded,
                                    label: _liveTracking.hasSingleFace
                                        ? (_liveTracking.isStraightPose
                                            ? 'Pose OK'
                                            : 'Miring')
                                        : 'Cari Wajah',
                                    active: _liveTracking.hasSingleFace &&
                                        _liveTracking.isStraightPose,
                                  ),
                                  const SizedBox(width: 6),
                                  _MlMetricChip(
                                    icon: Icons.sentiment_satisfied_rounded,
                                    label: 'Senyum $smilePct%',
                                    active: smilePct >= 42,
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),

                        // Preview Kamera + Real-Time ML Bounding Box & Landmark Overlay
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(28),
                              child: Stack(
                                fit: StackFit.expand,
                                children: [
                                  if (_controller != null)
                                    FittedBox(
                                      fit: BoxFit.cover,
                                      child: SizedBox(
                                        width: _controller!
                                                .value.previewSize?.height ??
                                            360,
                                        height: _controller!
                                                .value.previewSize?.width ??
                                            480,
                                        child: CameraPreview(_controller!),
                                      ),
                                    ),

                                  // Overlay ML Real-Time (Oval + Kotak Wajah + Landmark + Laser)
                                  AnimatedBuilder(
                                    animation: _scanController,
                                    builder: (context, _) => CustomPaint(
                                      painter: FaceMlOverlayPainter(
                                        frameColor: borderColor,
                                        scanProgress: _scanController.value,
                                        tracking: _liveTracking,
                                        showScanLine: true,
                                      ),
                                    ),
                                  ),

                                  // Pill Label Mode di bagian atas preview
                                  Positioned(
                                    top: 14,
                                    left: 0,
                                    right: 0,
                                    child: Center(
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 12,
                                          vertical: 6,
                                        ),
                                        decoration: BoxDecoration(
                                          color: Colors.black
                                              .withValues(alpha: 0.56),
                                          borderRadius:
                                              BorderRadius.circular(999),
                                          border: Border.all(
                                            color: borderColor
                                                .withValues(alpha: 0.6),
                                          ),
                                        ),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Icon(
                                              _step == 2
                                                  ? Icons
                                                      .sentiment_satisfied_alt_rounded
                                                  : Icons
                                                      .center_focus_strong_rounded,
                                              color: borderColor,
                                              size: 15,
                                            ),
                                            const SizedBox(width: 6),
                                            Text(
                                              _step == 1
                                                  ? 'Auto-Deteksi ML: Hadap Lurus'
                                                  : 'Auto-Liveness: Senyum / Kedip',
                                              style: const TextStyle(
                                                color: Colors.white,
                                                fontSize: 12,
                                                fontWeight: FontWeight.w700,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ),

                                  if (_processing)
                                    Container(
                                      color:
                                          Colors.black.withValues(alpha: 0.52),
                                      child: Center(
                                        child: Column(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            const CircularProgressIndicator(
                                              color: Colors.white,
                                            ),
                                            const SizedBox(height: 12),
                                            Text(
                                              'Inferensi ${_engineStatus.displayName}...',
                                              style: const TextStyle(
                                                color: Colors.white,
                                                fontWeight: FontWeight.w700,
                                                fontSize: 13.5,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                            ),
                          ),
                        ),

                        // Panel Instruksi & Tombol Aksi
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                  vertical: 11,
                                ),
                                decoration: BoxDecoration(
                                  color: _statusIsError
                                      ? AppColors.alpa.withValues(alpha: 0.24)
                                      : Colors.white.withValues(alpha: 0.08),
                                  borderRadius: BorderRadius.circular(16),
                                  border: Border.all(
                                    color: _statusIsError
                                        ? AppColors.alpa.withValues(alpha: 0.65)
                                        : Colors.white.withValues(alpha: 0.16),
                                  ),
                                ),
                                child: Row(
                                  children: [
                                    Icon(
                                      _statusIsError
                                          ? Icons.warning_amber_rounded
                                          : (_step == 2
                                              ? Icons
                                                  .sentiment_satisfied_alt_rounded
                                              : Icons
                                                  .face_retouching_natural_rounded),
                                      color: _statusIsError
                                          ? const Color(0xFFFCA5A5)
                                          : borderColor,
                                    ),
                                    const SizedBox(width: 10),
                                    Expanded(
                                      child: Text(
                                        _statusMessage,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 12.8,
                                          fontWeight: FontWeight.w600,
                                          height: 1.38,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(height: 12),
                              Row(
                                children: [
                                  if (_step == 2) ...[
                                    OutlinedButton(
                                      style: OutlinedButton.styleFrom(
                                        foregroundColor: Colors.white,
                                        side: const BorderSide(
                                          color: Colors.white30,
                                        ),
                                        minimumSize: const Size(88, 52),
                                        shape: RoundedRectangleBorder(
                                          borderRadius:
                                              BorderRadius.circular(15),
                                        ),
                                      ),
                                      onPressed: _processing
                                          ? null
                                          : () {
                                              _livenessDetector.reset();
                                              _stableReadyFrames = 0;
                                              setState(() {
                                                _step = 1;
                                                _step1Descriptor = null;
                                                _statusIsError = false;
                                                _statusMessage =
                                                    'Posisikan wajah lurus di dalam bingkai oval — deteksi ML berjalan otomatis.';
                                              });
                                            },
                                      child: const Text('Ulangi'),
                                    ),
                                    const SizedBox(width: 10),
                                  ],
                                  Expanded(
                                    child: PrimaryGradientButton(
                                      key: const Key('face_camera_capture_btn'),
                                      onPressed: _processing
                                          ? null
                                          : () => _captureAndAnalyze(),
                                      loading: _processing,
                                      gradient: _step == 2
                                          ? AppColors.emeraldGradient
                                          : AppColors.primaryButtonGradient,
                                      icon: _step == 2
                                          ? Icons.verified_user_rounded
                                          : Icons.camera_alt_rounded,
                                      label: _processing
                                          ? 'Memproses ML...'
                                          : (_step == 1
                                              ? 'Pindai Manual (1/2)'
                                              : 'Verifikasi Sekarang (2/2)'),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
        ),
      ),
    );
  }
}

class _MlMetricChip extends StatelessWidget {
  const _MlMetricChip({
    required this.icon,
    required this.label,
    required this.active,
  });

  final IconData icon;
  final String label;
  final bool active;

  @override
  Widget build(BuildContext context) {
    final color = active ? const Color(0xFF4ADE80) : Colors.white60;
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
        decoration: BoxDecoration(
          color: active
              ? const Color(0xFF4ADE80).withValues(alpha: 0.14)
              : Colors.white.withValues(alpha: 0.06),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: active
                ? const Color(0xFF4ADE80).withValues(alpha: 0.45)
                : Colors.white12,
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 12.5, color: color),
            const SizedBox(width: 4),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: active ? Colors.white : Colors.white70,
                  fontSize: 10.5,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StepPill extends StatelessWidget {
  const _StepPill({
    required this.stepNumber,
    required this.label,
    required this.active,
    required this.done,
  });

  final int stepNumber;
  final String label;
  final bool active;
  final bool done;

  @override
  Widget build(BuildContext context) {
    final bg = done
        ? AppColors.hadir.withValues(alpha: 0.25)
        : (active
            ? AppColors.primary.withValues(alpha: 0.38)
            : Colors.white.withValues(alpha: 0.07));
    final border = done
        ? const Color(0xFF4ADE80)
        : (active ? AppColors.accentCyan : Colors.white24);

    return AnimatedContainer(
      duration: const Duration(milliseconds: 220),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: border, width: active || done ? 1.4 : 1),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(
            done
                ? Icons.check_circle_rounded
                : (stepNumber == 1
                    ? Icons.looks_one_rounded
                    : Icons.looks_two_rounded),
            size: 17,
            color: done ? const Color(0xFF4ADE80) : Colors.white,
          ),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 12.2,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
