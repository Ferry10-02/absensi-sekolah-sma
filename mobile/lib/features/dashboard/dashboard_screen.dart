import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_formatter.dart';
import '../../core/utils/gallery_picker.dart';
import '../../models/announcement_model.dart';
import '../../models/dashboard_model.dart';
import '../../providers/announcement_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/premium_ui.dart';
import '../../widgets/sipsi_loading_overlay.dart';
import '../../widgets/state_views.dart';
import '../../widgets/status_badge.dart';

class DashboardScreen extends ConsumerWidget {
  const DashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final dashAsync = ref.watch(dashboardProvider);
    final announcementsAsync = ref.watch(announcementsProvider);
    final latestAnnouncements =
        announcementsAsync.asData?.value ?? const <StudentAnnouncement>[];

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: dashAsync.when(
          loading: () => const _DashboardSkeleton(),
          error: (err, _) {
            final isOffline = err is ApiException && err.isOffline;
            return SafeArea(
              child: ErrorStateCard(
                isOffline: isOffline,
                message: err.toString(),
                onRetry: () => ref.read(dashboardProvider.notifier).refresh(),
              ),
            );
          },
          data: (data) => RefreshIndicator(
            color: AppColors.primary,
            onRefresh: () async {
              await Future.wait([
                ref.read(dashboardProvider.notifier).refresh(),
                ref.read(announcementsProvider.notifier).refresh(),
              ]);
            },
            child: _DashboardBody(
              data: data,
              announcements: latestAnnouncements,
            ),
          ),
        ),
      ),
    );
  }
}

class _DashboardBody extends StatelessWidget {
  const _DashboardBody({
    required this.data,
    this.announcements = const [],
  });

  final StudentDashboardData data;
  final List<StudentAnnouncement> announcements;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;
    final accent = isDark ? AppColors.primaryLight : AppColors.primary;

    final hasPendingActive =
        data.activeSessions.any((s) => !s.alreadyCheckedIn);

