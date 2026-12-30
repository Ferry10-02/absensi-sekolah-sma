import 'package:material_ui/material_ui.dart';

import '../core/theme/app_colors.dart';

/// Emblem logo resmi SIPSI Student dengan gradasi berlapis, specular highlight,
/// dan dukungan efek shimmer diagonal untuk animasi pembuka aplikasi.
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
    final radius = BorderRadius.circular(size * 0.28);

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [
            Color(0xFF38BDF8),
            AppColors.primaryLight,
            AppColors.primary,
            AppColors.primaryDeep,
          ],
          stops: [0.0, 0.28, 0.68, 1.0],
        ),
        borderRadius: radius,
        border: Border.all(
          color: Colors.white.withValues(alpha: 0.36),
          width: 1.5,
        ),
        boxShadow: showShadow
            ? [
                BoxShadow(
                  color: AppColors.primary.withValues(alpha: 0.38),
                  blurRadius: 24,
                  spreadRadius: -2,
                  offset: const Offset(0, 11),
                ),
                BoxShadow(
                  color: AppColors.accentCyan.withValues(alpha: 0.18),
                  blurRadius: 12,
                  offset: const Offset(0, 2),
                ),
              ]
            : null,
      ),
      child: ClipRRect(
        borderRadius: radius,
        child: Stack(
          children: [
            // Ornamen kilau lembut di sudut kanan atas
            Positioned(
              top: -size * 0.20,
              right: -size * 0.18,
              child: Container(
                width: size * 0.62,
                height: size * 0.62,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      Colors.white.withValues(alpha: 0.26),
                      Colors.white.withValues(alpha: 0.0),
                    ],
                  ),
                ),
              ),
            ),
            // Aksen lembut di sudut kiri bawah
            Positioned(
              bottom: -size * 0.22,
              left: -size * 0.16,
              child: Container(
                width: size * 0.50,
                height: size * 0.50,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: AppColors.accentCyan.withValues(alpha: 0.16),
                ),
              ),
            ),
            // Emblem utama (Topi Wisuda + Monogram SIPSI)
            Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    Icons.school_rounded,
                    color: Colors.white,
                    size: size * 0.44,
                    shadows: [
                      Shadow(
                        color: AppColors.primaryDeep.withValues(alpha: 0.35),
                        blurRadius: 8,
                        offset: const Offset(0, 3),
                      ),
                    ],
                  ),
                  SizedBox(height: size * 0.025),
                  Text(
                    'SIPSI',
                    style: TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w900,
                      fontSize: size * 0.165,
                      letterSpacing: size * 0.022,
                      height: 1.0,
                    ),
                  ),
                ],
              ),
            ),
            // Aksen badge ceklis mini di sudut kanan bawah
            Positioned(
              right: size * 0.10,
              bottom: size * 0.10,
              child: Container(
                width: size * 0.18,
                height: size * 0.18,
                decoration: BoxDecoration(
                  color: const Color(0xFF22C55E),
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: Colors.white.withValues(alpha: 0.92),
                    width: (size * 0.024).clamp(1.2, 2.2),
                  ),
                ),
                child: Icon(
                  Icons.check_rounded,
                  color: Colors.white,
                  size: size * 0.11,
                ),
              ),
            ),
            // Sapuan kilau diagonal (Shimmer Sweep) saat animasi awal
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
                              Colors.white.withValues(alpha: 0.42),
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
