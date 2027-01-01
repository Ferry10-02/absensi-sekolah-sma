import 'dart:io';
import 'dart:math' as math;

import 'package:camera/camera.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:google_mlkit_face_detection/google_mlkit_face_detection.dart';

import 'face_liveness_detector.dart';
import 'face_ml_models.dart';

/// Mesin Machine Learning On-Device khusus SIPSI Student (`lib/ml/`):
/// 1. Google ML Kit Face Detection (real-time stream + landmark + pose + liveness)
/// 2. MobileFaceNet CNN TensorFlow Lite 192-D (native Android via `id.sch.sipsi/face_ml`)
/// 3. Fallback aman 12-D geometri landmark bila dijalankan di lingkungan non-Android / unit test.
class FaceMlEngine {
  FaceMlEngine({
    FaceDetector? detector,
    FaceDetector? liveDetector,
  })  : _accurateDetector = detector ??
            FaceDetector(
              options: FaceDetectorOptions(
                enableLandmarks: true,
                enableClassification: true,
                enableContours: false,
                minFaceSize: 0.12,
                performanceMode: FaceDetectorMode.accurate,
              ),
            ),
        _liveDetector = liveDetector ??
            FaceDetector(
              options: FaceDetectorOptions(
                enableLandmarks: true,
                enableClassification: true,
                enableContours: false,
                minFaceSize: 0.12,
                performanceMode: FaceDetectorMode.fast,
              ),
            );

  static const MethodChannel _faceMlChannel =
      MethodChannel('id.sch.sipsi/face_ml');
  static const int _deepEmbeddingMinDim = 64;

  final FaceDetector _accurateDetector;
  final FaceDetector _liveDetector;

  /// Memeriksa ketersediaan model Deep Learning MobileFaceNet TFLite native Android.
  Future<MlEngineStatus> getEngineStatus() async {
    if (kIsWeb || !Platform.isAndroid) {
      return MlEngineStatus.fallback;
    }
    try {
      final res = await _faceMlChannel
          .invokeMapMethod<String, dynamic>('getStatus');
      if (res != null && res['available'] == true) {
        return MlEngineStatus(
          available: true,
          displayName:
              (res['displayName'] as String?) ?? 'MobileFaceNet CNN (192-D)',
          model: (res['model'] as String?) ?? 'mobilefacenet_tflite',
          inputWidth: (res['inputWidth'] as num?)?.toInt() ?? 112,
          inputHeight: (res['inputHeight'] as num?)?.toInt() ?? 112,
          outputDim: (res['outputDim'] as num?)?.toInt() ?? 192,
        );
      }
    } catch (_) {
      // Gunakan fallback ML Kit jika channel native belum tersedia
    }
    return MlEngineStatus.fallback;
  }

