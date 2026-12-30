import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/network/api_exception.dart';
import '../../core/theme/app_colors.dart';
import '../../models/statistics_model.dart';
import '../../providers/statistics_provider.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/premium_ui.dart';
import '../../widgets/state_views.dart';

class StatisticsScreen extends ConsumerWidget {
  const StatisticsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final statsAsync = ref.watch(statisticsProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Statistik Kehadiran'),
        actions: [
          IconButton(
            tooltip: 'Segarkan statistik',
            icon: const Icon(Icons.refresh_rounded),
            onPressed: () => ref.read(statisticsProvider.notifier).refresh(),
          ),
        ],
      ),
      body: statsAsync.when(
        loading: () => const ListLoadingSkeleton(itemCount: 4),
        error: (err, _) => ErrorStateCard(
          isOffline: err is ApiException && err.isOffline,
          message: err.toString(),
          onRetry: () => ref.read(statisticsProvider.notifier).refresh(),
        ),
        data: (stats) => RefreshIndicator(
          color: AppColors.primary,
          onRefresh: () => ref.read(statisticsProvider.notifier).refresh(),
          child: _StatisticsBody(stats: stats),
        ),
      ),
    );
  }
}

class _StatisticsBody extends StatelessWidget {
  const _StatisticsBody({required this.stats});

  final AttendanceStatistics stats;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText = isDark
        ? AppColors.textSecondaryDark
        : AppColors.textSecondaryLight;

