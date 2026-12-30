import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/network/api_exception.dart';
import '../models/auth_models.dart';
import 'core_providers.dart';
import 'dashboard_provider.dart';
import 'history_provider.dart';
import 'leave_request_provider.dart';
import 'notification_provider.dart';
import 'profile_provider.dart';
import 'schedule_provider.dart';
import 'statistics_provider.dart';
import 'attendance_provider.dart';
import 'announcement_provider.dart';
import 'biometric_provider.dart';

enum AuthStatus {
  initial,
  checking,
  authenticated,
  unauthenticated,
  offlineError,
}

class AuthState {
  const AuthState({
    required this.status,
    this.user,
    this.errorMessage,
    this.noticeMessage,
    this.isSubmitting = false,
  });

  const AuthState.initial()
      : status = AuthStatus.initial,
        user = null,
        errorMessage = null,
        noticeMessage = null,
        isSubmitting = false;

  final AuthStatus status;
  final AuthUser? user;
  final String? errorMessage;
  final String? noticeMessage;
  final bool isSubmitting;

  bool get isAuthenticated => status == AuthStatus.authenticated && user != null;

  AuthState copyWith({
    AuthStatus? status,
    AuthUser? user,
    bool clearUser = false,
    String? errorMessage,
    bool clearError = false,
    String? noticeMessage,
    bool clearNotice = false,
    bool? isSubmitting,
  }) {
    return AuthState(
      status: status ?? this.status,
      user: clearUser ? null : (user ?? this.user),
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      noticeMessage: clearNotice ? null : (noticeMessage ?? this.noticeMessage),
      isSubmitting: isSubmitting ?? this.isSubmitting,
    );
  }
}

class AuthNotifier extends Notifier<AuthState> {
  @override
  AuthState build() => const AuthState.initial();

  Future<void> checkSession() async {
    state = state.copyWith(
      status: AuthStatus.checking,
      clearError: true,
      clearNotice: true,
    );

    try {
      final user = await ref.read(authServiceProvider).restoreSession();
      if (user != null) {
        state = AuthState(
          status: AuthStatus.authenticated,
          user: user,
        );
      } else {
        state = const AuthState(status: AuthStatus.unauthenticated);
      }
    } on ApiException catch (e) {
      if (e.isOffline) {
        state = AuthState(
          status: AuthStatus.offlineError,
          errorMessage: e.message,
        );
      } else {
        state = AuthState(
          status: AuthStatus.unauthenticated,
          noticeMessage: e.message,
        );
      }
    } catch (_) {
      state = const AuthState(status: AuthStatus.unauthenticated);
    }
  }