  /// Deteksi wajah real-time pada frame `CameraImage` live stream menggunakan Google ML Kit.
  Future<LiveFaceTrackingState> analyzeCameraImage(
    CameraImage image,
    CameraDescription camera,
  ) async {
    final inputImage = _buildInputImageFromCamera(image, camera);
    if (inputImage == null) {
      return LiveFaceTrackingState.empty;
    }

    final faces = await _liveDetector.processImage(inputImage);
    if (faces.isEmpty) {
      return LiveFaceTrackingState.empty;
    }
    if (faces.length > 1) {
      return LiveFaceTrackingState(
        faceCount: faces.length,
        isStraightPose: false,
        eyesOpen: false,
        isCentered: false,
        smilingProbability: 0,
        leftEyeOpenProbability: 0,
        rightEyeOpenProbability: 0,
        yawAngle: 0,
        rollAngle: 0,
        feedbackMessage:
            'Terdeteksi ${faces.length} wajah. Pastikan hanya wajah Anda di kamera.',
      );
    }

    final face = faces.first;
    final rotation =
        InputImageRotationValue.fromRawValue(camera.sensorOrientation) ??
            InputImageRotation.rotation0deg;
    final isRotated = rotation == InputImageRotation.rotation90deg ||
        rotation == InputImageRotation.rotation270deg;
    final imgW = (isRotated ? image.height : image.width).toDouble();
    final imgH = (isRotated ? image.width : image.height).toDouble();

    final rawBox = face.boundingBox;
    final isFront = camera.lensDirection == CameraLensDirection.front;

    double normX(double x) {
      final n = (x / imgW).clamp(0.0, 1.0);
      return isFront ? (1.0 - n) : n;
    }

    double normY(double y) => (y / imgH).clamp(0.0, 1.0);

    final left = normX(isFront ? rawBox.right : rawBox.left);
    final right = normX(isFront ? rawBox.left : rawBox.right);
    final top = normY(rawBox.top);
    final bottom = normY(rawBox.bottom);
    final normBox = Rect.fromLTRB(
      math.min(left, right),
      math.min(top, bottom),
      math.max(left, right),
      math.max(top, bottom),
    );

    final landmarkOffsets = <Offset>[];
    const trackedTypes = [
      FaceLandmarkType.leftEye,
      FaceLandmarkType.rightEye,
      FaceLandmarkType.noseBase,
      FaceLandmarkType.leftMouth,
      FaceLandmarkType.rightMouth,
      FaceLandmarkType.bottomMouth,
      FaceLandmarkType.leftCheek,
      FaceLandmarkType.rightCheek,
    ];
    for (final type in trackedTypes) {
      final pos = face.landmarks[type]?.position;
      if (pos != null) {
        landmarkOffsets.add(Offset(normX(pos.x.toDouble()), normY(pos.y.toDouble())));
      }
    }

    final yaw = (face.headEulerAngleY ?? 0).abs();
    final roll = (face.headEulerAngleZ ?? 0).abs();
    final isStraight = FaceLivenessDetector.isStraightPose(
      yawAbs: yaw,
      rollAbs: roll,
    );

    final leftEyeProb = face.leftEyeOpenProbability ?? 0.85;
    final rightEyeProb = face.rightEyeOpenProbability ?? 0.85;
    final eyesOpen = FaceLivenessDetector.areEyesOpen(
      leftEyeOpenProb: leftEyeProb,
      rightEyeOpenProb: rightEyeProb,
    );
    final smileProb = face.smilingProbability ?? 0.0;

    final cx = normBox.center.dx;
    final cy = normBox.center.dy;
    final boxW = normBox.width;
    // Preview kamera dan frame ML bisa memiliki rasio berbeda. Beri toleransi
    // posisi lebih lebar agar pengguna tidak perlu mengatur wajah terlalu presisi.
    final isCentered = cx >= 0.14 &&
        cx <= 0.86 &&
        cy >= 0.12 &&
        cy <= 0.88 &&
        boxW >= 0.14;

    String msg;
    if (boxW < 0.14) {
      msg = 'Dekatkan wajah sedikit agar detail wajah terbaca jelas oleh ML.';
    } else if (!isCentered) {
      msg = 'Posisikan wajah di tengah bingkai oval.';
    } else if (!isStraight) {
      msg = 'Hadapkan wajah lurus menghadap kamera (jangan menoleh).';
    } else if (!eyesOpen) {
      msg = 'Buka kedua mata Anda menghadap kamera.';
    } else {
      msg = 'Wajah terkunci ML! Tahan sebentar...';
    }

    return LiveFaceTrackingState(
      faceCount: 1,
      isStraightPose: isStraight,
      eyesOpen: eyesOpen,
      isCentered: isCentered,
      smilingProbability: smileProb,
      leftEyeOpenProbability: leftEyeProb,
      rightEyeOpenProbability: rightEyeProb,
      yawAngle: yaw,
      rollAngle: roll,
      feedbackMessage: msg,
      normalizedBox: normBox,
      normalizedLandmarks: landmarkOffsets,
    );
  }

