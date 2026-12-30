import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

enum BiometricModality {
  fingerprint,
  face,
  biometric,
  none,
}

class BiometricCapability {
  const BiometricCapability({
    required this.isSupported,
    required this.canAuthenticate,
    required this.needsEnrollment,
    required this.hasFingerprint,
    required this.hasFace,
    required this.hasIris,
  });

  const BiometricCapability.unavailable()
      : isSupported = false,
        canAuthenticate = false,
        needsEnrollment = false,
        hasFingerprint = false,
        hasFace = false,
        hasIris = false;

  final bool isSupported;
  final bool canAuthenticate;
  final bool needsEnrollment;
  final bool hasFingerprint;
  final bool hasFace;
  final bool hasIris;

  BiometricModality get modality {
    if (!isSupported) return BiometricModality.none;
    if (hasFingerprint) return BiometricModality.fingerprint;
    if (hasFace) return BiometricModality.face;
    return BiometricModality.biometric;
  }

  String get shortLabel => switch (modality) {
        BiometricModality.fingerprint => 'Sidik Jari',
        BiometricModality.face => 'Biometrik Wajah',
        BiometricModality.biometric => 'Biometrik',
        BiometricModality.none => 'Tidak Didukung',
      };

  String get actionLabel => switch (modality) {
        BiometricModality.fingerprint => 'Masuk dengan Sidik Jari',
        BiometricModality.face => 'Masuk dengan Biometrik Wajah',
        BiometricModality.biometric => 'Masuk dengan Biometrik',
        BiometricModality.none => 'Biometrik Tidak Tersedia',
      };
}

class BiometricAuthResult {
  const BiometricAuthResult({
    required this.authenticated,
    required this.code,
    required this.message,
  });

  final bool authenticated;
  final String code;
  final String message;

  bool get isCanceled => code == 'CANCELED';
}

class BiometricEnrollmentData {
  const BiometricEnrollmentData({
    required this.email,
    required this.name,
    required this.refreshToken,
  });

  final String email;
  final String name;
  final String refreshToken;
}

/// Layanan autentikasi biometrik perangkat (Sidik Jari / Wajah / Biometrik HP).
///
/// Keamanan:
/// - Tidak pernah menyimpan kata sandi pengguna.
/// - Hanya menyimpan refresh token terenkripsi di Android Keystore / iOS Keychain
///   yang baru dipakai memanggil `/api/auth/refresh` setelah verifikasi sensor HP lulus.
abstract class BiometricAuthService {
  Future<BiometricCapability> getCapabilities();
  Future<BiometricAuthResult> authenticate({
    required String title,
    required String subtitle,
    String negativeButtonText = 'Gunakan Kata Sandi',
  });
  Future<bool> openBiometricSettings();
  Future<BiometricEnrollmentData?> getEnrollment();
  Future<void> saveEnrollment({
    required String email,
    required String name,
    required String refreshToken,
  });
  Future<void> updateRefreshTokenIfEnrolled({
    required String email,
    required String refreshToken,
  });
  Future<void> clearEnrollment();
}

