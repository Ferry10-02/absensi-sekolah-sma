import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../services/biometric_auth_service.dart';
import 'core_providers.dart';

class BiometricQuickLoginState {
  const BiometricQuickLoginState({
    this.isLoading = true,
    this.capability = const BiometricCapability.unavailable(),
    this.enrollment,
  });

  final bool isLoading;
  final BiometricCapability capability;
  final BiometricEnrollmentData? enrollment;

  bool get isEnabled => enrollment != null;
  bool get isReadyForQuickLogin =>
      capability.canAuthenticate && enrollment != null;

  bool isEnabledForEmail(String? email) {
    if (enrollment == null || email == null || email.isEmpty) return false;
    return enrollment!.email.trim().toLowerCase() == email.trim().toLowerCase();
  }
}

class BiometricQuickLoginNotifier extends Notifier<BiometricQuickLoginState> {
  @override
  BiometricQuickLoginState build() {
    Future.microtask(() {
      if (ref.mounted) refresh();
    });
    return const BiometricQuickLoginState(isLoading: true);
  }

  Future<void> refresh() async {
    final service = ref.read(biometricAuthServiceProvider);
    final capability = await service.getCapabilities();
    final enrollment = await service.getEnrollment();
    if (!ref.mounted) return;
    state = BiometricQuickLoginState(
      isLoading: false,
      capability: capability,
      enrollment: enrollment,
    );
  }

  Future<({bool ok, String message})> enableForCurrentUser({
    required String email,
    required String name,
  }) async {
    final service = ref.read(biometricAuthServiceProvider);
    final cap = await service.getCapabilities();
    if (!cap.isSupported) {
      return (
        ok: false,
        message: 'Perangkat HP Anda tidak memiliki sensor biometrik.',
      );
    }
    if (!cap.canAuthenticate) {
      return (
        ok: false,
        message:
            'Belum ada ${cap.shortLabel.toLowerCase()} terdaftar di Pengaturan HP Anda.',
      );
    }

    final refreshToken = await ref.read(tokenStorageProvider).getRefreshToken();
    if (refreshToken == null || refreshToken.isEmpty) {
      return (
        ok: false,
        message:
            'Sesi token tidak lengkap. Silakan keluar lalu masuk ulang sekali dengan kata sandi.',
      );
    }

    final authRes = await service.authenticate(
      title: 'Aktifkan Login ${cap.shortLabel}',
      subtitle:
          'Verifikasi ${cap.shortLabel.toLowerCase()} Anda untuk mengaktifkan akses cepat SIPSI Student.',
      negativeButtonText: 'Batal',
    );
    if (!authRes.authenticated) {
      return (ok: false, message: authRes.message);
    }

    await service.saveEnrollment(
      email: email,
      name: name,
      refreshToken: refreshToken,
    );
    await refresh();
    return (
      ok: true,
      message:
          'Akses cepat ${cap.shortLabel} aktif! Saat masuk kembali Anda cukup tempelkan ${cap.shortLabel.toLowerCase()}.',
    );
  }

  Future<void> disable() async {
    await ref.read(biometricAuthServiceProvider).clearEnrollment();
    await refresh();
  }

  Future<bool> openSettings() {
    return ref.read(biometricAuthServiceProvider).openBiometricSettings();
  }
}

final biometricQuickLoginProvider =
    NotifierProvider<BiometricQuickLoginNotifier, BiometricQuickLoginState>(
  BiometricQuickLoginNotifier.new,
);