  /// Analisis presisi tinggi dari berkas foto sementara:
  /// 1. Deteksi ML Kit mode akurat (cek 1 wajah, pose lurus, mata, senyum).
  /// 2. Ekstraksi embedding Deep Learning 192-D via MobileFaceNet TFLite native Android.
  /// 3. Hapus berkas foto sementara segera demi privasi siswa.
  Future<FaceFrameAnalysis> analyzeImageFile(String filePath) async {
    try {
      final inputImage = InputImage.fromFilePath(filePath);
      List<Face> faces;
      try {
        faces = await _accurateDetector.processImage(inputImage);
      } catch (_) {
        // Fallback ke detector mode cepat jika mode akurat gagal pada perangkat tertentu
        faces = await _liveDetector.processImage(inputImage);
      }

      if (faces.isEmpty) {
        return const FaceFrameAnalysis(
          isValid: false,
          faceCount: 0,
          isStraightPose: false,
          eyesOpen: false,
          smilingProbability: 0,
          feedbackMessage:
              'Wajah tidak terdeteksi. Posisikan wajah di tengah bingkai dengan pencahayaan cukup.',
        );
      }

      if (faces.length > 1) {
        return FaceFrameAnalysis(
          isValid: false,
          faceCount: faces.length,
          isStraightPose: false,
          eyesOpen: false,
          smilingProbability: 0,
          feedbackMessage:
              'Terdeteksi ${faces.length} wajah. Pastikan hanya wajah Anda sendiri yang terlihat di kamera.',
        );
      }

      final face = faces.first;
      final yaw = (face.headEulerAngleY ?? 0).abs();
      final roll = (face.headEulerAngleZ ?? 0).abs();
      final isStraight = FaceLivenessDetector.isStraightPose(
        yawAbs: yaw,
        rollAbs: roll,
      );

      if (!isStraight) {
        return FaceFrameAnalysis(
          isValid: false,
          faceCount: 1,
          isStraightPose: false,
          eyesOpen: true,
          smilingProbability: face.smilingProbability ?? 0,
          feedbackMessage:
              'Hadapkan wajah lurus menghadap kamera (jangan menoleh atau miring).',
        );
      }

      final leftEyeProb = face.leftEyeOpenProbability ?? 0.85;
      final rightEyeProb = face.rightEyeOpenProbability ?? 0.85;
      final eyesOpen = FaceLivenessDetector.areEyesOpen(
        leftEyeOpenProb: leftEyeProb,
        rightEyeOpenProb: rightEyeProb,
      );

      // Prioritas 1: Ekstraksi Deep Learning Embedding 192-D MobileFaceNet TensorFlow Lite
      List<double>? descriptor;
      var engineLabel = 'ML Kit Geometry (12-D)';
      var inferenceMs = 0;

      final tfliteResult = await _extractMobileFaceNetEmbedding(
        filePath: filePath,
        boundingBox: face.boundingBox,
      );
      if (tfliteResult != null && tfliteResult.embedding.length >= _deepEmbeddingMinDim) {
        descriptor = tfliteResult.embedding;
        engineLabel = 'MobileFaceNet TFLite (${descriptor.length}-D)';
        inferenceMs = tfliteResult.inferenceMs;
      } else {
        // Fallback aman: vektor geometri landmark 12-D ML Kit
        descriptor = extractLandmarkDescriptor(face);
      }

      if (descriptor == null) {
        return FaceFrameAnalysis(
          isValid: false,
          faceCount: 1,
          isStraightPose: true,
          eyesOpen: eyesOpen,
          smilingProbability: face.smilingProbability ?? 0,
          feedbackMessage:
              'Titik wajah (mata, hidung, mulut) belum terbaca jelas. Dekatkan wajah dan hindari backlight.',
        );
      }

      final posePenalty = ((yaw / 24.0) + (roll / 20.0)) * 0.08;
      final quality = (0.96 - posePenalty).clamp(0.70, 0.99);

      return FaceFrameAnalysis(
        isValid: true,
        faceCount: 1,
        isStraightPose: true,
        eyesOpen: eyesOpen,
        smilingProbability: face.smilingProbability ?? 0,
        feedbackMessage: 'Wajah terdeteksi jelas ($engineLabel).',
        descriptor: descriptor,
        qualityScore: double.parse(quality.toStringAsFixed(3)),
        mlEngine: engineLabel,
        inferenceMs: inferenceMs,
      );
    } finally {
      // Hapus berkas foto sementara segera demi privasi & kebersihan cache
      try {
        final f = File(filePath);
        if (await f.exists()) {
          await f.delete();
        }
      } catch (_) {}
    }
  }

