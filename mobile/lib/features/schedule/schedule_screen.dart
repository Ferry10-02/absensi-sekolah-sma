import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/theme/app_colors.dart';
import '../../models/schedule_model.dart';
import '../../providers/schedule_provider.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/premium_ui.dart';
import '../../widgets/state_views.dart';
import '../../widgets/status_badge.dart';

class ScheduleScreen extends ConsumerStatefulWidget {
  const ScheduleScreen({super.key});

  @override
  ConsumerState<ScheduleScreen> createState() => _ScheduleScreenState();
}

class _ScheduleScreenState extends ConsumerState<ScheduleScreen> {
  static const List<String> _days = [
    'ALL',
    'Senin',
    'Selasa',
    'Rabu',
    'Kamis',
    'Jumat',
    'Sabtu',
  ];

  bool _onlyToday = false;

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(scheduleProvider);
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;

    final bundle = state.bundle;
    final items = _onlyToday
        ? (bundle?.todaySchedules ?? const <ScheduleItem>[])
        : state.filteredSchedules;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: Column(
          children: [
            // Hero Header Jadwal
            GradientHeroHeader(
              bottomRadius: 26,
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text(
                              'Jadwal Pelajaran',
                              style: TextStyle(
                                color: Colors.white,
                                fontSize: 21,
                                fontWeight: FontWeight.w800,
                                letterSpacing: -0.3,
                              ),
                            ),
                            const SizedBox(height: 3),
                            Text(
                              bundle != null
                                  ? 'Kelas ${bundle.className} • Hari ini ${bundle.todayDayName}'
                                  : 'Jadwal resmi kelas Anda',
                              style: TextStyle(
                                color: Colors.white.withValues(alpha: 0.85),
                                fontSize: 12.5,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ],
                        ),
                      ),
                      HeroIconButton(
                        tooltip: 'Muat ulang jadwal',
                        icon: Icons.refresh_rounded,
                        onPressed: () => ref
                            .read(scheduleProvider.notifier)
                            .loadSchedules(),
                      ),
                    ],
                  ),
                  if (bundle != null) ...[
                    const SizedBox(height: 14),
                    // Toggle Hari Ini vs Mingguan (Glass Pill Switch)
                    Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.16),
                        borderRadius: BorderRadius.circular(15),
                        border: Border.all(
                          color: Colors.white.withValues(alpha: 0.22),
                        ),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: _ModeTab(
                              label: 'Hari Ini',
                              icon: Icons.today_rounded,
                              selected: _onlyToday,
                              onTap: () => setState(() => _onlyToday = true),
                            ),
                          ),
                          const SizedBox(width: 4),
                          Expanded(
                            child: _ModeTab(
                              label: 'Mingguan',
                              icon: Icons.calendar_view_week_rounded,
                              selected: !_onlyToday,
                              onTap: () => setState(() => _onlyToday = false),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),

            // Filter Hari saat mode Mingguan
            if (bundle != null && !_onlyToday)
              SizedBox(
                height: 52,
                child: ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 10, 16, 6),
                  scrollDirection: Axis.horizontal,
                  itemCount: _days.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 8),
                  itemBuilder: (context, index) {
                    final day = _days[index];
                    final selected = state.selectedDay == day;
                    return SleekFilterChip(
                      label: day == 'ALL' ? 'Semua' : day,
                      selected: selected,
                      onTap: () =>
                          ref.read(scheduleProvider.notifier).selectDay(day),
                    );
                  },
                ),
              ),

            if (bundle != null &&
                bundle.isFromCache &&
                state.errorMessage != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                child: Container(
                  padding: const EdgeInsets.all(11),
                  decoration: BoxDecoration(
                    color: AppColors.terlambat.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: AppColors.terlambat.withValues(alpha: 0.3),
                    ),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.cloud_off_rounded,
                        size: 18,
                        color: AppColors.terlambat,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          state.errorMessage!,
                          style: theme.textTheme.bodySmall?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

            Expanded(
              child: Builder(
                builder: (context) {
                  if (state.isLoading && bundle == null) {
                    return const ListLoadingSkeleton(itemCount: 5);
                  }

                  if (state.errorMessage != null && bundle == null) {
                    return ErrorStateCard(
                      message: state.errorMessage!,
                      onRetry: () =>
                          ref.read(scheduleProvider.notifier).loadSchedules(),
                    );
                  }

                  if (items.isEmpty) {
                    return EmptyStateCard(
                      icon: Icons.calendar_today_outlined,
                      title: _onlyToday
                          ? 'Tidak Ada Pelajaran Hari Ini'
                          : 'Jadwal Tidak Ditemukan',
                      message: _onlyToday
                          ? 'Kelas ${bundle?.className ?? '-'} tidak memiliki jadwal pelajaran pada hari ${bundle?.todayDayName ?? 'ini'}.'
                          : 'Tidak ada mata pelajaran pada filter hari yang dipilih.',
                      actionLabel: 'Muat Ulang',
                      onAction: () =>
                          ref.read(scheduleProvider.notifier).loadSchedules(),
                    );
                  }

                  return RefreshIndicator(
                    color: AppColors.primary,
                    onRefresh: () =>
                        ref.read(scheduleProvider.notifier).loadSchedules(),
                    child: ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
                      itemCount: items.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 12),
                      itemBuilder: (context, index) {
                        final item = items[index];
                        return _ScheduleCard(
                          item: item,
                          secondaryText: secondaryText,
                          onOpenAttendance: item.activeSessionId != null
                              ? () => context.go('/attendance')
                              : null,
                        );
                      },
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ModeTab extends StatelessWidget {
  const _ModeTab({
    required this.label,
    required this.icon,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(11),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 1000),
        curve: Curves.easeOutExpo,
        padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 10),
        decoration: BoxDecoration(
          color: selected ? Colors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(11),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 15.5,
              color: selected ? AppColors.primary : Colors.white,
            ),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: selected ? AppColors.primary : Colors.white,
                  fontSize: 12.5,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ScheduleCard extends StatelessWidget {
  const _ScheduleCard({
    required this.item,
    required this.secondaryText,
    this.onOpenAttendance,
  });

  final ScheduleItem item;
  final Color secondaryText;
  final VoidCallback? onOpenAttendance;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final meta = AttendanceStatusMeta.fromCode(item.status);
    final isLive = onOpenAttendance != null;

    return SurfaceCard(
      padding: const EdgeInsets.all(16),
      borderColor: isLive ? AppColors.hadir.withValues(alpha: 0.45) : null,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4.5),
                decoration: BoxDecoration(
                  color: item.isToday
                      ? AppColors.primary
                      : (isDark
                          ? AppColors.surfaceElevatedDark
                          : AppColors.primarySoft),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  item.isToday ? '${item.dayName} • Hari Ini' : item.dayName,
                  style: TextStyle(
                    color: item.isToday
                        ? Colors.white
                        : (isDark
                            ? AppColors.primaryLight
                            : AppColors.primary),
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const Spacer(),
              StatusBadge(status: item.status, compact: true),
            ],
          ),
          const SizedBox(height: 14),
          IntrinsicHeight(
            child: Row(
              children: [
                Container(
                  width: 4,
                  decoration: BoxDecoration(
                    color: meta.color,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                const SizedBox(width: 12),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 11,
                    vertical: 9,
                  ),
                  decoration: BoxDecoration(
                    color: isDark
                        ? AppColors.surfaceElevatedDark
                        : AppColors.surfaceMutedLight,
                    borderRadius: BorderRadius.circular(13),
                    border: Border.all(
                      color:
                          isDark ? AppColors.borderDark : AppColors.borderLight,
                    ),
                  ),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(
                        item.startTime,
                        style: TextStyle(
                          color: isDark
                              ? AppColors.primaryLight
                              : AppColors.primary,
                          fontWeight: FontWeight.w900,
                          fontSize: 13.5,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        item.endTime,
                        style: TextStyle(
                          color: secondaryText,
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          fontFeatures: const [FontFeature.tabularFigures()],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 13),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(
                        item.subjectName,
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w800,
                          fontSize: 16,
                          letterSpacing: -0.2,
                        ),
                      ),
                      const SizedBox(height: 5),
                      _InfoRow(
                        icon: Icons.person_outline_rounded,
                        text: item.teacherName,
                        color: secondaryText,
                      ),
                      const SizedBox(height: 3),
                      _InfoRow(
                        icon: Icons.meeting_room_outlined,
                        text: item.room,
                        color: secondaryText,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (onOpenAttendance != null) ...[
            const SizedBox(height: 14),
            PrimaryGradientButton(
              onPressed: onOpenAttendance,
              gradient: AppColors.emeraldGradient,
              height: 46,
              icon: Icons.face_retouching_natural_rounded,
              label: 'Sesi Dibuka — Lakukan Presensi',
            ),
          ],
        ],
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({
    required this.icon,
    required this.text,
    required this.color,
  });

  final IconData icon;
  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 14.5, color: color),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            text,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: color,
                  fontWeight: FontWeight.w600,
                ),
          ),
        ),
      ],
    );
  }
}
