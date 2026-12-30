import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/config/app_config.dart';
import '../../core/theme/app_colors.dart';
import '../../providers/auth_provider.dart';
import '../../providers/biometric_provider.dart';
import '../../services/biometric_auth_service.dart';
import '../../widgets/offline_banner.dart';
import '../../widgets/premium_ui.dart';
import '../../widgets/sipsi_logo.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen>
    with WidgetsBindingObserver {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _enableBiometricAfterLogin = true;
  bool _biometricSubmitting = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      ref.read(biometricQuickLoginProvider.notifier).refresh();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  IconData _biometricIcon(BiometricModality modality) {
    return switch (modality) {
      BiometricModality.fingerprint => Icons.fingerprint_rounded,
      BiometricModality.face => Icons.face_rounded,
      BiometricModality.biometric => Icons.verified_user_rounded,
      BiometricModality.none => Icons.lock_outline_rounded,
    };
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (!(_formKey.currentState?.validate() ?? false)) return;

    final bioState = ref.read(biometricQuickLoginProvider);
    final shouldEnrollBiometric =
        bioState.capability.canAuthenticate && _enableBiometricAfterLogin;

    await ref.read(authProvider.notifier).login(
          email: _emailController.text.trim(),
          password: _passwordController.text,
          enableBiometricQuickLogin: shouldEnrollBiometric,
        );
  }

  Future<void> _submitBiometric() async {
    if (_biometricSubmitting) return;
    FocusScope.of(context).unfocus();
    HapticFeedback.mediumImpact();
    setState(() => _biometricSubmitting = true);
    try {
      await ref.read(authProvider.notifier).loginWithBiometrics();
    } finally {
      if (mounted) {
        setState(() => _biometricSubmitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authProvider);
    final bioState = ref.watch(biometricQuickLoginProvider);
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;
    final isBusy = authState.isSubmitting || _biometricSubmitting;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: Column(
          children: [
            const SafeArea(bottom: false, child: OfflineBanner()),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.only(bottom: 32),
                child: Column(
                  children: [
                    // Hero Brand Header
                    GradientHeroHeader(
                      bottomRadius: 36,
                      padding: const EdgeInsets.fromLTRB(24, 26, 24, 58),
                      child: Column(
                        children: [
                          TweenAnimationBuilder<double>(
                            tween: Tween(begin: 0.0, end: 1.0),
                            duration: const Duration(milliseconds: 900),
                            curve: Curves.easeOutCubic,
                            builder: (context, t, _) {
                              return Container(
                                padding: const EdgeInsets.all(11),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.14),
                                  borderRadius: BorderRadius.circular(28),
                                  border: Border.all(
                                    color: Colors.white.withValues(alpha: 0.26),
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color:
                                          Colors.black.withValues(alpha: 0.18),
                                      blurRadius: 20,
                                      offset: const Offset(0, 10),
                                    ),
                                  ],
                                ),
                                child: SipsiLogo(
                                  size: 72,
                                  showShadow: false,
                                  shimmerProgress: t,
                                ),
                              );
                            },
                          ),
                          const SizedBox(height: 18),
                          const Text(
                            AppConfig.appName,
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 27,
                              fontWeight: FontWeight.w900,
                              letterSpacing: -0.4,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Portal Presensi Wajah & GPS Resmi Siswa',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: Colors.white.withValues(alpha: 0.88),
                              fontSize: 13.5,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        ],
                      ),
                    ),

                    // Floating Login Card overlapping Hero
                    Transform.translate(
                      offset: const Offset(0, -34),
                      child: FadeSlideIn(
                        offsetY: 16,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 20),
                          child: Center(
                            child: ConstrainedBox(
                              constraints: const BoxConstraints(maxWidth: 440),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                if (authState.noticeMessage != null) ...[
                                  _AlertBanner(
                                    icon: Icons.info_outline_rounded,
                                    color: AppColors.primary,
                                    message: authState.noticeMessage!,
                                  ),
                                  const SizedBox(height: 14),
                                ],
                                if (authState.errorMessage != null) ...[
                                  _AlertBanner(
                                    icon: Icons.error_outline_rounded,
                                    color: AppColors.alpa,
                                    message: authState.errorMessage!,
                                  ),
                                  const SizedBox(height: 14),
                                ],
                                if (bioState.isReadyForQuickLogin &&
                                    bioState.enrollment != null) ...[
                                  _BiometricQuickLoginCard(
                                    key: const Key('login_biometric_card'),
                                    capability: bioState.capability,
                                    enrollment: bioState.enrollment!,
                                    icon: _biometricIcon(
                                      bioState.capability.modality,
                                    ),
                                    isBusy: isBusy,
                                    onAuthenticate: _submitBiometric,
                                    onRemove: () async {
                                      await ref
                                          .read(
                                            biometricQuickLoginProvider
                                                .notifier,
                                          )
                                          .disable();
                                      if (context.mounted) {
                                        ScaffoldMessenger.of(context)
                                            .showSnackBar(
                                          SnackBar(
                                            content: Text(
                                              'Akses cepat ${bioState.capability.shortLabel} dihapus dari perangkat ini.',
                                            ),
                                          ),
                                        );
                                      }
                                    },
                                  ),
                                  const SizedBox(height: 14),
                                ],
                                SurfaceCard(
                                  borderRadius: 24,
                                  padding: const EdgeInsets.fromLTRB(
                                    22,
                                    24,
                                    22,
                                    24,
                                  ),
                                  child: Form(
                                    key: _formKey,
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.stretch,
                                      children: [
                                        Text(
                                          'Masuk Akun Siswa',
                                          style: theme.textTheme.titleLarge
                                              ?.copyWith(
                                            fontWeight: FontWeight.w800,
                                            fontSize: 19,
                                            letterSpacing: -0.3,
                                          ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          'Gunakan email dan kata sandi resmi yang diberikan sekolah.',
                                          style: theme.textTheme.bodySmall
                                              ?.copyWith(
                                            color: secondaryText,
                                            height: 1.4,
                                          ),
                                        ),
                                        const SizedBox(height: 22),
                                        Text(
                                          'Email Siswa',
                                          style: theme.textTheme.labelLarge
                                              ?.copyWith(
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                        const SizedBox(height: 8),
                                        TextFormField(
                                          key: const Key('login_email_field'),
                                          controller: _emailController,
                                          keyboardType:
                                              TextInputType.emailAddress,
                                          textInputAction: TextInputAction.next,
                                          autofillHints: const [
                                            AutofillHints.email,
                                          ],
                                          enabled: !authState.isSubmitting,
                                          decoration: const InputDecoration(
                                            hintText:
                                                'contoh: alya@siswa.sipsi.sch.id',
                                            prefixIcon:
                                                Icon(Icons.email_outlined),
                                          ),
                                          validator: (value) {
                                            final v = value?.trim() ?? '';
                                            if (v.isEmpty) {
                                              return 'Email siswa wajib diisi.';
                                            }
                                            if (!v.contains('@') ||
                                                !v.contains('.')) {
                                              return 'Format email tidak valid.';
                                            }
                                            return null;
                                          },
                                        ),
                                        const SizedBox(height: 18),
                                        Text(
                                          'Kata Sandi',
                                          style: theme.textTheme.labelLarge
                                              ?.copyWith(
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                        const SizedBox(height: 8),
                                        TextFormField(
                                          key:
                                              const Key('login_password_field'),
                                          controller: _passwordController,
                                          obscureText: _obscurePassword,
                                          textInputAction: TextInputAction.done,
                                          autofillHints: const [
                                            AutofillHints.password,
                                          ],
                                          enabled: !authState.isSubmitting,
                                          onFieldSubmitted: (_) => _submit(),
                                          decoration: InputDecoration(
                                            hintText:
                                                'Masukkan kata sandi Anda',
                                            prefixIcon: const Icon(
                                              Icons.lock_outline_rounded,
                                            ),
                                            suffixIcon: IconButton(
                                              key: const Key(
                                                'login_toggle_password_btn',
                                              ),
                                              tooltip: _obscurePassword
                                                  ? 'Tampilkan kata sandi'
                                                  : 'Sembunyikan kata sandi',
                                              icon: Icon(
                                                _obscurePassword
                                                    ? Icons.visibility_outlined
                                                    : Icons
                                                        .visibility_off_outlined,
                                              ),
                                              onPressed: () {
                                                setState(() {
                                                  _obscurePassword =
                                                      !_obscurePassword;
                                                });
                                              },
                                            ),
                                          ),
                                          validator: (value) {
                                            final v = value ?? '';
                                            if (v.isEmpty) {
                                              return 'Kata sandi wajib diisi.';
                                            }
                                            if (v.length < 6) {
                                              return 'Kata sandi minimal 6 karakter.';
                                            }
                                            return null;
                                          },
                                        ),
                                        if (bioState.capability.canAuthenticate &&
                                            !bioState.isEnabled) ...[
                                          const SizedBox(height: 14),
                                          InkWell(
                                            key: const Key(
                                              'login_enable_biometric_toggle',
                                            ),
                                            borderRadius:
                                                BorderRadius.circular(14),
                                            onTap: isBusy
                                                ? null
                                                : () {
                                                    HapticFeedback
                                                        .selectionClick();
                                                    setState(() {
                                                      _enableBiometricAfterLogin =
                                                          !_enableBiometricAfterLogin;
                                                    });
                                                  },
                                            child: Container(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 12,
                                                vertical: 10,
                                              ),
                                              decoration: BoxDecoration(
                                                color: isDark
                                                    ? AppColors.primary
                                                        .withValues(alpha: 0.12)
                                                    : AppColors.primarySoft
                                                        .withValues(
                                                          alpha: 0.65,
                                                        ),
                                                borderRadius:
                                                    BorderRadius.circular(14),
                                                border: Border.all(
                                                  color: AppColors.primary
                                                      .withValues(
                                                        alpha:
                                                            _enableBiometricAfterLogin
                                                                ? 0.35
                                                                : 0.14,
                                                      ),
                                                ),
                                              ),
                                              child: Row(
                                                children: [
                                                  TintedIconBox(
                                                    icon: _biometricIcon(
                                                      bioState
                                                          .capability.modality,
                                                    ),
                                                    color: AppColors.primary,
                                                    size: 34,
                                                    iconSize: 19,
                                                    borderRadius: 10,
                                                  ),
                                                  const SizedBox(width: 10),
                                                  Expanded(
                                                    child: Column(
                                                      crossAxisAlignment:
                                                          CrossAxisAlignment
                                                              .start,
                                                      children: [
                                                        Text(
                                                          'Aktifkan Akses Cepat ${bioState.capability.shortLabel}',
                                                          style: theme.textTheme
                                                              .labelMedium
                                                              ?.copyWith(
                                                            fontWeight:
                                                                FontWeight.w800,
                                                          ),
                                                        ),
                                                        const SizedBox(
                                                          height: 1,
                                                        ),
                                                        Text(
                                                          'Masuk lebih cepat tanpa mengetik ulang kata sandi di HP ini.',
                                                          style: theme.textTheme
                                                              .bodySmall
                                                              ?.copyWith(
                                                            color:
                                                                secondaryText,
                                                            fontSize: 11.5,
                                                          ),
                                                        ),
                                                      ],
                                                    ),
                                                  ),
                                                  Checkbox(
                                                    value:
                                                        _enableBiometricAfterLogin,
                                                    activeColor:
                                                        AppColors.primary,
                                                    onChanged: isBusy
                                                        ? null
                                                        : (val) {
                                                            setState(() {
                                                              _enableBiometricAfterLogin =
                                                                  val ?? true;
                                                            });
                                                          },
                                                  ),
                                                ],
                                              ),
                                            ),
                                          ),
                                        ],
                                        const SizedBox(height: 24),
                                        PrimaryGradientButton(
                                          key: const Key('login_submit_btn'),
                                          onPressed: isBusy ? null : _submit,
                                          loading: authState.isSubmitting &&
                                              !_biometricSubmitting,
                                          icon: Icons.login_rounded,
                                          label: 'Masuk ke SIPSI Student',
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                                if (bioState.capability.isSupported &&
                                    bioState.capability.needsEnrollment) ...[
                                  const SizedBox(height: 14),
                                  SurfaceCard(
                                    key: const Key(
                                      'login_biometric_enroll_hint',
                                    ),
                                    borderRadius: 18,
                                    padding: const EdgeInsets.all(14),
                                    showShadow: false,
                                    color: isDark
                                        ? AppColors.surfaceDark
                                        : AppColors.terlambatBg
                                            .withValues(alpha: 0.75),
                                    borderColor: AppColors.terlambat
                                        .withValues(alpha: 0.30),
                                    child: Row(
                                      children: [
                                        TintedIconBox(
                                          icon: _biometricIcon(
                                            bioState.capability.modality,
                                          ),
                                          color: AppColors.terlambat,
                                          size: 38,
                                          iconSize: 20,
                                          borderRadius: 11,
                                        ),
                                        const SizedBox(width: 12),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment:
                                                CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                'HP Mendukung ${bioState.capability.shortLabel}',
                                                style: theme
                                                    .textTheme.labelMedium
                                                    ?.copyWith(
                                                  fontWeight: FontWeight.w800,
                                                ),
                                              ),
                                              const SizedBox(height: 2),
                                              Text(
                                                'Daftarkan ${bioState.capability.shortLabel.toLowerCase()} di Pengaturan HP Anda agar bisa login cepat 1 sentuhan.',
                                                style: theme.textTheme.bodySmall
                                                    ?.copyWith(
                                                  color: secondaryText,
                                                  height: 1.35,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        TextButton(
                                          onPressed: () {
                                            ref
                                                .read(
                                                  biometricQuickLoginProvider
                                                      .notifier,
                                                )
                                                .openSettings();
                                          },
                                          child: const Text(
                                            'Atur',
                                            style: TextStyle(
                                              fontWeight: FontWeight.w800,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 16),

                                // Info Keamanan & Peran Akun
                                SurfaceCard(
                                  borderRadius: 18,
                                  padding: const EdgeInsets.all(14),
                                  showShadow: false,
                                  color: isDark
                                      ? AppColors.surfaceDark
                                      : AppColors.primarySoft
                                          .withValues(alpha: 0.65),
                                  borderColor: isDark
                                      ? AppColors.borderDark
                                      : AppColors.primary
                                          .withValues(alpha: 0.16),
                                  child: Row(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      TintedIconBox(
                                        icon: Icons.verified_user_rounded,
                                        color: isDark
                                            ? AppColors.primaryLight
                                            : AppColors.primary,
                                        size: 36,
                                        iconSize: 18,
                                        borderRadius: 11,
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              'Khusus Akun Siswa',
                                              style: theme.textTheme.labelMedium
                                                  ?.copyWith(
                                                fontWeight: FontWeight.w800,
                                              ),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              'Akun Admin dan Guru tetap mengakses sistem melalui Website Portal SIPSI.',
                                              style: theme.textTheme.bodySmall
                                                  ?.copyWith(
                                                color: secondaryText,
                                                height: 1.4,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _BiometricQuickLoginCard extends StatelessWidget {
  const _BiometricQuickLoginCard({
    super.key,
    required this.capability,
    required this.enrollment,
    required this.icon,
    required this.isBusy,
    required this.onAuthenticate,
    required this.onRemove,
  });

  final BiometricCapability capability;
  final BiometricEnrollmentData enrollment;
  final IconData icon;
  final bool isBusy;
  final VoidCallback onAuthenticate;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;

    return SurfaceCard(
      borderRadius: 24,
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 16),
      borderColor: AppColors.primary.withValues(alpha: isDark ? 0.35 : 0.24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  gradient: AppColors.primaryButtonGradient,
                  borderRadius: BorderRadius.circular(14),
                  boxShadow: [
                    BoxShadow(
                      color: AppColors.primary.withValues(alpha: 0.30),
                      blurRadius: 12,
                      offset: const Offset(0, 5),
                    ),
                  ],
                ),
                child: Icon(icon, color: Colors.white, size: 24),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Akses Cepat ${capability.shortLabel}',
                      style: theme.textTheme.titleSmall?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${enrollment.name} • ${enrollment.email}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: secondaryText,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'Hapus akses cepat dari HP ini',
                onPressed: isBusy ? null : onRemove,
                icon: Icon(
                  Icons.close_rounded,
                  size: 19,
                  color: secondaryText,
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          BouncyTap(
            onTap: isBusy ? null : onAuthenticate,
            child: Container(
              key: const Key('login_biometric_btn'),
              height: 50,
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: isDark
                      ? [
                          AppColors.primary.withValues(alpha: 0.26),
                          AppColors.primaryDark.withValues(alpha: 0.32),
                        ]
                      : [
                          AppColors.primarySoft,
                          const Color(0xFFDBEAFE),
                        ],
                ),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: AppColors.primary.withValues(alpha: 0.35),
                  width: 1.2,
                ),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  if (isBusy) ...[
                    const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.2,
                        color: AppColors.primary,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Text(
                      'Memverifikasi ${capability.shortLabel}...',
                      style: TextStyle(
                        color: isDark ? Colors.white : AppColors.primaryDark,
                        fontWeight: FontWeight.w800,
                        fontSize: 14,
                      ),
                    ),
                  ] else ...[
                    Icon(
                      icon,
                      color: isDark
                          ? AppColors.primaryLight
                          : AppColors.primaryDark,
                      size: 22,
                    ),
                    const SizedBox(width: 10),
                    Text(
                      capability.actionLabel,
                      style: TextStyle(
                        color: isDark ? Colors.white : AppColors.primaryDark,
                        fontWeight: FontWeight.w800,
                        fontSize: 14.5,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _AlertBanner extends StatelessWidget {
  const _AlertBanner({
    required this.icon,
    required this.color,
    required this.message,
  });

  final IconData icon;
  final Color color;
  final String message;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: isDark
            ? Color.alphaBlend(
                color.withValues(alpha: 0.22),
                AppColors.surfaceDark,
              )
            : Color.alphaBlend(
                color.withValues(alpha: 0.10),
                AppColors.surfaceLight,
              ),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: color, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                color: isDark ? Colors.white : color,
                fontSize: 13,
                fontWeight: FontWeight.w600,
                height: 1.38,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