  Future<({List<double> embedding, int inferenceMs})?>
      _extractMobileFaceNetEmbedding({
    required String filePath,
    required Rect boundingBox,
  }) async {
    if (kIsWeb || !Platform.isAndroid) return null;
    try {
      final raw = await _faceMlChannel.invokeMapMethod<String, dynamic>(
        'extractEmbedding',
        {
          'filePath': filePath,
          'left': boundingBox.left,
          'top': boundingBox.top,
          'width': boundingBox.width,
          'height': boundingBox.height,
        },
      );
      if (raw == null || raw['success'] != true) return null;
      final list = raw['embedding'] as List<dynamic>?;
      if (list == null || list.length < _deepEmbeddingMinDim) return null;
      final embedding = list.map((e) => (e as num).toDouble()).toList();
      final ms = (raw['inferenceMs'] as num?)?.toInt() ?? 0;
      return (embedding: embedding, inferenceMs: ms);
    } catch (_) {
      return null;
    }
  }

  InputImage? _buildInputImageFromCamera(
    CameraImage image,
    CameraDescription camera,
  ) {
    final rotation =
        InputImageRotationValue.fromRawValue(camera.sensorOrientation);
    if (rotation == null) return null;

    if (Platform.isAndroid) {
      // Android CameraX/Camera2 bisa menghasilkan NV21 (1 plane), YUV_420_888 (3 planes),
      // atau NV21 dengan 3 planes pada beberapa device.
      if (image.format.group == ImageFormatGroup.nv21 &&
          image.planes.length == 1) {
        final plane = image.planes.first;
        return InputImage.fromBytes(
          bytes: plane.bytes,
          metadata: InputImageMetadata(
            size: Size(image.width.toDouble(), image.height.toDouble()),
            rotation: rotation,
            format: InputImageFormat.nv21,
            bytesPerRow: plane.bytesPerRow,
          ),
        );
      }

      if ((image.format.group == ImageFormatGroup.yuv420 ||
              image.format.group == ImageFormatGroup.nv21) &&
          image.planes.length >= 3) {
        final nv21 = _yuv420ToNv21(image);
        return InputImage.fromBytes(
          bytes: nv21,
          metadata: InputImageMetadata(
            size: Size(image.width.toDouble(), image.height.toDouble()),
            rotation: rotation,
            format: InputImageFormat.nv21,
            bytesPerRow: image.width,
          ),
        );
      }

      // Fallback terakhir untuk format 1-plane NV21/YUV yang tidak dikenali grupnya
      if (image.planes.length == 1) {
        final plane = image.planes.first;
        return InputImage.fromBytes(
          bytes: plane.bytes,
          metadata: InputImageMetadata(
            size: Size(image.width.toDouble(), image.height.toDouble()),
            rotation: rotation,
            format: InputImageFormat.nv21,
            bytesPerRow: plane.bytesPerRow,
          ),
        );
      }
      return null;
    }

    if (Platform.isIOS &&
        image.format.group == ImageFormatGroup.bgra8888 &&
        image.planes.isNotEmpty) {
      final plane = image.planes.first;
      return InputImage.fromBytes(
        bytes: plane.bytes,
        metadata: InputImageMetadata(
          size: Size(image.width.toDouble(), image.height.toDouble()),
          rotation: rotation,
          format: InputImageFormat.bgra8888,
          bytesPerRow: plane.bytesPerRow,
        ),
      );
    }

    return null;
  }

