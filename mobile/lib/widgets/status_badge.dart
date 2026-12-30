import 'package:material_ui/material_ui.dart';
import '../core/theme/app_colors.dart';

class AttendanceStatusMeta {
  const AttendanceStatusMeta({
    required this.label,
    required this.color,
    required this.background,
    required this.icon,
  });

  final String label;
  final Color color;
  final Color background;
  final IconData icon;

  static AttendanceStatusMeta fromCode(String status) {
    switch (status.toLowerCase()) {
      case 'hadir':
        return const AttendanceStatusMeta(
          label: 'Hadir',
          color: AppColors.hadir,
          background: AppColors.hadirBg,
          icon: Icons.check_circle_rounded,
        );
      case 'terlambat':
        return const AttendanceStatusMeta(
          label: 'Terlambat',
          color: AppColors.terlambat,
          background: AppColors.terlambatBg,
          icon: Icons.schedule_rounded,
        );
      case 'izin':
        return const AttendanceStatusMeta(
          label: 'Izin',
          color: AppColors.izin,
          background: AppColors.izinBg,
          icon: Icons.assignment_turned_in_rounded,
        );
      case 'sakit':
        return const AttendanceStatusMeta(
          label: 'Sakit',
          color: AppColors.sakit,
          background: AppColors.sakitBg,
          icon: Icons.medical_services_rounded,
        );
      case 'tidak_hadir':
      case 'alpa':
        return const AttendanceStatusMeta(
          label: 'Alpa',
          color: AppColors.alpa,
          background: AppColors.alpaBg,
          icon: Icons.cancel_rounded,
        );
      case 'berlangsung':
        return const AttendanceStatusMeta(
          label: 'Berlangsung',
          color: AppColors.hadir,
          background: AppColors.hadirBg,
          icon: Icons.sensors_rounded,
        );
      case 'akan_datang':
      case 'belum_dimulai':
        return const AttendanceStatusMeta(
          label: 'Akan Datang',
          color: AppColors.primary,
          background: AppColors.primarySoft,
          icon: Icons.upcoming_rounded,
        );
      case 'selesai':
        return const AttendanceStatusMeta(
          label: 'Selesai',
          color: AppColors.textSecondaryLight,
          background: Color(0xFFE2E8F0),
          icon: Icons.task_alt_rounded,
        );
      default:
        return const AttendanceStatusMeta(
          label: 'Terjadwal',
          color: AppColors.primary,
          background: AppColors.primarySoft,
          icon: Icons.event_note_rounded,
        );
    }
  }
}

class StatusBadge extends StatelessWidget {
  const StatusBadge({
    super.key,
    required this.status,
    this.customLabel,
    this.compact = false,
  });

  final String status;
  final String? customLabel;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final meta = AttendanceStatusMeta.fromCode(status);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bgColor =
        isDark ? meta.color.withValues(alpha: 0.22) : meta.background;

    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 8.5 : 10.5,
        vertical: compact ? 4 : 5.5,
      ),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(
          color: meta.color.withValues(alpha: isDark ? 0.35 : 0.22),
          width: 0.8,
        ),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            meta.icon,
            size: compact ? 13 : 14,
            color: meta.color,
          ),
          const SizedBox(width: 4.5),
          Text(
            customLabel ?? meta.label,
            style: TextStyle(
              color: meta.color,
              fontSize: compact ? 11 : 12,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.05,
            ),
          ),
        ],
      ),
    );
  }
}
