import 'package:material_ui/material_ui.dart';

/// Palet warna resmi SIPSI Student (konsisten dengan SIPSI Web Admin & Guru).
/// - Utama: Royal Blue modern (#2554E8) & Deep Indigo (#1636A8)
/// - Background terang: Cool Ice Slate (#F4F7FC) dengan kartu putih bersih (#FFFFFF)
/// - Status Kehadiran:
///   * Hadir     -> Hijau Emerald
///   * Terlambat -> Amber Hangat
///   * Izin      -> Ungu Violet
///   * Sakit     -> Biru Langit
///   * Alpa      -> Merah Coral
class AppColors {
  const AppColors._();

  // Brand Blue & Hero Gradients
  static const Color primary = Color(0xFF2554E8);
  static const Color primaryDark = Color(0xFF1636A8);
  static const Color primaryDeep = Color(0xFF0F2578);
  static const Color primaryLight = Color(0xFF4F7DF3);
  static const Color primarySoft = Color(0xFFEBF1FF);
  static const Color accentCyan = Color(0xFF38BDF8);

  // Light Neutrals
  static const Color backgroundLight = Color(0xFFF4F7FC);
  static const Color surfaceLight = Color(0xFFFFFFFF);
  static const Color surfaceMutedLight = Color(0xFFF8FAFE);
  static const Color borderLight = Color(0xFFE6ECF5);
  static const Color textPrimaryLight = Color(0xFF0F172A);
  static const Color textSecondaryLight = Color(0xFF64748B);
  static const Color textMutedLight = Color(0xFF94A3B8);

  // Dark Neutrals
  static const Color backgroundDark = Color(0xFF080E1A);
  static const Color surfaceDark = Color(0xFF111B2E);
  static const Color surfaceElevatedDark = Color(0xFF182640);
  static const Color borderDark = Color(0xFF233454);
  static const Color textPrimaryDark = Color(0xFFF8FAFC);
  static const Color textSecondaryDark = Color(0xFF94A3B8);
  static const Color textMutedDark = Color(0xFF64748B);

  // Attendance Status Colors
  static const Color hadir = Color(0xFF16A34A);
  static const Color hadirBg = Color(0xFFDCFCE7);

  static const Color terlambat = Color(0xFFD97706);
  static const Color terlambatBg = Color(0xFFFEF3C7);

  static const Color izin = Color(0xFF7C3AED);
  static const Color izinBg = Color(0xFFEDE9FE);

  static const Color sakit = Color(0xFF0284C7);
  static const Color sakitBg = Color(0xFFE0F2FE);

  static const Color alpa = Color(0xFFDC2626);
  static const Color alpaBg = Color(0xFFFEE2E2);

  // Gradients
  static const LinearGradient heroGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [primaryDeep, primaryDark, primary],
    stops: [0.0, 0.42, 1.0],
  );

  static const LinearGradient heroGradientDark = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF0B1C52), Color(0xFF143196), Color(0xFF1E44C8)],
    stops: [0.0, 0.45, 1.0],
  );

  static const LinearGradient primaryButtonGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [primaryLight, primary, primaryDark],
  );

  static const LinearGradient emeraldGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF22C55E), Color(0xFF16A34A)],
  );

  // Soft Shadows
  static List<BoxShadow> cardShadow(bool isDark) => isDark
      ? const [
          BoxShadow(
            color: Color(0x33000000),
            blurRadius: 16,
            offset: Offset(0, 6),
          ),
        ]
      : const [
          BoxShadow(
            color: Color(0x0C0F172A),
            blurRadius: 20,
            spreadRadius: -2,
            offset: Offset(0, 8),
          ),
          BoxShadow(
            color: Color(0x062554E8),
            blurRadius: 6,
            offset: Offset(0, 2),
          ),
        ];

  static List<BoxShadow> primaryGlow([double alpha = 0.28]) => [
        BoxShadow(
          color: primary.withValues(alpha: alpha),
          blurRadius: 18,
          spreadRadius: -2,
          offset: const Offset(0, 8),
        ),
      ];
}