  /// Konversi cepat YUV_420_888 (3 planes) ke NV21 untuk Google ML Kit Android.
  static Uint8List _yuv420ToNv21(CameraImage image) {
    final width = image.width;
    final height = image.height;
    final yPlane = image.planes[0];
    final uPlane = image.planes[1];
    final vPlane = image.planes[2];

    final nv21 = Uint8List(width * height + (width * height ~/ 2));
    var dstIndex = 0;

    // Salin plane Y dengan aman (cegah RangeError bila padding baris berbeda)
    final yRowStride = yPlane.bytesPerRow;
    final yBytes = yPlane.bytes;
    for (var row = 0; row < height; row++) {
      final rowStart = row * yRowStride;
      for (var col = 0; col < width; col++) {
        final yIndex = rowStart + col;
        if (yIndex < yBytes.length && dstIndex < nv21.length) {
          nv21[dstIndex++] = yBytes[yIndex];
        }
      }
    }

    // Salin VU interleaved (format NV21)
    final uvHeight = height ~/ 2;
    final uvWidth = width ~/ 2;
    final uRowStride = uPlane.bytesPerRow;
    final vRowStride = vPlane.bytesPerRow;
    final uPixelStride = uPlane.bytesPerPixel ?? 1;
    final vPixelStride = vPlane.bytesPerPixel ?? 1;
    final uBytes = uPlane.bytes;
    final vBytes = vPlane.bytes;

    for (var row = 0; row < uvHeight; row++) {
      final uRowStart = row * uRowStride;
      final vRowStart = row * vRowStride;
      for (var col = 0; col < uvWidth; col++) {
        final vIndex = vRowStart + col * vPixelStride;
        final uIndex = uRowStart + col * uPixelStride;
        if (vIndex < vBytes.length &&
            uIndex < uBytes.length &&
            dstIndex + 1 < nv21.length) {
          nv21[dstIndex++] = vBytes[vIndex];
          nv21[dstIndex++] = uBytes[uIndex];
        }
      }
    }
    return nv21;
  }

  /// Fallback 12 fitur rasio geometri wajah ML Kit (kompatibilitas & unit test).
  static List<double>? extractLandmarkDescriptor(Face face) {
    final leftEye = face.landmarks[FaceLandmarkType.leftEye]?.position;
    final rightEye = face.landmarks[FaceLandmarkType.rightEye]?.position;
    final nose = face.landmarks[FaceLandmarkType.noseBase]?.position;
    final leftMouth = face.landmarks[FaceLandmarkType.leftMouth]?.position;
    final rightMouth = face.landmarks[FaceLandmarkType.rightMouth]?.position;
    final bottomMouth = face.landmarks[FaceLandmarkType.bottomMouth]?.position;
    final leftCheek = face.landmarks[FaceLandmarkType.leftCheek]?.position;
    final rightCheek = face.landmarks[FaceLandmarkType.rightCheek]?.position;

    if (leftEye == null || rightEye == null || nose == null) {
      return null;
    }

    double dist(math.Point<int> a, math.Point<int> b) {
      final dx = (a.x - b.x).toDouble();
      final dy = (a.y - b.y).toDouble();
      return math.sqrt(dx * dx + dy * dy);
    }

    final eyeDist = dist(leftEye, rightEye);
    final box = face.boundingBox;
    if (eyeDist < 8 || box.width < 20 || box.height < 20) {
      return null;
    }

    final midEyeY = (leftEye.y + rightEye.y) / 2.0;

    final leftEyeToNose = dist(leftEye, nose) / eyeDist;
    final rightEyeToNose = dist(rightEye, nose) / eyeDist;
    final noseOffsetY = (nose.y - midEyeY).abs() / eyeDist;
    final mouthWidth = (leftMouth != null && rightMouth != null)
        ? dist(leftMouth, rightMouth) / eyeDist
        : 0.78;
    final eyeToMouthY = bottomMouth != null
        ? (bottomMouth.y - midEyeY).abs() / eyeDist
        : (noseOffsetY * 1.65);
    final noseToBottomMouth =
        bottomMouth != null ? dist(nose, bottomMouth) / eyeDist : 0.45;
    final leftEyeToLeftMouth =
        leftMouth != null ? dist(leftEye, leftMouth) / eyeDist : 1.10;
    final rightEyeToRightMouth =
        rightMouth != null ? dist(rightEye, rightMouth) / eyeDist : 1.10;
    final cheekWidth = (leftCheek != null && rightCheek != null)
        ? dist(leftCheek, rightCheek) / eyeDist
        : 1.35;
    final leftCheekToNose =
        leftCheek != null ? dist(leftCheek, nose) / eyeDist : 0.70;
    final rightCheekToNose =
        rightCheek != null ? dist(rightCheek, nose) / eyeDist : 0.70;
    final boxAspect = (box.width / box.height).clamp(0.4, 1.5);

    double norm(double v) =>
        double.parse((v / 2.5).clamp(0.0, 1.0).toStringAsFixed(4));

    return [
      norm(leftEyeToNose),
      norm(rightEyeToNose),
      norm(noseOffsetY),
      norm(mouthWidth),
      norm(eyeToMouthY),
      norm(noseToBottomMouth),
      norm(leftEyeToLeftMouth),
      norm(rightEyeToRightMouth),
      norm(cheekWidth),
      norm(leftCheekToNose),
      norm(rightCheekToNose),
      double.parse((boxAspect / 1.5).clamp(0.0, 1.0).toStringAsFixed(4)),
    ];
  }

