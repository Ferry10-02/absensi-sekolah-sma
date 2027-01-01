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
    with WidgetsBindingObserver, TickerProviderStateMixin {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _enableBiometricAfterLogin = true;
  bool _biometricSubmitting = false;

  late final AnimationController _introController;
  late final AnimationController _pulseController;
  late final Animation<double> _logoScale;
  late final Animation<double> _headerTextFade;
  late final Animation<Offset> _headerTextSlide;
  late final Animation<double> _cardFade;
  late final Animation<Offset> _cardSlide;
  late final Animation<double> _footerFade;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);

    _introController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 950),
    );
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2400),
    )..repeat(reverse: true);

    _logoScale = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.0, 0.55, curve: Curves.easeOutBack),
    );
    _headerTextFade = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.20, 0.65, curve: Curves.easeOut),
    );
    _headerTextSlide = Tween<Offset>(
      begin: const Offset(0, 0.25),
      end: Offset.zero,
    ).animate(
      CurvedAnimation(
        parent: _introController,
        curve: const Interval(0.20, 0.65, curve: Curves.easeOutCubic),
      ),
    );
    _cardFade = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.32, 0.85, curve: Curves.easeOut),
    );
    _cardSlide = Tween<Offset>(
      begin: const Offset(0, 0.08),
      end: Offset.zero,
    ).animate(
      CurvedAnimation(
        parent: _introController,
        curve: const Interval(0.32, 0.85, curve: Curves.easeOutCubic),
      ),
    );
    _footerFade = CurvedAnimation(
      parent: _introController,
      curve: const Interval(0.55, 1.0, curve: Curves.easeOut),
    );

    _introController.forward();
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
    _introController.dispose();
    _pulseController.dispose();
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

    final bgColor = isDark ? AppColors.backgroundDark : const Color(0xFFF7F9FC);
    final cardColor = isDark ? AppColors.surfaceDark : Colors.white;
    final borderColor = isDark ? AppColors.borderDark : const Color(0xFFE6ECF5);
    final titleColor =
        isDark ? AppColors.textPrimaryDark : AppColors.textPrimaryLight;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: isDark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: bgColor,
        body: Column(
          children: [
            const SafeArea(bottom: false, child: OfflineBanner()),
            Expanded(
              child: SafeArea(
                top: true,
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(20, 14, 20, 28),
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 440),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          // Header logo kiri & nama sekolah sesuai desain referensi
                          FadeTransition(
                            opacity: _headerTextFade,
                            child: Row(
                              children: [
                                Container(
                                  width: 44,
                                  height: 44,
                                  padding: const EdgeInsets.all(4),
                                  decoration: BoxDecoration(
                                    color: cardColor,
                                    borderRadius: BorderRadius.circular(14),
                                    border: Border.all(color: borderColor),
                                    boxShadow: AppColors.cardShadow(isDark),
                                  ),
                                  child: SipsiLogo(
                                    size: 36,
                                    showShadow: false,
                                    shimmerProgress: _introController.value,
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        AppConfig.appName,
                                        style: TextStyle(
                                          color: titleColor,
                                          fontSize: 16.5,
                                          fontWeight: FontWeight.w800,
                                          letterSpacing: -0.2,
                                        ),
                                      ),
                                      Text(
                                        'SMAN 1 Bojonegara',
                                        style: TextStyle(
                                          color: secondaryText,
                                          fontSize: 12.5,
                                          fontWeight: FontWeight.w500,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 18),

                          // Ilustrasi flat vector siswa SMA dengan animasi halus
                          ScaleTransition(
                            scale: _logoScale,
                            child: AnimatedBuilder(
                              animation: _pulseController,
                              builder: (context, child) {
                                final bobY =
                                    (_pulseController.value - 0.5) * 4.0;
                                return Transform.translate(
                                  offset: Offset(0, bobY),
                                  child: child,
                                );
                              },
                              child: Container(
                                height: 188,
                                decoration: BoxDecoration(
                                  color: isDark
                                      ? AppColors.surfaceDark
                                      : const Color(0xFFEDF3FC),
                                  borderRadius: BorderRadius.circular(24),
                                  border: Border.all(color: borderColor),
                                ),
                                clipBehavior: Clip.antiAlias,
                                child: Image.asset(
                                  'assets/images/attendance_hero.jpg',
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, _, _) => const Center(
                                    child: Icon(
                                      Icons.school_rounded,
                                      size: 64,
                                      color: AppColors.primary,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(height: 22),

                          // Judul sambutan & form langsung di canvas bersih
                          FadeTransition(
                            opacity: _cardFade,
                            child: SlideTransition(
                              position: _cardSlide,
                              child: Form(
                                key: _formKey,
                                child: Column(
                                  crossAxisAlignment:
                                      CrossAxisAlignment.stretch,
                                  children: [
                                    Text(
                                      'Selamat datang kembali',
                                      style: TextStyle(
                                        color: titleColor,
                                        fontSize: 22,
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: -0.4,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      'Masuk dengan akun siswa untuk mulai presensi.',
                                      style: TextStyle(
                                        color: secondaryText,
                                        fontSize: 13.5,
                                        fontWeight: FontWeight.w500,
                                      ),
                                    ),
                                    const SizedBox(height: 16),

                                    if (authState.noticeMessage != null) ...[
                                      _AlertBanner(
                                        icon: Icons.info_outline_rounded,
                                        color: AppColors.primary,
                                        message: authState.noticeMessage!,
                                      ),
                                      const SizedBox(height: 12),
                                    ],
                                    if (authState.errorMessage != null) ...[
                                      _AlertBanner(
                                        icon: Icons.error_outline_rounded,
                                        color: AppColors.alpa,
                                        message: authState.errorMessage!,
                                      ),
                                      const SizedBox(height: 12),
                                    ],

                                    if (bioState.isReadyForQuickLogin &&
                                        bioState.enrollment != null) ...[
                                      InkWell(
                                        key: const Key('login_biometric_card'),
                                        onTap: isBusy ? null : _submitBiometric,
                                        borderRadius: BorderRadius.circular(18),
                                        child: Container(
                                          key: const Key('login_biometric_btn'),
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 14,
                                            vertical: 12,
                                          ),
                                          decoration: BoxDecoration(
                                            color: cardColor,
                                            borderRadius:
                                                BorderRadius.circular(18),
                                            border:
                                                Border.all(color: borderColor),
                                            boxShadow:
                                                AppColors.cardShadow(isDark),
                                          ),
                                          child: Row(
                                            children: [
                                              Container(
                                                width: 42,
                                                height: 42,
                                                decoration: BoxDecoration(
                                                  color: isDark
                                                      ? AppColors.primary
                                                          .withValues(
                                                            alpha: 0.22,
                                                          )
                                                      : const Color(0xFFEFF4FF),
                                                  borderRadius:
                                                      BorderRadius.circular(13),
                                                ),
                                                child: isBusy &&
                                                        _biometricSubmitting
                                                    ? const Padding(
                                                        padding:
                                                            EdgeInsets.all(11),
                                                        child:
                                                            CircularProgressIndicator(
                                                          strokeWidth: 2,
                                                          color:
                                                              AppColors.primary,
                                                        ),
                                                      )
                                                    : Icon(
                                                        _biometricIcon(
                                                          bioState.capability
                                                              .modality,
                                                        ),
                                                        color: isDark
                                                            ? AppColors
                                                                .primaryLight
                                                            : AppColors.primary,
                                                        size: 22,
                                                      ),
                                              ),
                                              const SizedBox(width: 12),
                                              Expanded(
                                                child: Column(
                                                  crossAxisAlignment:
                                                      CrossAxisAlignment.start,
                                                  children: [
                                                    Text(
                                                      'Akses Cepat ${bioState.capability.shortLabel}',
                                                      style: TextStyle(
                                                        color: titleColor,
                                                        fontSize: 14,
                                                        fontWeight:
                                                            FontWeight.w700,
                                                      ),
                                                    ),
                                                    const SizedBox(height: 1),
                                                    Text(
                                                      'Masuk tanpa mengetik kata sandi',
                                                      maxLines: 1,
                                                      overflow:
                                                          TextOverflow.ellipsis,
                                                      style: TextStyle(
                                                        color: secondaryText,
                                                        fontSize: 12,
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                              ),
                                              Icon(
                                                Icons.chevron_right_rounded,
                                                color: secondaryText,
                                                size: 20,
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                      const SizedBox(height: 16),
                                    ],

                                    Text(
                                      'Email',
                                      style: TextStyle(
                                        color: titleColor,
                                        fontSize: 13,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                    const SizedBox(height: 7),
                                    TextFormField(
                                      key: const Key('login_email_field'),
                                      controller: _emailController,
                                      keyboardType: TextInputType.emailAddress,
                                      textInputAction: TextInputAction.next,
                                      autofillHints: const [
                                        AutofillHints.email,
                                      ],
                                      enabled: !authState.isSubmitting,
                                      decoration: InputDecoration(
                                        hintText:
                                            'contoh: bagas@siswa.sipsi.sch.id',
                                        filled: true,
                                        fillColor: cardColor,
                                        contentPadding:
                                            const EdgeInsets.symmetric(
                                          horizontal: 16,
                                          vertical: 14,
                                        ),
                                        border: OutlineInputBorder(
                                          borderRadius:
                                              BorderRadius.circular(14),
                                          borderSide:
                                              BorderSide(color: borderColor),
                                        ),
                                        enabledBorder: OutlineInputBorder(
                                          borderRadius:
                                              BorderRadius.circular(14),
                                          borderSide:
                                              BorderSide(color: borderColor),
                                        ),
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
                                    const SizedBox(height: 14),
                                    Text(
                                      'Kata Sandi',
                                      style: TextStyle(
                                        color: titleColor,
                                        fontSize: 13,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                    const SizedBox(height: 7),
                                    TextFormField(
                                      key: const Key('login_password_field'),
                                      controller: _passwordController,
                                      obscureText: _obscurePassword,
                                      textInputAction: TextInputAction.done,
                                      autofillHints: const [
                                        AutofillHints.password,
                                      ],
                                      enabled: !authState.isSubmitting,
                                      onFieldSubmitted: (_) => _submit(),
                                      decoration: InputDecoration(
                                        hintText: 'Masukkan kata sandi',
                                        filled: true,
                                        fillColor: cardColor,
                                        contentPadding:
                                            const EdgeInsets.symmetric(
                                          horizontal: 16,
                                          vertical: 14,
                                        ),
                                        border: OutlineInputBorder(
                                          borderRadius:
                                              BorderRadius.circular(14),
                                          borderSide:
                                              BorderSide(color: borderColor),
                                        ),
                                        enabledBorder: OutlineInputBorder(
                                          borderRadius:
                                              BorderRadius.circular(14),
                                          borderSide:
                                              BorderSide(color: borderColor),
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
                                                : Icons.visibility_off_outlined,
                                            size: 20,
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
                                      const SizedBox(height: 10),
                                      Row(
                                        children: [
                                          SizedBox(
                                            height: 24,
                                            width: 24,
                                            child: Checkbox(
                                              key: const Key(
                                                'login_enable_biometric_toggle',
                                              ),
                                              value: _enableBiometricAfterLogin,
                                              activeColor: AppColors.primary,
                                              onChanged: isBusy
                                                  ? null
                                                  : (val) {
                                                      setState(() {
                                                        _enableBiometricAfterLogin =
                                                            val ?? true;
                                                      });
                                                    },
                                            ),
                                          ),
                                          const SizedBox(width: 8),
                                          Expanded(
                                            child: Text(
                                              'Aktifkan login cepat ${bioState.capability.shortLabel} setelah masuk',
                                              style: TextStyle(
                                                color: secondaryText,
                                                fontSize: 12.5,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ],
                                    const SizedBox(height: 20),
                                    SizedBox(
                                      height: 50,
                                      child: FilledButton(
                                        key: const Key('login_submit_btn'),
                                        onPressed: isBusy ? null : _submit,
                                        style: FilledButton.styleFrom(
                                          backgroundColor: AppColors.primary,
                                          foregroundColor: Colors.white,
                                          shape: RoundedRectangleBorder(
                                            borderRadius:
                                                BorderRadius.circular(14),
                                          ),
                                          elevation: 0,
                                        ),
                                        child: authState.isSubmitting &&
                                                !_biometricSubmitting
                                            ? const SizedBox(
                                                width: 20,
                                                height: 20,
                                                child:
                                                    CircularProgressIndicator(
                                                  strokeWidth: 2.2,
                                                  color: Colors.white,
                                                ),
                                              )
                                            : const Text(
                                                'Masuk',
                                                style: TextStyle(
                                                  fontSize: 15.5,
                                                  fontWeight: FontWeight.w700,
                                                ),
                                              ),
                                      ),
                                    ),
                                    const SizedBox(height: 14),
                                    FadeTransition(
                                      opacity: _footerFade,
                                      child: Text(
                                        'Khusus Akun Siswa · Admin & Guru melalui Website',
                                        textAlign: TextAlign.center,
                                        style: TextStyle(
                                          color: secondaryText,
                                          fontSize: 12,
                                          fontWeight: FontWeight.w500,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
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
