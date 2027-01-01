import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/config/app_config.dart';
import '../../core/theme/app_colors.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/sipsi_logo.dart';

class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({
    super.key,
    this.introDelay = const Duration(milliseconds: 1700),
  });

  final Duration introDelay;

  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen>
    with TickerProviderStateMixin {
  late final AnimationController _introController;
  late final AnimationController _ambientController;
  Timer? _sessionTimer;

  late final Animation<double> _logoScale;
  late final Animation<double> _logoOpacity;
  late final Animation<Offset> _logoSlide;
  late final Animation<double> _ripple1;
  late final Animation<double> _ripple2;
  late final Animation<double> _shimmer;
  late final Animation<double> _titleOpacity;
  late final Animation<Offset> _titleSlide;
  late final Animation<double> _subtitleOpacity;
  late final Animation<Offset> _subtitleSlide;
  late final Animation<double> _pillOpacity;
  late final Animation<double> _progressFill;

  @override
  void initState() {
    super.initState();

    _introController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1650),
    );

    _ambientController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2800),
    )..repeat(reverse: true);

    // Tahap 1: Logo melompat lembut dari tengah disertai 2 gelombang ripple
    _logoScale = Tween<double>(begin: 0.58, end: 1.0).animate(
      CurvedAnimation(
        parent: _introController,
        curve: const Interval(0.0, 0.42, curve: Curves.easeOutBack),
      ),
    );
    _logoOpacity = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.0, 0.28, curve: Curves.easeOut),
    );
    _logoSlide = Tween<Offset>(begin: const Offset(0, 0.16), end: Offset.zero)
        .animate(
          CurvedAnimation(
            parent: _introController,
            curve: const Interval(0.0, 0.40, curve: Curves.easeOutCubic),
          ),
        );

    _ripple1 = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.10, 0.72, curve: Curves.easeOutCubic),
    );
    _ripple2 = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.24, 0.88, curve: Curves.easeOutCubic),
    );

    // Tahap 2: Sapuan kilau diagonal pada logo
    _shimmer = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.32, 0.74, curve: Curves.easeInOut),
    );

    // Tahap 3: Judul, tagline, dan badge meluncur masuk secara berurutan
    _titleOpacity = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.36, 0.64, curve: Curves.easeOut),
    );
    _titleSlide = Tween<Offset>(begin: const Offset(0, 0.28), end: Offset.zero)
        .animate(
          CurvedAnimation(
            parent: _introController,
            curve: const Interval(0.36, 0.68, curve: Curves.easeOutCubic),
          ),
        );

    _subtitleOpacity = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.48, 0.76, curve: Curves.easeOut),
    );
    _subtitleSlide =
        Tween<Offset>(begin: const Offset(0, 0.25), end: Offset.zero).animate(
          CurvedAnimation(
            parent: _introController,
            curve: const Interval(0.48, 0.78, curve: Curves.easeOutCubic),
          ),
        );

    _pillOpacity = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.60, 0.88, curve: Curves.easeOut),
    );

    _progressFill = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.18, 0.96, curve: Curves.easeInOutCubic),
    );

    _introController.forward();

    // Tahan sejenak agar animasi logo tampil penuh & mulus sebelum memeriksa sesi
    _sessionTimer = Timer(widget.introDelay, () {
      if (!mounted) return;
      if (ref.read(authProvider).status == AuthStatus.initial) {
        ref.read(authProvider.notifier).checkSession();
      }
    });
  }

  @override
  void dispose() {
    _sessionTimer?.cancel();
    _introController.dispose();
    _ambientController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authProvider);

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: Container(
          width: double.infinity,
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [
                Color(0xFF0A194E),
                AppColors.primaryDeep,
                AppColors.primaryDark,
                AppColors.primary,
              ],
              stops: [0.0, 0.28, 0.64, 1.0],
            ),
          ),
          child: Stack(
            children: [
              // Ornamen cahaya ambient lembut yang bernapas halus
              AnimatedBuilder(
                animation: _ambientController,
                builder: (context, _) {
                  final pulse = _ambientController.value;
                  return Stack(
                    children: [
                      Positioned(
                        top: -110 + (pulse * 14),
                        right: -85,
                        child: Container(
                          width: 310,
                          height: 310,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: RadialGradient(
                              colors: [
                                AppColors.accentCyan.withValues(
                                  alpha: 0.16 + (pulse * 0.06),
                                ),
                                Colors.transparent,
                              ],
                            ),
                          ),
                        ),
                      ),
                      Positioned(
                        bottom: -120 - (pulse * 10),
                        left: -90,
                        child: Container(
                          width: 330,
                          height: 330,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: RadialGradient(
                              colors: [
                                const Color(0xFF60A5FA)
                                    .withValues(alpha: 0.15 + (pulse * 0.05)),
                                Colors.transparent,
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  );
                },
              ),

              SafeArea(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 28),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      const Spacer(flex: 3),

                      // Area Logo + Gelombang Ripple + Kilau Shimmer (tanpa terpotong)
                      SizedBox(
                        width: 240,
                        height: 190,
                        child: Stack(
                          clipBehavior: Clip.none,
                          alignment: Alignment.center,
                          children: [
                            // Ripple luar 1
                            AnimatedBuilder(
                              animation: _ripple1,
                              builder: (context, _) {
                                final t = _ripple1.value;
                                if (t <= 0 || t >= 1) {
                                  return const SizedBox.shrink();
                                }
                                return Transform.scale(
                                  scale: 0.72 + (t * 1.12),
                                  child: Container(
                                    width: 122,
                                    height: 122,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                        color: Colors.white.withValues(
                                          alpha: (1 - t) * 0.34,
                                        ),
                                        width: 1.8,
                                      ),
                                    ),
                                  ),
                                );
                              },
                            ),
                            // Ripple luar 2
                            AnimatedBuilder(
                              animation: _ripple2,
                              builder: (context, _) {
                                final t = _ripple2.value;
                                if (t <= 0 || t >= 1) {
                                  return const SizedBox.shrink();
                                }
                                return Transform.scale(
                                  scale: 0.72 + (t * 1.32),
                                  child: Container(
                                    width: 122,
                                    height: 122,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                        color: AppColors.accentCyan.withValues(
                                          alpha: (1 - t) * 0.38,
                                        ),
                                        width: 1.4,
                                      ),
                                    ),
                                  ),
                                );
                              },
                            ),
                            // Halo lembut di belakang logo
                            AnimatedBuilder(
                              animation: _ambientController,
                              builder: (context, _) {
                                return Container(
                                  width: 132 + (_ambientController.value * 10),
                                  height: 132 + (_ambientController.value * 10),
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    boxShadow: [
                                      BoxShadow(
                                        color: AppColors.accentCyan.withValues(
                                          alpha:
                                              0.22 +
                                              (_ambientController.value * 0.12),
                                        ),
                                        blurRadius: 42,
                                        spreadRadius: 2,
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
                            // Logo Utama dengan Glass Frame & Shimmer Sweep
                            FadeTransition(
                              opacity: _logoOpacity,
                              child: SlideTransition(
                                position: _logoSlide,
                                child: ScaleTransition(
                                  scale: _logoScale,
                                  child: Container(
                                    padding: const EdgeInsets.all(12),
                                    decoration: BoxDecoration(
                                      color: Colors.white.withValues(
                                        alpha: 0.16,
                                      ),
                                      borderRadius: BorderRadius.circular(30),
                                      border: Border.all(
                                        color: Colors.white.withValues(
                                          alpha: 0.34,
                                        ),
                                        width: 1.3,
                                      ),
                                      boxShadow: [
                                        BoxShadow(
                                          color: Colors.black.withValues(
                                            alpha: 0.22,
                                          ),
                                          blurRadius: 26,
                                          offset: const Offset(0, 12),
                                        ),
                                      ],
                                    ),
                                    child: AnimatedBuilder(
                                      animation: _shimmer,
                                      builder: (context, _) {
                                        return SipsiLogo(
                                          size: 88,
                                          showShadow: false,
                                          shimmerProgress: _shimmer.value,
                                        );
                                      },
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),

                      const SizedBox(height: 18),

                      // Judul Aplikasi
                      FadeTransition(
                        opacity: _titleOpacity,
                        child: SlideTransition(
                          position: _titleSlide,
                          child: const Text(
                            AppConfig.appName,
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 32,
                              fontWeight: FontWeight.w900,
                              letterSpacing: -0.5,
                            ),
                          ),
                        ),
                      ),

                      const SizedBox(height: 7),

                      // Tagline
                      FadeTransition(
                        opacity: _subtitleOpacity,
                        child: SlideTransition(
                          position: _subtitleSlide,
                          child: Text(
                            AppConfig.appTagline,
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: Colors.white.withValues(alpha: 0.86),
                              fontSize: 14.5,
                              fontWeight: FontWeight.w500,
                              letterSpacing: 0.1,
                            ),
                          ),
                        ),
                      ),

                      const SizedBox(height: 18),

                      // Pill Sekolah & Fitur Unggulan
                      FadeTransition(
                        opacity: _pillOpacity,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 15,
                            vertical: 7,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: Colors.white.withValues(alpha: 0.26),
                            ),
                          ),
                          child: const Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                Icons.verified_user_rounded,
                                size: 14.5,
                                color: Color(0xFF7DD3FC),
                              ),
                              SizedBox(width: 7),
                              Text(
                                'SMAN 1 Bojonegara · Wajah & GPS',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 0.15,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),

                      const Spacer(flex: 3),

                      // Status bawah (Offline error atau Progress Bar Modern)
                      if (authState.status == AuthStatus.offlineError) ...[
                        Container(
                          padding: const EdgeInsets.all(20),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(24),
                            border: Border.all(
                              color: Colors.white.withValues(alpha: 0.26),
                            ),
                          ),
                          child: Column(
                            children: [
                              Container(
                                width: 48,
                                height: 48,
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.16),
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.wifi_off_rounded,
                                  color: Colors.white,
                                  size: 24,
                                ),
                              ),
                              const SizedBox(height: 12),
                              Text(
                                authState.errorMessage ??
                                    'Tidak dapat terhubung ke server SIPSI.',
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 13.5,
                                  height: 1.42,
                                ),
                              ),
                              const SizedBox(height: 16),
                              Row(
                                children: [
                                  Expanded(
                                    child: OutlinedButton(
                                      onPressed: () => ref
                                          .read(authProvider.notifier)
                                          .logout(),
                                      style: OutlinedButton.styleFrom(
                                        foregroundColor: Colors.white,
                                        side: const BorderSide(
                                          color: Colors.white54,
                                        ),
                                      ),
                                      child: const Text('Ke Login'),
                                    ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: FilledButton(
                                      onPressed: () => ref
                                          .read(authProvider.notifier)
                                          .checkSession(),
                                      style: FilledButton.styleFrom(
                                        backgroundColor: Colors.white,
                                        foregroundColor: AppColors.primary,
                                      ),
                                      child: const Text('Coba Lagi'),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ] else ...[
                        // Progress Bar Gradient Ramping
                        AnimatedBuilder(
                          animation: _progressFill,
                          builder: (context, _) {
                            final fill = _progressFill.value.clamp(0.08, 1.0);
                            return Container(
                              width: 176,
                              height: 5,
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.18),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Align(
                                alignment: Alignment.centerLeft,
                                child: FractionallySizedBox(
                                  widthFactor: fill,
                                  child: Container(
                                    decoration: BoxDecoration(
                                      gradient: const LinearGradient(
                                        colors: [
                                          Color(0xFF7DD3FC),
                                          Colors.white,
                                        ],
                                      ),
                                      borderRadius: BorderRadius.circular(999),
                                      boxShadow: [
                                        BoxShadow(
                                          color: AppColors.accentCyan
                                              .withValues(alpha: 0.6),
                                          blurRadius: 10,
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                        const SizedBox(height: 14),
                        Text(
                          authState.status == AuthStatus.checking
                              ? 'Memverifikasi sesi akun siswa...'
                              : 'Menyiapkan ruang belajar Anda...',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.88),
                            fontSize: 12.5,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 0.1,
                          ),
                        ),
                      ],
                      const SizedBox(height: 30),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
