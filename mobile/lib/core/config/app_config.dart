import 'package:flutter/foundation.dart';

/// Konfigurasi runtime aplikasi SIPSI Student.
///
/// Base URL dapat diubah saat build/run melalui:
/// `flutter run --dart-define=API_BASE_URL=http://192.168.1.10:4000/api`
///
/// Catatan keamanan:
/// - TIDAK PERNAH menyimpan Supabase Secret Key atau Service Role Key di aplikasi mobile.
/// - Seluruh komunikasi data wajib melalui REST API Backend Express.js SIPSI.
class AppConfig {
  const AppConfig._();

  static const String appName = 'SIPSI Student';
  static const String appTagline = 'Sistem Informasi Presensi Sekolah';

  // Lokasi Resmi Sekolah — SMAN 1 Bojonegara (Serang, Banten)
  static const String schoolName = 'SMAN 1 Bojonegara';
  static const String schoolAddress =
      'Jl. Kh. A. Bakri, Bojonegara, Kec. Bojonegara, Kabupaten Serang, Banten 42455';
  static const String schoolMapsUrl = 'https://maps.app.goo.gl/AUP88RagUwnhdzJ88';
  static const double schoolLatitude = -5.9707907;
  static const double schoolLongitude = 106.093545;

  static const String _envApiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: '',
  );
  static const String _envLanApiBaseUrl = String.fromEnvironment(
    'LAN_API_BASE_URL',
    defaultValue: 'http://10.37.185.193:4000/api',
  );

  /// Base URL default:
  /// - Jika `--dart-define=API_BASE_URL=...` diisi, gunakan nilai tersebut.
  /// - Pada perangkat fisik Android, utamakan `http://127.0.0.1:4000/api`
  ///   (lewat `adb reverse tcp:4000 tcp:4000` saat terhubung USB — bekerja
  ///   meskipun HP memakai data seluler), lalu otomatis fallback ke IP Wi-Fi
  ///   lokal laptop (`http://192.168.100.111:4000/api`) jika USB dilepas.
  static String get apiBaseUrl {
    final override = _envApiBaseUrl.trim();
    if (override.isNotEmpty) {
      return override.endsWith('/')
          ? override.substring(0, override.length - 1)
          : override;
    }

    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      return 'http://127.0.0.1:4000/api';
    }
    return 'http://localhost:4000/api';
  }

  /// Daftar kandidat Base URL untuk auto-fallback koneksi (USB <-> Wi-Fi).
  static List<String> get fallbackApiBaseUrls {
    if (_envApiBaseUrl.trim().isNotEmpty) {
      return const [];
    }
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      final lanUrl = _envLanApiBaseUrl.trim();
      final cleanLanUrl = lanUrl.endsWith('/')
          ? lanUrl.substring(0, lanUrl.length - 1)
          : lanUrl;
      return [
        'http://127.0.0.1:4000/api',
        if (cleanLanUrl.isNotEmpty) cleanLanUrl,
      ];
    }
    return const [];
  }

  static const Duration connectTimeout = Duration(seconds: 12);
  static const Duration receiveTimeout = Duration(seconds: 35);
  static const Duration sendTimeout = Duration(seconds: 20);
}
