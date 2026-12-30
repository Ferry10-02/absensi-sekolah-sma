import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_formatter.dart';
import '../../models/attendance_models.dart';
import '../../providers/history_provider.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/premium_ui.dart';
import '../../widgets/state_views.dart';
import '../../widgets/status_badge.dart';

class HistoryScreen extends ConsumerWidget {
  const HistoryScreen({super.key});

  static const List<(String, String)> _periods = [
    ('all', 'Semua'),
    ('harian', 'Harian'),
    ('mingguan', 'Mingguan'),
    ('bulanan', 'Bulanan'),
    ('kustom', 'Rentang Tanggal'),
  ];

  static const List<(String, String)> _statuses = [
    ('ALL', 'Semua Status'),
    ('hadir', 'Hadir'),
    ('terlambat', 'Terlambat'),
    ('izin', 'Izin'),
    ('sakit', 'Sakit'),
    ('tidak_hadir', 'Alpa'),
  ];

  Future<void> _pickCustomRange(BuildContext context, WidgetRef ref) async {
    final now = DateTime.now();
    final range = await showDateRangePicker(
      context: context,
      firstDate: DateTime(now.year - 2),
      lastDate: now.add(const Duration(days: 1)),
      helpText: 'Pilih Rentang Tanggal Presensi',
      saveText: 'Terapkan',
    );
    if (range != null) {
      await ref.read(historyProvider.notifier).setCustomDateRange(
            DateFormatter.toIsoDate(range.start),
            DateFormatter.toIsoDate(range.end),
          );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(historyProvider);
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: Column(
          children: [
            // Hero Header Riwayat Presensi
            GradientHeroHeader(
              bottomRadius: 26,
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 18),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Riwayat Presensi',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 21,
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.3,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          state.meta.total > 0
                              ? '${state.meta.total} catatan kehadiran ditemukan'
                              : 'Pantau rekam jejak kehadiran Anda',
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
                    tooltip: 'Ajukan Izin / Sakit',
                    icon: Icons.event_note_rounded,
                    onPressed: () => context.push('/leave-requests'),
                  ),
                  const SizedBox(width: 8),
                  FilledButton.icon(
                    key: const Key('history_open_statistics_btn'),
                    onPressed: () => context.push('/statistics'),
                    style: FilledButton.styleFrom(
                      backgroundColor: Colors.white.withValues(alpha: 0.18),
                      foregroundColor: Colors.white,
                      minimumSize: const Size(0, 40),
                      padding: const EdgeInsets.symmetric(horizontal: 13),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(13),
                        side: BorderSide(
                          color: Colors.white.withValues(alpha: 0.24),
                        ),
                      ),
                    ),
                    icon: const Icon(Icons.bar_chart_rounded, size: 18),
                    label: const Text(
                      'Statistik',
                      style: TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                      ),
                    ),
                  ),
                ],
              ),
            ),

            // Filter Periode
            SizedBox(
              height: 52,
              child: ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
                scrollDirection: Axis.horizontal,
                itemCount: _periods.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (context, idx) {
                  final (code, label) = _periods[idx];
                  final selected = state.filter.period == code;
                  return SleekFilterChip(
                    label: label,
                    selected: selected,
                    onTap: () {
                      if (code == 'kustom') {
                        _pickCustomRange(context, ref);
                      } else {
                        ref.read(historyProvider.notifier).setPeriod(code);
                      }
                    },
                  );
                },
              ),
            ),

            // Filter Status Kehadiran dengan indikator warna status
            SizedBox(
              height: 46,
              child: ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 6),
                scrollDirection: Axis.horizontal,
                itemCount: _statuses.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (context, idx) {
                  final (code, label) = _statuses[idx];
                  final selected = state.filter.status == code;
                  final dotColor = code == 'ALL'
                      ? null
                      : AttendanceStatusMeta.fromCode(code).color;
                  return SleekFilterChip(
                    label: label,
                    selected: selected,
                    dotColor: dotColor,
                    onTap: () =>
                        ref.read(historyProvider.notifier).setStatus(code),
                  );
                },
              ),
            ),

            if (state.filter.period == 'kustom' &&
                state.filter.startDate != null &&
                state.filter.endDate != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 6, 16, 2),
                child: Row(
                  children: [
                    const Icon(
                      Icons.date_range_rounded,
                      size: 16,
                      color: AppColors.primary,
                    ),
                    const SizedBox(width: 6),
                    Text(
                      '${DateFormatter.formatIsoDateShort(state.filter.startDate!)} – ${DateFormatter.formatIsoDateShort(state.filter.endDate!)}',
                      style: theme.textTheme.labelMedium?.copyWith(
                        color: AppColors.primary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const Spacer(),
                    TextButton(
                      onPressed: () => _pickCustomRange(context, ref),
                      style: TextButton.styleFrom(
                        visualDensity: VisualDensity.compact,
                      ),
                      child: const Text('Ubah'),
                    ),
                  ],
                ),
              ),

            if (state.isFromCache && state.errorMessage != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 6, 16, 2),
                child: Container(
                  padding: const EdgeInsets.all(11),
                  decoration: BoxDecoration(
                    color: AppColors.terlambat.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(14),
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
                  if (state.isLoading && state.items.isEmpty) {
                    return const ListLoadingSkeleton(itemCount: 5);
                  }

                  if (state.errorMessage != null && state.items.isEmpty) {
                    return ErrorStateCard(
                      message: state.errorMessage!,
                      onRetry: () =>
                          ref.read(historyProvider.notifier).refresh(),
                    );
                  }

                  if (state.items.isEmpty) {
                    return EmptyStateCard(
                      icon: Icons.history_toggle_off_rounded,
                      title: 'Belum Ada Riwayat Presensi',
                      message:
                          'Belum ditemukan catatan kehadiran untuk filter yang dipilih.',
                      actionLabel: 'Reset Filter',
                      onAction: () async {
                        await ref
                            .read(historyProvider.notifier)
                            .setPeriod('all');
                        await ref
                            .read(historyProvider.notifier)
                            .setStatus('ALL');
                      },
                    );
                  }

                  return RefreshIndicator(
                    color: AppColors.primary,
                    onRefresh: () =>
                        ref.read(historyProvider.notifier).refresh(),
                    child: ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 10, 16, 28),
                      itemCount:
                          state.items.length + (state.meta.hasMore ? 1 : 0),
                      separatorBuilder: (_, _) => const SizedBox(height: 11),
                      itemBuilder: (context, index) {
                        if (index == state.items.length) {
                          return Padding(
                            padding: const EdgeInsets.symmetric(vertical: 8),
                            child: OutlinedButton(
                              onPressed: state.isLoadingMore
                                  ? null
                                  : () => ref
                                      .read(historyProvider.notifier)
                                      .loadMore(),
                              child: state.isLoadingMore
                                  ? const SizedBox(
                                      width: 18,
                                      height: 18,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : Text(
                                      'Muat Lebih Banyak (${state.items.length}/${state.meta.total})',
                                    ),
                            ),
                          );
                        }

                        final item = state.items[index];
                        return _HistoryCard(
                          item: item,
                          secondaryText: secondaryText,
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

class _HistoryCard extends StatelessWidget {
  const _HistoryCard({required this.item, required this.secondaryText});

  final AttendanceHistoryItem item;
  final Color secondaryText;

  String _verificationLabel(String method) {
    switch (method.toLowerCase()) {
      case 'gps_wajah':
        return 'Wajah + GPS';
      case 'gps':
        return 'GPS';
      default:
        return 'Input Guru';
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final meta = AttendanceStatusMeta.fromCode(item.status);

    return SurfaceCard(
      padding: const EdgeInsets.all(15),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Container(
              width: 4,
              decoration: BoxDecoration(
                color: meta.color,
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text(
                        DateFormatter.formatIsoDateShort(item.date),
                        style: theme.textTheme.labelMedium?.copyWith(
                          color: secondaryText,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const Spacer(),
                      StatusBadge(status: item.status, compact: true),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    item.subjectName,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                      fontSize: 15.5,
                      letterSpacing: -0.2,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Row(
                    children: [
                      Icon(
                        Icons.person_outline_rounded,
                        size: 14.5,
                        color: secondaryText,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          item.teacherName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: secondaryText,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Icon(
                        Icons.access_time_rounded,
                        size: 14.5,
                        color: secondaryText,
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          item.checkInAt != null
                              ? 'Check-in ${DateFormatter.formatTimestampTime(item.checkInAt)} WIB (${item.sessionTime})'
                              : 'Jadwal sesi ${item.sessionTime} WIB',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: secondaryText,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      _HistoryMetaPill(
                        icon: item.verificationMethod == 'gps_wajah'
                            ? Icons.face_retouching_natural_rounded
                            : Icons.verified_outlined,
                        label: _verificationLabel(item.verificationMethod),
                      ),
                      if (item.gpsDistanceMeters != null)
                        _HistoryMetaPill(
                          icon: Icons.location_on_outlined,
                          label: '${item.gpsDistanceMeters!.round()} m',
                        ),
                    ],
                  ),
                  if (item.notes.trim().isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: isDark
                            ? AppColors.surfaceElevatedDark
                            : AppColors.surfaceMutedLight,
                        borderRadius: BorderRadius.circular(11),
                        border: Border.all(
                          color: isDark
                              ? AppColors.borderDark
                              : AppColors.borderLight,
                        ),
                      ),
                      child: Text(
                        'Catatan: ${item.notes}',
                        style: theme.textTheme.bodySmall?.copyWith(
                          fontStyle: FontStyle.italic,
                          color: secondaryText,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _HistoryMetaPill extends StatelessWidget {
  const _HistoryMetaPill({
    required this.icon,
    required this.label,
  });

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3.5),
      decoration: BoxDecoration(
        color: isDark
            ? AppColors.surfaceElevatedDark
            : AppColors.primarySoft.withValues(alpha: 0.65),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            icon,
            size: 12.5,
            color: isDark ? AppColors.primaryLight : AppColors.primary,
          ),
          const SizedBox(width: 4),
          Text(
            label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: isDark ? AppColors.primaryLight : AppColors.primary,
            ),
          ),
        ],
      ),
    );
  }
}