    return CustomScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      slivers: [
        // 1. Hero Header Biru Lengkung + Kartu Status Melayang (seperti referensi)
        SliverToBoxAdapter(
          child: _HeroWithFloatingCard(
            data: data,
            hasPendingActive: hasPendingActive,
          ),
        ),

        // 2. Akses Cepat — Grid 4 Kolom Ikon Berwarna + Animasi Sentuh Kenyal 1 Detik
        SliverToBoxAdapter(
          child: FadeSlideIn(
            offsetY: 14,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(
                        Icons.grid_view_rounded,
                        size: 19,
                        color: accent,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Akses Cepat',
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.25,
                          ),
                        ),
                      ),
                      BouncyTap(
                        borderRadius: 999,
                        onTap: () => SipsiTransitionLoader.run(
                          context,
                          label: 'Membuka Jadwal...',
                          onComplete: () => context.go('/schedule'),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 4,
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                'Lihat Semua',
                                style: TextStyle(
                                  color: accent,
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              const SizedBox(width: 2),
                              Icon(
                                Icons.chevron_right_rounded,
                                size: 16,
                                color: accent,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: _QuickActionGridCard(
                          icon: Icons.verified_user_rounded,
                          label: 'Presensi',
                          subtitle: 'Wajah & GPS',
                          gradient: const LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [Color(0xFF3B82F6), Color(0xFF1D4ED8)],
                          ),
                          burstColor: AppColors.primary,
                          showLiveDot: hasPendingActive,
                          onTap: () => SipsiTransitionLoader.run(
                            context,
                            label: 'Membuka Presensi...',
                            onComplete: () => context.go('/attendance'),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _QuickActionGridCard(
                          icon: Icons.assignment_turned_in_rounded,
                          label: 'Tugas',
                          subtitle: 'Kumpul & Nilai',
                          gradient: const LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [Color(0xFF8B5CF6), Color(0xFF6D28D9)],
                          ),
                          burstColor: const Color(0xFF7C3AED),
                          onTap: () => SipsiTransitionLoader.run(
                            context,
                            label: 'Membuka Tugas...',
                            onComplete: () => context.push('/tasks'),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _QuickActionGridCard(
                          icon: Icons.bar_chart_rounded,
                          label: 'Statistik',
                          subtitle: 'Rekap Bulanan',
                          gradient: const LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [Color(0xFF22C55E), Color(0xFF15803D)],
                          ),
                          burstColor: AppColors.hadir,
                          onTap: () => SipsiTransitionLoader.run(
                            context,
                            label: 'Membuka Statistik...',
                            onComplete: () => context.push('/statistics'),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _QuickActionGridCard(
                          icon: Icons.calendar_month_rounded,
                          label: 'Jadwal',
                          subtitle: 'Pelajaran',
                          gradient: const LinearGradient(
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                            colors: [Color(0xFFF59E0B), Color(0xFFD97706)],
                          ),
                          burstColor: AppColors.terlambat,
                          onTap: () => SipsiTransitionLoader.run(
                            context,
                            label: 'Membuka Jadwal...',
                            onComplete: () => context.go('/schedule'),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  SurfaceCard(
                    key: const Key('dashboard_leave_request_card'),
                    borderRadius: 18,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 12,
                    ),
                    onTap: () => SipsiTransitionLoader.run(
                      context,
                      label: 'Membuka Izin & Sakit...',
                      onComplete: () => context.push('/leave-requests'),
                    ),
                    child: Row(
                      children: [
                        const TintedIconBox(
                          icon: Icons.event_note_rounded,
                          color: AppColors.izin,
                          size: 38,
                          iconSize: 20,
                          borderRadius: 12,
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Pengajuan Izin & Sakit',
                                style: TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13.5,
                                ),
                              ),
                              const SizedBox(height: 1),
                              Text(
                                'Ajukan izin/sakit langsung ke guru & pantau persetujuan',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 11.5,
                                  color: secondaryText,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 6),
                        const Icon(
                          Icons.chevron_right_rounded,
                          color: AppColors.izin,
                        ),
                      ],
                    ),
                  ),
                  if (announcements.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    SurfaceCard(
                      key: const Key('dashboard_announcement_card'),
                      borderRadius: 18,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 12,
                      ),
                      onTap: () => SipsiTransitionLoader.run(
                        context,
                        label: 'Membuka Pengumuman...',
                        onComplete: () => context.push('/notifications'),
                      ),
                      child: Row(
                        children: [
                          TintedIconBox(
                            icon: announcements.first.isImportant
                                ? Icons.campaign_rounded
                                : Icons.notifications_active_rounded,
                            color: announcements.first.isImportant
                                ? AppColors.alpa
                                : AppColors.primary,
                            size: 38,
                            iconSize: 20,
                            borderRadius: 12,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Text(
                                      announcements.first.isImportant
                                          ? 'PENGUMUMAN PENTING'
                                          : 'PENGUMUMAN SEKOLAH',
                                      style: TextStyle(
                                        fontSize: 10,
                                        fontWeight: FontWeight.w800,
                                        color: announcements.first.isImportant
                                            ? AppColors.alpa
                                            : accent,
                                      ),
                                    ),
                                    const SizedBox(width: 6),
                                    Text(
                                      '• ${announcements.first.targetClassName}',
                                      style: TextStyle(
                                        fontSize: 10,
                                        color: secondaryText,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  announcements.first.title,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 13.5,
                                  ),
                                ),
                                const SizedBox(height: 1),
                                Text(
                                  announcements.first.content,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    color: secondaryText,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(width: 6),
                          Icon(
                            Icons.chevron_right_rounded,
                            color: announcements.first.isImportant
                                ? AppColors.alpa
                                : accent,
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),

        // 3. Ringkasan Kehadiran (Kartu 3 Zona: Ring Besar | Teks | Rincian Titik Warna)
        SliverToBoxAdapter(
          child: FadeSlideIn(
            offsetY: 16,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
              child: SurfaceCard(
                borderRadius: 24,
                padding: const EdgeInsets.fromLTRB(16, 15, 16, 18),
                onTap: () => SipsiTransitionLoader.run(
                  context,
                  label: 'Membuka Statistik...',
                  onComplete: () => context.push('/statistics'),
                ),
                child: Column(
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.equalizer_rounded,
                          size: 19,
                          color: accent,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Ringkasan Kehadiran',
                            style: theme.textTheme.titleSmall?.copyWith(
                              fontWeight: FontWeight.w800,
                              fontSize: 15,
                              letterSpacing: -0.2,
                            ),
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 11,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: isDark
                                ? AppColors.surfaceElevatedDark
                                : AppColors.primarySoft,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                'Bulan Ini',
                                style: TextStyle(
                                  color: isDark
                                      ? AppColors.textPrimaryDark
                                      : AppColors.textPrimaryLight,
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              const SizedBox(width: 2),
                              Icon(
                                Icons.keyboard_arrow_down_rounded,
                                size: 15,
                                color: accent,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Row(
                      children: [
                        // Lingkaran Persentase Kehadiran Beranimasi 1 Detik
                        TweenAnimationBuilder<double>(
                          tween: Tween(
                            begin: 0.0,
                            end: (data.summary.attendancePercentage / 100)
                                .clamp(0.0, 1.0),
                          ),
                          duration: const Duration(milliseconds: 1000),
                          curve: Curves.easeOutExpo,
                          builder: (context, progress, _) {
                            return SizedBox(
                              width: 82,
                              height: 82,
                              child: Stack(
                                fit: StackFit.expand,
                                children: [
                                  CircularProgressIndicator(
                                    value: progress,
                                    strokeWidth: 8.5,
                                    strokeCap: StrokeCap.round,
                                    backgroundColor: isDark
                                        ? AppColors.borderDark
                                        : AppColors.primarySoft,
                                    valueColor: AlwaysStoppedAnimation(accent),
                                  ),
                                  Center(
                                    child: Text(
                                      '${data.summary.attendancePercentage.toStringAsFixed(0)}%',
                                      style: TextStyle(
                                        color: isDark
                                            ? Colors.white
                                            : AppColors.textPrimaryLight,
                                        fontSize: 20,
                                        fontWeight: FontWeight.w900,
                                        letterSpacing: -0.5,
                                        fontFeatures: const [
                                          FontFeature.tabularFigures(),
                                        ],
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                        const SizedBox(width: 14),
                        // Deskripsi Tengah
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Tingkat Kehadiran Anda',
                                style: theme.textTheme.titleSmall?.copyWith(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13.5,
                                  height: 1.25,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                data.summary.totalRecords > 0
                                    ? 'Total ${data.summary.totalRecords} sesi tercatat pada sistem SIPSI.'
                                    : 'Belum ada riwayat presensi tercatat.',
                                style: theme.textTheme.bodySmall?.copyWith(
                                  color: secondaryText,
                                  fontSize: 11.8,
                                  height: 1.38,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          width: 1,
                          height: 68,
                          margin: const EdgeInsets.symmetric(horizontal: 10),
                          color: isDark
                              ? AppColors.borderDark
                              : AppColors.borderLight,
                        ),
                        // Rincian Status di Kanan (Hadir, Izin, Sakit, Alpa)
                        SizedBox(
                          width: 78,
                          child: Column(
                            children: [
                              _LegendCountRow(
                                color: AppColors.primary,
                                label: 'Hadir',
                                count: data.summary.hadir +
                                    data.summary.terlambat,
                              ),
                              const SizedBox(height: 5),
                              _LegendCountRow(
                                color: AppColors.terlambat,
                                label: 'Izin',
                                count: data.summary.izin,
                              ),
                              const SizedBox(height: 5),
                              _LegendCountRow(
                                color: AppColors.alpa,
                                label: 'Sakit',
                                count: data.summary.sakit,
                              ),
                              const SizedBox(height: 5),
                              _LegendCountRow(
                                color: AppColors.izin,
                                label: 'Alpa',
                                count: data.summary.alpa,
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),

        // 4. Jadwal Hari Ini (Dibungkus 1 Kartu Putih Rapi seperti Referensi)
        SliverToBoxAdapter(
          child: FadeSlideIn(
            offsetY: 18,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
              child: SurfaceCard(
                borderRadius: 24,
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.event_note_rounded,
                          size: 19,
                          color: accent,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Jadwal Hari Ini (${data.todayDayName})',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.titleSmall?.copyWith(
                              fontWeight: FontWeight.w800,
                              fontSize: 15,
                              letterSpacing: -0.2,
                            ),
                          ),
                        ),
                        BouncyTap(
                          borderRadius: 999,
                          onTap: () => SipsiTransitionLoader.run(
                            context,
                            label: 'Membuka Jadwal...',
                            onComplete: () => context.go('/schedule'),
                          ),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 5,
                            ),
                            decoration: BoxDecoration(
                              color: isDark
                                  ? AppColors.surfaceElevatedDark
                                  : AppColors.primarySoft,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  'Semua Jadwal',
                                  style: TextStyle(
                                    color: accent,
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(width: 2),
                                Icon(
                                  Icons.chevron_right_rounded,
                                  size: 15,
                                  color: accent,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    if (data.todaySchedules.isEmpty)
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: isDark
                              ? AppColors.surfaceElevatedDark
                              : AppColors.surfaceMutedLight,
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Row(
                          children: [
                            TintedIconBox(
                              icon: Icons.event_available_rounded,
                              color: accent,
                              size: 38,
                              iconSize: 19,
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                'Tidak ada jadwal pelajaran untuk hari ${data.todayDayName}.',
                                style: theme.textTheme.bodySmall?.copyWith(
                                  color: secondaryText,
                                  height: 1.38,
                                ),
                              ),
                            ),
                          ],
                        ),
                      )
                    else
                      ...data.todaySchedules.asMap().entries.map((entry) {
                        final sc = entry.value;
                        final isLast =
                            entry.key == data.todaySchedules.length - 1;
                        final isLive = sc.status.toLowerCase() == 'berlangsung';
                        final statusMeta =
                            AttendanceStatusMeta.fromCode(sc.status);

                        return Padding(
                          padding: EdgeInsets.only(bottom: isLast ? 0 : 10),
                          child: BouncyTap(
                            borderRadius: 16,
                            onTap: () => isLive
                                ? context.go('/attendance')
                                : context.go('/schedule'),
                            child: Container(
                              padding: const EdgeInsets.fromLTRB(0, 12, 12, 12),
                              decoration: BoxDecoration(
                                color: isDark
                                    ? AppColors.surfaceElevatedDark
                                    : const Color(0xFFF3F7FF),
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: isDark
                                      ? AppColors.borderDark
                                      : const Color(0xFFE3ECFF),
                                ),
                              ),
                              child: IntrinsicHeight(
                                child: Row(
                                  children: [
                                    Container(
                                      width: 4,
                                      decoration: BoxDecoration(
                                        color: isLive
                                            ? AppColors.primary
                                            : statusMeta.color,
                                        borderRadius: const BorderRadius.only(
                                          topRight: Radius.circular(6),
                                          bottomRight: Radius.circular(6),
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Container(
                                      width: 38,
                                      height: 38,
                                      decoration: BoxDecoration(
                                        color: isDark
                                            ? AppColors.primary
                                                .withValues(alpha: 0.25)
                                            : const Color(0xFFDCE8FF),
                                        borderRadius: BorderRadius.circular(11),
                                      ),
                                      child: Icon(
                                        Icons.calculate_rounded,
                                        size: 20,
                                        color: accent,
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        mainAxisAlignment:
                                            MainAxisAlignment.center,
                                        children: [
                                          Text(
                                            sc.subjectName,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: theme.textTheme.titleSmall
                                                ?.copyWith(
                                              fontWeight: FontWeight.w800,
                                              fontSize: 13.8,
                                            ),
                                          ),
                                          const SizedBox(height: 3),
                                          Row(
                                            children: [
                                              Icon(
                                                Icons.access_time_rounded,
                                                size: 13,
                                                color: secondaryText,
                                              ),
                                              const SizedBox(width: 4),
                                              Flexible(
                                                child: Text(
                                                  '${sc.startTime} – ${sc.endTime}',
                                                  maxLines: 1,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  style: theme
                                                      .textTheme.bodySmall
                                                      ?.copyWith(
                                                    color: secondaryText,
                                                    fontSize: 11.8,
                                                    fontFeatures: const [
                                                      FontFeature
                                                          .tabularFigures(),
                                                    ],
                                                  ),
                                                ),
                                              ),
                                            ],
                                          ),
                                        ],
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    StatusBadge(
                                      status: sc.status,
                                      customLabel:
                                          isLive ? 'Sedang Berlangsung' : null,
                                      compact: true,
                                    ),
                                    const SizedBox(width: 4),
                                    Icon(
                                      Icons.chevron_right_rounded,
                                      size: 16,
                                      color: secondaryText,
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        );
                      }),
                  ],
                ),
              ),
            ),
          ),
        ),

        // 5. Aktivitas Presensi Terbaru — Timeline Vertikal dalam 1 Kartu Putih
        SliverToBoxAdapter(
          child: FadeSlideIn(
            offsetY: 20,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 30),
              child: SurfaceCard(
                borderRadius: 24,
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.history_rounded,
                          size: 19,
                          color: accent,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Aktivitas Presensi Terbaru',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.titleSmall?.copyWith(
                              fontWeight: FontWeight.w800,
                              fontSize: 15,
                              letterSpacing: -0.2,
                            ),
                          ),
                        ),
                        BouncyTap(
                          borderRadius: 999,
                          onTap: () => SipsiTransitionLoader.run(
                            context,
                            label: 'Membuka Riwayat...',
                            onComplete: () => context.go('/history'),
                          ),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 5,
                            ),
                            decoration: BoxDecoration(
                              color: isDark
                                  ? AppColors.surfaceElevatedDark
                                  : AppColors.primarySoft,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  'Lihat Riwayat',
                                  style: TextStyle(
                                    color: accent,
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(width: 2),
                                Icon(
                                  Icons.chevron_right_rounded,
                                  size: 15,
                                  color: accent,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    if (data.recentActivities.isEmpty)
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: isDark
                              ? AppColors.surfaceElevatedDark
                              : AppColors.surfaceMutedLight,
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Row(
                          children: [
                            TintedIconBox(
                              icon: Icons.history_toggle_off_rounded,
                              color: secondaryText,
                              size: 38,
                              iconSize: 19,
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                'Belum ada catatan presensi terbaru. Riwayat akan muncul setelah Anda atau guru mencatat kehadiran.',
                                style: theme.textTheme.bodySmall?.copyWith(
                                  color: secondaryText,
                                  height: 1.4,
                                ),
                              ),
                            ),
                          ],
                        ),
                      )
                    else
                      ...data.recentActivities.asMap().entries.map((entry) {
                        final idx = entry.key;
                        final act = entry.value;
                        final isLast = idx == data.recentActivities.length - 1;
                        final meta = AttendanceStatusMeta.fromCode(act.status);

                        return BouncyTap(
                          borderRadius: 14,
                          burstColor: meta.color,
                          onTap: () => context.go('/history'),
                          child: IntrinsicHeight(
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.stretch,
                              children: [
                                // Kolom Node Timeline Vertikal
                                SizedBox(
                                  width: 26,
                                  child: Column(
                                    children: [
                                      const SizedBox(height: 4),
                                      Container(
                                        width: 22,
                                        height: 22,
                                        decoration: BoxDecoration(
                                          color: meta.color,
                                          shape: BoxShape.circle,
                                          boxShadow: [
                                            BoxShadow(
                                              color: meta.color
                                                  .withValues(alpha: 0.28),
                                              blurRadius: 6,
                                              offset: const Offset(0, 2),
                                            ),
                                          ],
                                        ),
                                        child: Icon(
                                          meta.icon,
                                          color: Colors.white,
                                          size: 13.5,
                                        ),
                                      ),
                                      if (!isLast)
                                        Expanded(
                                          child: Container(
                                            width: 1.8,
                                            margin: const EdgeInsets.symmetric(
                                              vertical: 3,
                                            ),
                                            color: isDark
                                                ? AppColors.borderDark
                                                : const Color(0xFFD8E2F0),
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 12),
                                // Detail Mata Pelajaran & Waktu
                                Expanded(
                                  child: Padding(
                                    padding: EdgeInsets.only(
                                      top: 2,
                                      bottom: isLast ? 4 : 16,
                                    ),
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment:
                                                CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                act.subjectName,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: theme
                                                    .textTheme.titleSmall
                                                    ?.copyWith(
                                                  fontWeight: FontWeight.w800,
                                                  fontSize: 13.8,
                                                ),
                                              ),
                                              const SizedBox(height: 3),
                                              Text(
                                                '${DateFormatter.formatIsoDateShort(act.date)} • ${act.checkInAt != null ? '${DateFormatter.formatTimestampTime(act.checkInAt)} WIB' : act.sessionTime}',
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: theme.textTheme.bodySmall
                                                    ?.copyWith(
                                                  color: secondaryText,
                                                  fontSize: 11.8,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        StatusBadge(
                                          status: act.status,
                                          compact: true,
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      }),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// Hero Biru Lengkung dengan Siluet Gedung Sekolah + Kartu Status Melayang Separuh Keluar.
class _HeroWithFloatingCard extends StatelessWidget {
  const _HeroWithFloatingCard({
    required this.data,
    required this.hasPendingActive,
  });

  final StudentDashboardData data;
  final bool hasPendingActive;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    // Tentukan judul status, nama mapel, dan jam untuk kartu melayang
    final primarySession =
        data.activeSessions.isNotEmpty ? data.activeSessions.first : null;
    final latestActivity =
        data.recentActivities.isNotEmpty ? data.recentActivities.first : null;
    final firstTodaySchedule =
        data.todaySchedules.isNotEmpty ? data.todaySchedules.first : null;

    final String bigStatusTitle;
    final String subjectSubtitle;
    final String timeSubtitle;
    final bool isCheckedInToday =
        data.todayStatus.checkedInTodayCount > 0 ||
            data.todayStatus.status == 'hadir' ||
            data.todayStatus.status == 'terlambat';

    if (hasPendingActive && primarySession != null) {
      bigStatusTitle = 'Sesi Aktif';
      subjectSubtitle = primarySession.subjectName;
      timeSubtitle = '${primarySession.startTime} – ${primarySession.endTime}';
    } else if (isCheckedInToday) {
      bigStatusTitle =
          data.todayStatus.status == 'terlambat' ? 'Terlambat' : 'Hadir';
      subjectSubtitle = primarySession?.subjectName ??
          latestActivity?.subjectName ??
          firstTodaySchedule?.subjectName ??
          data.todayStatus.label;
      timeSubtitle = primarySession != null
          ? '${primarySession.startTime} – ${primarySession.endTime}'
          : (latestActivity?.sessionTime ??
              (firstTodaySchedule != null
                  ? '${firstTodaySchedule.startTime} – ${firstTodaySchedule.endTime}'
                  : 'Tercatat hari ini'));
    } else {
      bigStatusTitle = 'Belum Presensi';
      subjectSubtitle =
          firstTodaySchedule?.subjectName ?? data.todayStatus.label;
      timeSubtitle = firstTodaySchedule != null
          ? '${firstTodaySchedule.startTime} – ${firstTodaySchedule.endTime}'
          : 'Menunggu sesi guru';
    }

    return Stack(
      clipBehavior: Clip.none,
      children: [
        // Latar Biru Lengkung di Belakang Kartu Melayang
        Positioned(
          top: 0,
          left: 0,
          right: 0,
          bottom: 52,
          child: ClipPath(
            clipper: _BottomCurveClipper(),
            child: Container(
              decoration: BoxDecoration(
                gradient: isDark
                    ? const LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [
                          Color(0xFF0A1B54),
                          Color(0xFF1537A8),
                          Color(0xFF1E54F0),
                        ],
                      )
                    : const LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [
                          Color(0xFF0E32B5),
                          Color(0xFF1E54F0),
                          Color(0xFF2F6BFF),
                        ],
                      ),
              ),
              child: Stack(
                children: [
                  Positioned(
                    top: -40,
                    left: -40,
                    child: Container(
                      width: 170,
                      height: 170,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: RadialGradient(
                          colors: [
                            AppColors.accentCyan.withValues(alpha: 0.22),
                            Colors.transparent,
                          ],
                        ),
                      ),
                    ),
                  ),
                  // Siluet halus gedung sekolah di kanan seperti referensi
                  Positioned(
                    right: 12,
                    bottom: 24,
                    child: IgnorePointer(
                      child: Icon(
                        Icons.account_balance_rounded,
                        size: 112,
                        color: Colors.white.withValues(alpha: 0.08),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),

        // Konten Header + Kartu Status Melayang
        SafeArea(
          bottom: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 12, 18, 6),
            child: Column(
              children: [
                // Baris Identitas Siswa
                Row(
                  children: [
                    BouncyTap(
                      borderRadius: 999,
                      burstColor: Colors.white,
                      onTap: () => SipsiTransitionLoader.run(
                        context,
                        label: 'Membuka Profil...',
                        onComplete: () => context.go('/profile'),
                      ),
                      child: _StudentAvatar(
                        avatarUrl: data.student.avatarUrl,
                        initials: data.student.initials,
                      ),
                    ),
                    const SizedBox(width: 13),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${DateFormatter.greeting()},',
                            style: TextStyle(
                              color: Colors.white.withValues(alpha: 0.86),
                              fontSize: 12.5,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          const SizedBox(height: 1),
                          Row(
                            children: [
                              Flexible(
                                child: Text(
                                  data.student.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontSize: 19,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: -0.3,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 5),
                              const Icon(
                                Icons.verified_rounded,
                                color: Color(0xFF93C5FD),
                                size: 17,
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 6,
                            runSpacing: 4,
                            children: [
                              _HeaderChip(
                                icon: Icons.school_rounded,
                                label: 'Kelas ${data.student.className}',
                              ),
                              _HeaderChip(
                                icon: Icons.badge_outlined,
                                label: 'NIS ${data.student.nis}',
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    HeroIconButton(
                      icon: Icons.notifications_none_rounded,
                      tooltip: 'Notifikasi',
                      badgeCount: data.unreadNotifications,
                      onPressed: () => SipsiTransitionLoader.run(
                        context,
                        label: 'Membuka Notifikasi...',
                        onComplete: () => context.push('/notifications'),
                      ),
                    ),
                  ],
                ),

                const SizedBox(height: 18),

                // Kartu Status Presensi Hari Ini (Melayang Glass-Blue seperti Referensi)
                BouncyTap(
                  borderRadius: 24,
                  burstColor: Colors.white,
                  onTap: () => SipsiTransitionLoader.run(
                    context,
                    label: 'Membuka Presensi...',
                    onComplete: () => context.go('/attendance'),
                  ),
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(14, 15, 14, 15),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                        colors: [
                          Color(0xFF3E7BFA),
                          Color(0xFF2155E8),
                          Color(0xFF1744C6),
                        ],
                      ),
                      borderRadius: BorderRadius.circular(24),
                      border: Border.all(
                        color: Colors.white.withValues(alpha: 0.45),
                        width: 1.3,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.primary.withValues(alpha: 0.34),
                          blurRadius: 24,
                          spreadRadius: -3,
                          offset: const Offset(0, 12),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        // Ikon Kalender Ceklis Frosted di Kiri
                        Container(
                          width: 54,
                          height: 54,
                          decoration: BoxDecoration(
                            color: const Color(0xFFDCEBFF)
                                .withValues(alpha: 0.92),
                            borderRadius: BorderRadius.circular(18),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.10),
                                blurRadius: 10,
                                offset: const Offset(0, 4),
                              ),
                            ],
                          ),
                          child: Icon(
                            hasPendingActive
                                ? Icons.sensors_rounded
                                : Icons.event_available_rounded,
                            color: hasPendingActive
                                ? AppColors.primary
                                : AppColors.hadir,
                            size: 28,
                          ),
                        ),
                        const SizedBox(width: 13),
                        // Informasi Hari Ini & Status Utama
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Hari Ini • ${DateFormatter.formatIsoDateShort(data.todayDate)}',
                                style: TextStyle(
                                  color: Colors.white.withValues(alpha: 0.88),
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                bigStatusTitle,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 22,
                                  fontWeight: FontWeight.w900,
                                  letterSpacing: -0.4,
                                  height: 1.15,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                subjectSubtitle,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  color: Colors.white.withValues(alpha: 0.92),
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: 3),
                              Row(
                                children: [
                                  Icon(
                                    Icons.access_time_filled_rounded,
                                    size: 12.5,
                                    color: Colors.white.withValues(alpha: 0.85),
                                  ),
                                  const SizedBox(width: 4),
                                  Flexible(
                                    child: Text(
                                      timeSubtitle,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        color: Colors.white
                                            .withValues(alpha: 0.88),
                                        fontSize: 11.5,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 10),
                        // Kartu Pill Putih di Kanan (Presensi Tercatat / Mulai Presensi)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 11,
                            vertical: 10,
                          ),
                          decoration: BoxDecoration(
                            color: Colors.white.withValues(alpha: 0.96),
                            borderRadius: BorderRadius.circular(18),
                            boxShadow: [
                              BoxShadow(
                                color: Colors.black.withValues(alpha: 0.10),
                                blurRadius: 10,
                                offset: const Offset(0, 4),
                              ),
                            ],
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              if (hasPendingActive) ...[
                                const PulsingLiveDot(
                                  color: AppColors.hadir,
                                  size: 10,
                                ),
                                const SizedBox(width: 7),
                                const Text(
                                  'Mulai\nPresensi',
                                  style: TextStyle(
                                    color: AppColors.primary,
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w900,
                                    height: 1.18,
                                  ),
                                ),
                              ] else if (isCheckedInToday) ...[
                                Container(
                                  width: 24,
                                  height: 24,
                                  decoration: const BoxDecoration(
                                    color: AppColors.hadir,
                                    shape: BoxShape.circle,
                                  ),
                                  child: const Icon(
                                    Icons.check_rounded,
                                    color: Colors.white,
                                    size: 15,
                                  ),
                                ),
                                const SizedBox(width: 7),
                                const Text(
                                  'Presensi\nTercatat',
                                  style: TextStyle(
                                    color: Color(0xFF15803D),
                                    fontSize: 11.2,
                                    fontWeight: FontWeight.w800,
                                    height: 1.18,
                                  ),
                                ),
                              ] else ...[
                                const Icon(
                                  Icons.schedule_rounded,
                                  color: AppColors.primary,
                                  size: 20,
                                ),
                                const SizedBox(width: 6),
                                const Text(
                                  'Buka\nPresensi',
                                  style: TextStyle(
                                    color: AppColors.primary,
                                    fontSize: 11.2,
                                    fontWeight: FontWeight.w800,
                                    height: 1.18,
                                  ),
                                ),
                              ],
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
        ),
      ],
    );
  }
}

class _BottomCurveClipper extends CustomClipper<Path> {
  @override
  Path getClip(Size size) {
    final path = Path()
      ..lineTo(0, size.height - 28)
      ..quadraticBezierTo(
        size.width / 2,
        size.height + 16,
        size.width,
        size.height - 28,
      )
      ..lineTo(size.width, 0)
      ..close();
    return path;
  }

  @override
  bool shouldReclip(covariant CustomClipper<Path> oldClipper) => false;
}

class _QuickActionGridCard extends StatelessWidget {
  const _QuickActionGridCard({
    required this.icon,
    required this.label,
    required this.subtitle,
    required this.gradient,
    required this.burstColor,
    required this.onTap,
    this.showLiveDot = false,
  });

  final IconData icon;
  final String label;
  final String subtitle;
  final Gradient gradient;
  final Color burstColor;
  final VoidCallback onTap;
  final bool showLiveDot;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;

    return BouncyTap(
      borderRadius: 20,
      burstColor: burstColor,
      onTap: onTap,
      child: Container(
        constraints: const BoxConstraints(minHeight: 112),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 11),
        decoration: BoxDecoration(
          color: isDark ? AppColors.surfaceDark : AppColors.surfaceLight,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(
            color: isDark ? AppColors.borderDark : AppColors.borderLight,
          ),
          boxShadow: AppColors.cardShadow(isDark),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    gradient: gradient,
                    borderRadius: BorderRadius.circular(15),
                    boxShadow: [
                      BoxShadow(
                        color: burstColor.withValues(alpha: 0.28),
                        blurRadius: 12,
                        offset: const Offset(0, 5),
                      ),
                    ],
                  ),
                  child: Icon(icon, color: Colors.white, size: 22),
                ),
                if (showLiveDot)
                  const Positioned(
                    top: -2,
                    right: -2,
                    child: PulsingLiveDot(color: AppColors.hadir, size: 10),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                label,
                maxLines: 1,
                textAlign: TextAlign.center,
                style: theme.textTheme.labelLarge?.copyWith(
                  fontWeight: FontWeight.w800,
                  fontSize: 12.5,
                ),
              ),
            ),
            const SizedBox(height: 2),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text(
                subtitle,
                maxLines: 1,
                textAlign: TextAlign.center,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: secondaryText,
                  fontSize: 10,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _LegendCountRow extends StatelessWidget {
  const _LegendCountRow({
    required this.color,
    required this.label,
    required this.count,
  });

  final Color color;
  final String label;
  final int count;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Row(
      children: [
        Container(
          width: 7,
          height: 7,
          decoration: BoxDecoration(
            color: color,
            shape: BoxShape.circle,
          ),
        ),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: isDark
                  ? AppColors.textSecondaryDark
                  : AppColors.textSecondaryLight,
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
        Text(
          '$count',
          style: TextStyle(
            color: isDark
                ? AppColors.textPrimaryDark
                : AppColors.textPrimaryLight,
            fontSize: 12,
            fontWeight: FontWeight.w900,
            fontFeatures: const [FontFeature.tabularFigures()],
          ),
        ),
      ],
    );
  }
}

class _StudentAvatar extends StatelessWidget {
  const _StudentAvatar({required this.avatarUrl, required this.initials});

  final String avatarUrl;
  final String initials;

  ImageProvider? _resolveImage() {
    final trimmed = avatarUrl.trim();
    if (trimmed.isEmpty) return null;
    final bytes = GalleryPicker.decodeDataUrlBytes(trimmed);
    if (bytes != null && bytes.isNotEmpty) {
      return MemoryImage(bytes);
    }
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return NetworkImage(trimmed);
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final img = _resolveImage();
    return Container(
      padding: const EdgeInsets.all(2.5),
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(
          color: Colors.white.withValues(alpha: 0.65),
          width: 2,
        ),
      ),
      child: CircleAvatar(
        radius: 26,
        backgroundColor: Colors.white.withValues(alpha: 0.22),
        backgroundImage: img,
        child: img == null
            ? Text(
                initials,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 17.5,
                  fontWeight: FontWeight.w900,
                ),
              )
            : null,
      ),
    );
  }
}

class _HeaderChip extends StatelessWidget {
  const _HeaderChip({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3.5),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: Colors.white.withValues(alpha: 0.22)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12, color: Colors.white),
          const SizedBox(width: 4),
          Text(
            label,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 11,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

class _DashboardSkeleton extends StatelessWidget {
  const _DashboardSkeleton();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        SafeArea(child: SizedBox(height: 8)),
        SkeletonBox(height: 210, borderRadius: 28),
        SizedBox(height: 18),
        SkeletonBox(height: 105, borderRadius: 20),
        SizedBox(height: 16),
        SkeletonBox(height: 155, borderRadius: 24),
        SizedBox(height: 16),
        SkeletonBox(height: 120, borderRadius: 24),
      ],
    );
  }
}