    return SingleChildScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 30),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Kartu Utama Persentase Kehadiran (Gradient Hero)
          Container(
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              gradient: isDark
                  ? AppColors.heroGradientDark
                  : AppColors.heroGradient,
              borderRadius: BorderRadius.circular(24),
              boxShadow: AppColors.primaryGlow(0.28),
            ),
            child: Row(
              children: [
                SizedBox(
                  width: 90,
                  height: 90,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      CircularProgressIndicator(
                        value: (stats.attendancePercentage / 100).clamp(
                          0.0,
                          1.0,
                        ),
                        strokeWidth: 9.5,
                        backgroundColor: Colors.white.withValues(alpha: 0.22),
                        valueColor: const AlwaysStoppedAnimation(Colors.white),
                        strokeCap: StrokeCap.round,
                      ),
                      Center(
                        child: Text(
                          '${stats.attendancePercentage.toStringAsFixed(0)}%',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 22,
                            fontWeight: FontWeight.w900,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 18),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Persentase Kehadiran',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.2,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        stats.totalRecords > 0
                            ? 'Dihitung dari ${stats.totalRecords} catatan presensi aktual pada database SIPSI.'
                            : 'Belum ada data presensi tercatat. Statistik akan terisi otomatis setelah presensi berjalan.',
                        style: TextStyle(
                          color: Colors.white.withValues(alpha: 0.88),
                          fontSize: 12.5,
                          height: 1.45,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 22),

          // Rincian 5 Status
          const SectionHeader(
            title: 'Rincian Status Kehadiran',
            subtitle: 'Distribusi lengkap berdasarkan seluruh sesi tercatat',
          ),
          const SizedBox(height: 12),
          SurfaceCard(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                _BreakdownRow(
                  label: 'Total Hadir',
                  count: stats.hadir,
                  total: stats.totalRecords,
                  color: AppColors.hadir,
                  icon: Icons.check_circle_rounded,
                ),
                const SizedBox(height: 12),
                _BreakdownRow(
                  label: 'Total Terlambat',
                  count: stats.terlambat,
                  total: stats.totalRecords,
                  color: AppColors.terlambat,
                  icon: Icons.schedule_rounded,
                ),
                const SizedBox(height: 12),
                _BreakdownRow(
                  label: 'Total Izin',
                  count: stats.izin,
                  total: stats.totalRecords,
                  color: AppColors.izin,
                  icon: Icons.assignment_turned_in_rounded,
                ),
                const SizedBox(height: 12),
                _BreakdownRow(
                  label: 'Total Sakit',
                  count: stats.sakit,
                  total: stats.totalRecords,
                  color: AppColors.sakit,
                  icon: Icons.medical_services_rounded,
                ),
                const SizedBox(height: 12),
                _BreakdownRow(
                  label: 'Total Alpa',
                  count: stats.alpa,
                  total: stats.totalRecords,
                  color: AppColors.alpa,
                  icon: Icons.cancel_rounded,
                ),
              ],
            ),
          ),
          const SizedBox(height: 22),

          // Grafik Kehadiran Bulanan
          const SectionHeader(
            title: 'Grafik Kehadiran Bulanan',
            subtitle: 'Tren persentase kehadiran per bulan',
          ),
          const SizedBox(height: 12),
          if (stats.monthly.isEmpty)
            SurfaceCard(
              padding: const EdgeInsets.all(18),
              child: Row(
                children: [
                  TintedIconBox(
                    icon: Icons.bar_chart_rounded,
                    color: secondaryText,
                    size: 42,
                    iconSize: 22,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      'Belum ada data bulanan. Grafik akan tampil otomatis sesuai catatan presensi bulanan Anda.',
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: secondaryText,
                      ),
                    ),
                  ),
                ],
              ),
            )
          else
            SurfaceCard(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    height: 195,
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: stats.monthly.map((m) {
                        final heightFactor = (m.attendancePercentage / 100)
                            .clamp(0.08, 1.0);
                        return Expanded(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 6),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.end,
                              children: [
                                Text(
                                  '${m.attendancePercentage.toStringAsFixed(0)}%',
                                  style: theme.textTheme.labelSmall?.copyWith(
                                    fontWeight: FontWeight.w800,
                                    color: isDark
                                        ? AppColors.primaryLight
                                        : AppColors.primary,
                                    fontFeatures: const [
                                      FontFeature.tabularFigures(),
                                    ],
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Expanded(
                                  child: Container(
                                    width: double.infinity,
                                    alignment: Alignment.bottomCenter,
                                    decoration: BoxDecoration(
                                      color: isDark
                                          ? AppColors.surfaceElevatedDark
                                          : AppColors.surfaceMutedLight,
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: FractionallySizedBox(
                                      heightFactor: heightFactor,
                                      widthFactor: 1.0,
                                      child: Container(
                                        decoration: BoxDecoration(
                                          gradient: const LinearGradient(
                                            begin: Alignment.topCenter,
                                            end: Alignment.bottomCenter,
                                            colors: [
                                              AppColors.primaryLight,
                                              AppColors.primary,
                                            ],
                                          ),
                                          borderRadius: BorderRadius.circular(
                                            12,
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  m.label,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: theme.textTheme.labelSmall?.copyWith(
                                    color: secondaryText,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Divider(),
                  const SizedBox(height: 8),
                  ...stats.monthly.reversed.map(
                    (m) => Padding(
                      padding: const EdgeInsets.symmetric(vertical: 5),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              m.label,
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          Text(
                            'H:${m.hadir} • T:${m.terlambat} • I:${m.izin} • S:${m.sakit} • A:${m.alpa}',
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: secondaryText,
                              fontWeight: FontWeight.w600,
                              fontFeatures: const [
                                FontFeature.tabularFigures(),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _BreakdownRow extends StatelessWidget {
  const _BreakdownRow({
    required this.label,
    required this.count,
    required this.total,
    required this.color,
    required this.icon,
  });

  final String label;
  final int count;
  final int total;
  final Color color;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final ratio = total > 0 ? (count / total).clamp(0.0, 1.0) : 0.0;
    final pct = (ratio * 100).round();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            TintedIconBox(
              icon: icon,
              color: color,
              size: 30,
              iconSize: 16,
              borderRadius: 9,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                label,
                style: const TextStyle(
                  fontWeight: FontWeight.w700,
                  fontSize: 13.5,
                ),
              ),
            ),
            Text(
              '$count kali',
              style: TextStyle(
                fontWeight: FontWeight.w800,
                color: color,
                fontSize: 13.5,
                fontFeatures: const [FontFeature.tabularFigures()],
              ),
            ),
            const SizedBox(width: 6),
            Text(
              '($pct%)',
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w600,
                color: Theme.of(context).brightness == Brightness.dark
                    ? AppColors.textSecondaryDark
                    : AppColors.textSecondaryLight,
              ),
            ),
          ],
        ),
        const SizedBox(height: 7),
        ClipRRect(
          borderRadius: BorderRadius.circular(999),
          child: LinearProgressIndicator(
            value: ratio,
            minHeight: 7.5,
            backgroundColor: color.withValues(alpha: 0.14),
            valueColor: AlwaysStoppedAnimation(color),
          ),
        ),
      ],
    );
  }
}
