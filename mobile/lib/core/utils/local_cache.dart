import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';

/// Cache lokal terbatas HANYA untuk data non-sensitif (jadwal & riwayat read-only)
/// saat siswa membuka aplikasi dalam kondisi offline.
///
/// Keamanan:
/// - TIDAK PERNAH menyimpan token, password, atau koordinat pribadi.
/// - Setiap cache diberi kunci `studentId` agar tidak pernah bocor lintas siswa.
/// - Seluruh cache dibersihkan saat logout.
class LocalCache {
  static const String _schedulePrefix = 'sipsi_cache_schedule_';
  static const String _historyPrefix = 'sipsi_cache_history_';
  static const String _themeModeKey = 'sipsi_theme_mode';

  Future<void> saveSchedules(
    String studentId,
    Map<String, dynamic> payload,
  ) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      '$_schedulePrefix$studentId',
      jsonEncode({
        'cachedAt': DateTime.now().toIso8601String(),
        'data': payload,
      }),
    );
  }

  Future<Map<String, dynamic>?> readSchedules(String studentId) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('$_schedulePrefix$studentId');
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      return decoded['data'] as Map<String, dynamic>?;
    } catch (_) {
      return null;
    }
  }

  Future<void> saveHistory(
    String studentId,
    List<Map<String, dynamic>> items,
  ) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      '$_historyPrefix$studentId',
      jsonEncode({
        'cachedAt': DateTime.now().toIso8601String(),
        'items': items,
      }),
    );
  }

  Future<List<Map<String, dynamic>>?> readHistory(String studentId) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('$_historyPrefix$studentId');
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      final list = decoded['items'] as List<dynamic>?;
      return list?.whereType<Map<String, dynamic>>().toList();
    } catch (_) {
      return null;
    }
  }

  Future<void> clearAllStudentCaches() async {
    final prefs = await SharedPreferences.getInstance();
    final keys = prefs.getKeys().where(
          (k) => k.startsWith(_schedulePrefix) || k.startsWith(_historyPrefix),
        );
    for (final k in keys) {
      await prefs.remove(k);
    }
  }

  Future<void> saveThemeMode(String mode) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_themeModeKey, mode);
  }

  Future<String?> readThemeMode() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_themeModeKey);
  }
}