class NativeBiometricAuthService implements BiometricAuthService {
  NativeBiometricAuthService({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();

  static const MethodChannel _channel =
      MethodChannel('id.sch.sipsi/biometric_auth');

  static const String _keyRefreshToken = 'sipsi_bio_quick_refresh_token';
  static const String _keyEmail = 'sipsi_bio_quick_email';
  static const String _keyName = 'sipsi_bio_quick_name';

  final FlutterSecureStorage _storage;

  @override
  Future<BiometricCapability> getCapabilities() async {
    if (kIsWeb) return const BiometricCapability.unavailable();
    try {
      final raw = await _channel.invokeMapMethod<String, dynamic>(
        'getCapabilities',
      );
      if (raw == null) return const BiometricCapability.unavailable();
      return BiometricCapability(
        isSupported: raw['isSupported'] == true,
        canAuthenticate: raw['canAuthenticate'] == true,
        needsEnrollment: raw['needsEnrollment'] == true,
        hasFingerprint: raw['hasFingerprint'] == true,
        hasFace: raw['hasFace'] == true,
        hasIris: raw['hasIris'] == true,
      );
    } on MissingPluginException {
      return const BiometricCapability.unavailable();
    } catch (_) {
      return const BiometricCapability.unavailable();
    }
  }

  @override
  Future<BiometricAuthResult> authenticate({
    required String title,
    required String subtitle,
    String negativeButtonText = 'Gunakan Kata Sandi',
  }) async {
    if (kIsWeb) {
      return const BiometricAuthResult(
        authenticated: false,
        code: 'UNSUPPORTED',
        message: 'Biometrik tidak tersedia pada browser web.',
      );
    }
    try {
      final raw = await _channel.invokeMapMethod<String, dynamic>(
        'authenticate',
        {
          'title': title,
          'subtitle': subtitle,
          'negativeButtonText': negativeButtonText,
        },
      );
      if (raw == null) {
        return const BiometricAuthResult(
          authenticated: false,
          code: 'ERROR',
          message: 'Gagal memverifikasi biometrik perangkat.',
        );
      }
      return BiometricAuthResult(
        authenticated: raw['authenticated'] == true,
        code: (raw['code'] as String?) ?? 'ERROR',
        message: (raw['message'] as String?) ??
            'Verifikasi biometrik tidak berhasil.',
      );
    } on MissingPluginException {
      return const BiometricAuthResult(
        authenticated: false,
        code: 'UNSUPPORTED',
        message: 'Perangkat ini tidak mendukung sensor biometrik.',
      );
    } catch (_) {
      return const BiometricAuthResult(
        authenticated: false,
        code: 'ERROR',
        message: 'Terjadi gangguan saat membuka sensor biometrik HP.',
      );
    }
  }

  @override
  Future<bool> openBiometricSettings() async {
    if (kIsWeb) return false;
    try {
      final ok = await _channel.invokeMethod<bool>('openBiometricSettings');
      return ok ?? false;
    } catch (_) {
      return false;
    }
  }

  @override
  Future<BiometricEnrollmentData?> getEnrollment() async {
    try {
      final token = await _storage.read(key: _keyRefreshToken);
      final email = await _storage.read(key: _keyEmail);
      final name = await _storage.read(key: _keyName);
      if (token == null ||
          token.isEmpty ||
          email == null ||
          email.isEmpty) {
        return null;
      }
      return BiometricEnrollmentData(
        email: email,
        name: (name == null || name.isEmpty) ? email : name,
        refreshToken: token,
      );
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> saveEnrollment({
    required String email,
    required String name,
    required String refreshToken,
  }) async {
    if (refreshToken.isEmpty || email.isEmpty) return;
    try {
      await _storage.write(key: _keyRefreshToken, value: refreshToken);
      await _storage.write(key: _keyEmail, value: email.trim().toLowerCase());
      await _storage.write(key: _keyName, value: name.trim());
    } catch (_) {
      // Abaikan bila keystore tidak tersedia di lingkungan test.
    }
  }

  @override
  Future<void> updateRefreshTokenIfEnrolled({
    required String email,
    required String refreshToken,
  }) async {
    if (refreshToken.isEmpty || email.isEmpty) return;
    final current = await getEnrollment();
    if (current == null) return;
    if (current.email.trim().toLowerCase() != email.trim().toLowerCase()) {
      return;
    }
    try {
      await _storage.write(key: _keyRefreshToken, value: refreshToken);
    } catch (_) {}
  }

  @override
  Future<void> clearEnrollment() async {
    try {
      await _storage.delete(key: _keyRefreshToken);
      await _storage.delete(key: _keyEmail);
      await _storage.delete(key: _keyName);
    } catch (_) {}
  }
}