  Future<bool> login({
    required String email,
    required String password,
    bool enableBiometricQuickLogin = false,
  }) async {
    state = state.copyWith(
      isSubmitting: true,
      clearError: true,
      clearNotice: true,
    );

    final isOnline = await ref.read(connectivityServiceProvider).hasConnection();
    if (!isOnline) {
      state = state.copyWith(
        isSubmitting: false,
        errorMessage:
            'Tidak ada koneksi internet. Hubungkan perangkat ke internet untuk masuk.',
      );
      return false;
    }

    try {
      final user = await ref
          .read(authServiceProvider)
          .login(email: email, password: password);

      // Sinkronkan refresh token terenkripsi ke brankas biometrik bila diminta / sudah aktif
      final latestRefreshToken =
          await ref.read(tokenStorageProvider).getRefreshToken();
      if (latestRefreshToken != null && latestRefreshToken.isNotEmpty) {
        final bioService = ref.read(biometricAuthServiceProvider);
        if (enableBiometricQuickLogin) {
          final cap = await bioService.getCapabilities();
          if (cap.canAuthenticate) {
            await bioService.saveEnrollment(
              email: user.email,
              name: user.name,
              refreshToken: latestRefreshToken,
            );
          }
        } else {
          await bioService.updateRefreshTokenIfEnrolled(
            email: user.email,
            refreshToken: latestRefreshToken,
          );
        }
      }
      ref.invalidate(biometricQuickLoginProvider);

      _invalidateStudentDataProviders();
      state = AuthState(
        status: AuthStatus.authenticated,
        user: user,
      );
      return true;
    } on ApiException catch (e) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        isSubmitting: false,
        errorMessage: e.message,
      );
      return false;
    } catch (_) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        isSubmitting: false,
        errorMessage: 'Gagal masuk ke SIPSI Student. Silakan coba kembali.',
      );
      return false;
    }
  }

  Future<bool> loginWithBiometrics() async {
    if (state.isSubmitting) return false;
    state = state.copyWith(clearError: true, clearNotice: true);

    final isOnline = await ref.read(connectivityServiceProvider).hasConnection();
    if (!isOnline) {
      state = state.copyWith(
        errorMessage:
            'Tidak ada koneksi internet. Hubungkan perangkat ke internet untuk masuk.',
      );
      return false;
    }

    final bioService = ref.read(biometricAuthServiceProvider);
    final cap = await bioService.getCapabilities();
    if (!cap.isSupported) {
      state = state.copyWith(
        errorMessage: 'Perangkat HP Anda tidak mendukung sensor biometrik.',
      );
      return false;
    }
    if (!cap.canAuthenticate) {
      state = state.copyWith(
        noticeMessage:
            'Belum ada ${cap.shortLabel.toLowerCase()} terdaftar di Pengaturan HP Anda.',
      );
      return false;
    }

    final enrollment = await bioService.getEnrollment();
    if (enrollment == null) {
      state = state.copyWith(
        noticeMessage:
            'Masuk sekali menggunakan email & kata sandi untuk mengaktifkan akses cepat ${cap.shortLabel}.',
      );
      return false;
    }

    final authRes = await bioService.authenticate(
      title: 'Masuk Cepat SIPSI Student',
      subtitle:
          'Verifikasi ${cap.shortLabel.toLowerCase()} untuk masuk sebagai ${enrollment.name}',
      negativeButtonText: 'Gunakan Kata Sandi',
    );

    if (!authRes.authenticated) {
      if (!authRes.isCanceled) {
        state = state.copyWith(errorMessage: authRes.message);
      }
      return false;
    }

    state = state.copyWith(
      isSubmitting: true,
      clearError: true,
      clearNotice: true,
    );

    try {
      final user = await ref
          .read(authServiceProvider)
          .loginWithRefreshToken(enrollment.refreshToken);

      // Simpan refresh token terbaru (hasil rotasi server) agar login sidik jari berikutnya tetap valid
      final rotatedRefreshToken =
          await ref.read(tokenStorageProvider).getRefreshToken();
      if (rotatedRefreshToken != null && rotatedRefreshToken.isNotEmpty) {
        await bioService.saveEnrollment(
          email: user.email,
          name: user.name,
          refreshToken: rotatedRefreshToken,
        );
      }
      ref.invalidate(biometricQuickLoginProvider);

      _invalidateStudentDataProviders();
      state = AuthState(
        status: AuthStatus.authenticated,
        user: user,
      );
      return true;
    } on ApiException catch (e) {
      if (e.statusCode == 401 || e.statusCode == 403) {
        await bioService.clearEnrollment();
        ref.invalidate(biometricQuickLoginProvider);
        state = state.copyWith(
          status: AuthStatus.unauthenticated,
          isSubmitting: false,
          noticeMessage:
              'Sesi akses cepat ${cap.shortLabel.toLowerCase()} telah berakhir. Silakan masuk sekali lagi dengan email & kata sandi.',
        );
        return false;
      }
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        isSubmitting: false,
        errorMessage: e.message,
      );
      return false;
    } catch (_) {
      state = state.copyWith(
        status: AuthStatus.unauthenticated,
        isSubmitting: false,
        errorMessage:
            'Gagal memproses login ${cap.shortLabel.toLowerCase()}. Silakan coba lagi atau gunakan kata sandi.',
      );
      return false;
    }
  }

  Future<void> logout() async {
    state = state.copyWith(isSubmitting: true, clearError: true);

    // Pastikan refresh token terbaru ikut tersimpan di brankas biometrik sebelum sesi aktif dibersihkan
    final currentUser = state.user;
    final latestRefreshToken =
        await ref.read(tokenStorageProvider).getRefreshToken();
    if (currentUser != null &&
        latestRefreshToken != null &&
        latestRefreshToken.isNotEmpty) {
      await ref
          .read(biometricAuthServiceProvider)
          .updateRefreshTokenIfEnrolled(
            email: currentUser.email,
            refreshToken: latestRefreshToken,
          );
    }

    await ref.read(authServiceProvider).logout();
    await ref.read(localCacheProvider).clearAllStudentCaches();
    _invalidateStudentDataProviders();
    ref.invalidate(biometricQuickLoginProvider);
    state = const AuthState(
      status: AuthStatus.unauthenticated,
      noticeMessage: 'Anda telah keluar dari akun SIPSI Student.',
    );
  }

  Future<void> handleSessionExpired(String reason) async {
    if (state.status == AuthStatus.unauthenticated) return;
    await ref.read(localCacheProvider).clearAllStudentCaches();
    _invalidateStudentDataProviders();
    state = AuthState(
      status: AuthStatus.unauthenticated,
      noticeMessage: reason,
    );
  }

  void clearMessages() {
    state = state.copyWith(clearError: true, clearNotice: true);
  }

  void _invalidateStudentDataProviders() {
    ref.invalidate(dashboardProvider);
    ref.invalidate(scheduleProvider);
    ref.invalidate(attendanceProvider);
    ref.invalidate(historyProvider);
    ref.invalidate(statisticsProvider);
    ref.invalidate(notificationProvider);
    ref.invalidate(profileProvider);
    ref.invalidate(leaveRequestsProvider);
    ref.invalidate(announcementsProvider);
  }
}

final authProvider =
    NotifierProvider<AuthNotifier, AuthState>(AuthNotifier.new);
