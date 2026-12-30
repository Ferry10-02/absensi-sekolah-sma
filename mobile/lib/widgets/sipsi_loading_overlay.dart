import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import '../core/theme/app_colors.dart';
import 'sipsi_logo.dart';

/// Overlay animasi loading modern berdurasi 2 detik saat pengguna menekan menu/tombol.
/// Menampilkan emblem `SipsiLogo` ber-shimmer dengan cincin cahaya berputar
/// dan progress bar gradien halus sebelum berpindah tampilan.
class SipsiTransitionLoader {
  SipsiTransitionLoader._();

  static bool _isShowing = false;

  static Future<void> run(
    BuildContext context, {
    required VoidCallback onComplete,
    String label = 'Memuat halaman...',
    Duration duration = const Duration(milliseconds: 160),
  }) async {
    if (_isShowing) return;
    final overlay = Overlay.maybeOf(context, rootOverlay: true);
    if (overlay == null) {
      onComplete();
      return;
    }

    _isShowing = true;
    HapticFeedback.lightImpact();

    late final OverlayEntry entry;
    entry = OverlayEntry(
      builder: (_) => _LoadingOverlayView(
        label: label,
        duration: duration,
      ),
    );
    overlay.insert(entry);

    try {
      await Future<void>.delayed(duration);
    } finally {
      if (entry.mounted) {
        entry.remove();
      }
      entry.dispose();
      _isShowing = false;
    }

    if (context.mounted) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (context.mounted) {
          onComplete();
        }
      });
    }
  }
}

class _LoadingOverlayView extends StatefulWidget {
  const _LoadingOverlayView({
    required this.label,
    required this.duration,
  });

  final String label;
  final Duration duration;

  @override
  State<_LoadingOverlayView> createState() => _LoadingOverlayViewState();
}

class _LoadingOverlayViewState extends State<_LoadingOverlayView>
    with TickerProviderStateMixin {
  late final AnimationController _progressController;
  late final AnimationController _spinController;

  @override
  void initState() {
    super.initState();
    _progressController = AnimationController(
      vsync: this,
      duration: widget.duration,
    )..forward();

    _spinController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1100),
    )..repeat();
  }

  @override
  void dispose() {
    _progressController.dispose();
    _spinController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Material(
      color: Colors.transparent,
      child: AnimatedBuilder(
        animation: _progressController,
        builder: (context, child) {
          final p = _progressController.value;
          // Masuk halus (0..0.14), stabil di tengah, lalu keluar mulus (0.88..1.0)
          double opacity = 1.0;
          double cardScale = 1.0;
          if (p < 0.14) {
            final t = Curves.easeOutCubic.transform(p / 0.14);
            opacity = t;
            cardScale = 0.88 + (t * 0.12);
          } else if (p > 0.88) {
            final t = Curves.easeInCubic.transform((p - 0.88) / 0.12);
            opacity = 1.0 - t;
            cardScale = 1.0 - (t * 0.05);
          }

          return Opacity(
            opacity: opacity.clamp(0.0, 1.0),
            child: Container(
              color: const Color(0xFF0A1638).withValues(alpha: 0.42),
              alignment: Alignment.center,
              child: Transform.scale(
                scale: cardScale,
                child: Container(
                  width: 224,
                  padding: const EdgeInsets.fromLTRB(22, 24, 22, 22),
                  decoration: BoxDecoration(
                    color:
                        isDark ? AppColors.surfaceDark : AppColors.surfaceLight,
                    borderRadius: BorderRadius.circular(28),
                    border: Border.all(
                      color: isDark
                          ? AppColors.primaryLight.withValues(alpha: 0.28)
                          : AppColors.primary.withValues(alpha: 0.16),
                      width: 1.2,
                    ),
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.primaryDark.withValues(alpha: 0.28),
                        blurRadius: 34,
                        spreadRadius: -4,
                        offset: const Offset(0, 14),
                      ),
                    ],
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      // Logo dengan Cincin Gradien Berputar & Shimmer
                      SizedBox(
                        width: 84,
                        height: 84,
                        child: Stack(
                          alignment: Alignment.center,
                          children: [
                            AnimatedBuilder(
                              animation: _spinController,
                              builder: (context, _) {
                                return Transform.rotate(
                                  angle: _spinController.value * 2 * math.pi,
                                  child: CustomPaint(
                                    size: const Size(84, 84),
                                    painter: _GlowingArcPainter(
                                      primary: AppColors.primary,
                                      accent: AppColors.accentCyan,
                                      track: isDark
                                          ? AppColors.borderDark
                                          : AppColors.primarySoft,
                                    ),
                                  ),
                                );
                              },
                            ),
                            SipsiLogo(
                              size: 56,
                              showShadow: false,
                              shimmerProgress:
                                  ((p * 1.4) % 1.0).clamp(0.0, 1.0),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                      Text(
                        widget.label,
                        textAlign: TextAlign.center,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: isDark
                              ? AppColors.textPrimaryDark
                              : AppColors.textPrimaryLight,
                          fontSize: 13.5,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.2,
                        ),
                      ),
                      const SizedBox(height: 12),
                      // Progress Bar Gradien 2 Detik
                      Container(
                        width: 150,
                        height: 5,
                        decoration: BoxDecoration(
                          color: isDark
                              ? AppColors.borderDark
                              : AppColors.primarySoft,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Align(
                          alignment: Alignment.centerLeft,
                          child: FractionallySizedBox(
                            widthFactor: Curves.easeInOutCubic
                                .transform(p)
                                .clamp(0.08, 1.0),
                            child: Container(
                              decoration: BoxDecoration(
                                gradient: const LinearGradient(
                                  colors: [
                                    AppColors.accentCyan,
                                    AppColors.primary,
                                  ],
                                ),
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _GlowingArcPainter extends CustomPainter {
  const _GlowingArcPainter({
    required this.primary,
    required this.accent,
    required this.track,
  });

  final Color primary;
  final Color accent;
  final Color track;

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);
    final radius = (size.width / 2) - 4;
    final rect = Rect.fromCircle(center: center, radius: radius);

    final trackPaint = Paint()
      ..color = track
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3.2;
    canvas.drawCircle(center, radius, trackPaint);

    final arcPaint = Paint()
      ..shader = SweepGradient(
        colors: [
          primary.withValues(alpha: 0.0),
          accent,
          primary,
        ],
        stops: const [0.0, 0.55, 1.0],
      ).createShader(rect)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3.8
      ..strokeCap = StrokeCap.round;

    canvas.drawArc(rect, -math.pi / 2, math.pi * 1.45, false, arcPaint);
  }

  @override
  bool shouldRepaint(covariant _GlowingArcPainter oldDelegate) =>
      oldDelegate.primary != primary ||
      oldDelegate.accent != accent ||
      oldDelegate.track != track;
}
