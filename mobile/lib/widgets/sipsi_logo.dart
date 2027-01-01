import 'package:material_ui/material_ui.dart';

import '../core/theme/app_colors.dart';

/// Emblem logo resmi SMAN 1 Bojonegara untuk aplikasi SIPSI Student,
/// dengan dukungan efek shimmer diagonal untuk animasi pembuka aplikasi.
class SipsiLogo extends StatelessWidget {
  const SipsiLogo({
    super.key,
    this.size = 64,
    this.showShadow = true,
    this.shimmerProgress,
  });

  final double size;
  final bool showShadow;

  /// Nilai 0.0..1.0 untuk menyapukan kilau cahaya diagonal melintasi logo.
  final double? shimmerProgress;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(size * 0.24);

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: radius,
        border: Border.all(
          color: Colors.white.withValues(alpha: 0.72),
          width: 1.5,
        ),
        boxShadow: showShadow
            ? [
                BoxShadow(
                  color: AppColors.primary.withValues(alpha: 0.22),
                  blurRadius: 20,
                  spreadRadius: -2,
                  offset: const Offset(0, 8),
                ),
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.08),
                  blurRadius: 8,
                  offset: const Offset(0, 2),
                ),
              ]
            : null,
      ),
      child: ClipRRect(
        borderRadius: radius,
        child: Stack(
          alignment: Alignment.center,
          children: [
            Padding(
              padding: EdgeInsets.all(size * 0.10),
              child: Image.asset(
                'assets/images/logo.png',
                width: size * 0.80,
                height: size * 0.80,
                fit: BoxFit.contain,
                errorBuilder: (_, _, _) => Icon(
                  Icons.school_rounded,
                  color: AppColors.primary,
                  size: size * 0.52,
                ),
              ),
            ),
            if (shimmerProgress != null &&
                shimmerProgress! > 0.0 &&
                shimmerProgress! < 1.0)
              Positioned.fill(
                child: IgnorePointer(
                  child: FractionalTranslation(
                    translation: Offset(-1.5 + (shimmerProgress! * 3.0), 0),
                    child: Transform.rotate(
                      angle: 0.45,
                      child: Container(
                        width: size * 0.42,
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            colors: [
                              Colors.white.withValues(alpha: 0.0),
                              Colors.white.withValues(alpha: 0.48),
                              Colors.white.withValues(alpha: 0.0),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