  static List<double> l2Normalize(List<double> vec) {
    double sumSq = 0;
    for (final v in vec) {
      sumSq += v * v;
    }
    final norm = math.sqrt(sumSq);
    if (norm <= 1e-12) return List<double>.filled(vec.length, 0);
    return vec
        .map((v) => double.parse((v / norm).toStringAsFixed(5)))
        .toList();
  }

  /// Menghitung kemiripan dua vektor wajah (selaras dengan modul `ml/` & `backend/src/ml/`).
  static double computeSimilarity(List<double> a, List<double> b) {
    final len = math.min(a.length, b.length);
    if (len < 6) return 0;

    if (len >= _deepEmbeddingMinDim) {
      final na = l2Normalize(a.sublist(0, len));
      final nb = l2Normalize(b.sublist(0, len));
      double dot = 0;
      double sqDiff = 0;
      for (var i = 0; i < len; i++) {
        dot += na[i] * nb[i];
        final d = na[i] - nb[i];
        sqDiff += d * d;
      }
      final cosineClamped = dot.clamp(0.0, 1.0);
      final euclidean = math.sqrt(sqDiff);
      final distScore = math.exp(-euclidean * euclidean * 0.45);
      return (cosineClamped * 0.7 + distScore * 0.3).clamp(0.0, 1.0);
    }

    double dot = 0;
    double normA = 0;
    double normB = 0;
    double sqDiff = 0;

    for (var i = 0; i < len; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
      final d = a[i] - b[i];
      sqDiff += d * d;
    }

    final denom = math.sqrt(normA) * math.sqrt(normB);
    final cosine = denom > 0 ? (dot / denom).clamp(0.0, 1.0) : 0.0;
    final rmse = math.sqrt(sqDiff / len);
    final distScore = math.exp(-rmse * 2.2);
    return (cosine * 0.55 + distScore * 0.45).clamp(0.0, 1.0);
  }

  static List<double> averageDescriptors(List<double> a, List<double> b) {
    final len = math.min(a.length, b.length);
    final averaged = List<double>.generate(
      len,
      (i) => double.parse(((a[i] + b[i]) / 2.0).toStringAsFixed(5)),
    );
    return len >= _deepEmbeddingMinDim ? l2Normalize(averaged) : averaged;
  }

  Future<void> dispose() async {
    await _accurateDetector.close();
    await _liveDetector.close();
  }
}
