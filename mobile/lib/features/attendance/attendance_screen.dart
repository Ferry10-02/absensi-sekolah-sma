import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/config/app_config.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/date_formatter.dart';
import '../../core/utils/external_launcher.dart';
import '../../models/attendance_models.dart';
import '../../providers/attendance_provider.dart';
import '../../providers/core_providers.dart';
import '../../providers/profile_provider.dart';
import '../../services/face_recognition_service.dart';
import '../../services/location_service.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/premium_ui.dart';
import '../../widgets/state_views.dart';
import '../../widgets/status_badge.dart';
import 'face_camera_screen.dart';

class AttendanceScreen extends ConsumerWidget {
  const AttendanceScreen({super.key});

  Future<bool> _runFaceEnrollment(BuildContext context, WidgetRef ref) async {
    final capture = await Navigator.of(
      context,
      rootNavigator: true,
    ).push<FaceCaptureResult>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => const FaceCameraScreen(mode: FaceCameraMode.enroll),
      ),
    );
    if (capture == null || !context.mounted) return false;

    try {
      await ref.read(profileProvider.notifier).enrollFace(capture);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Wajah berhasil didaftarkan! Sekarang Anda siap presensi Wajah + GPS.',
            ),
          ),
        );
      }
      return true;
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString())),
        );
      }
      return false;
    }
  }

  Future<void> _confirmAndCheckIn(
    BuildContext context,
    WidgetRef ref,
    ActiveAttendanceSession session,
    bool isFaceEnrolled,
  ) async {
    if (!isFaceEnrolled) {
      final wantEnroll = await showModalBottomSheet<bool>(
        context: context,
        isScrollControlled: true,
        builder: (sheetCtx) => _EnrollPromptSheet(
          onCancel: () => Navigator.of(sheetCtx).pop(false),
          onProceed: () => Navigator.of(sheetCtx).pop(true),
        ),
      );
      if (wantEnroll != true || !context.mounted) return;
      final enrolled = await _runFaceEnrollment(context, ref);
      if (!enrolled || !context.mounted) return;
    }

    // Bottom Sheet Konfirmasi Transparansi Kamera Wajah & Lokasi GPS
    final agreed = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (sheetCtx) => _CheckInConfirmSheet(
        session: session,
        onCancel: () => Navigator.of(sheetCtx).pop(false),
        onProceed: () => Navigator.of(sheetCtx).pop(true),
      ),
    );

    if (agreed != true || !context.mounted) return;

    // Langkah 1: Verifikasi Wajah + Liveness via Kamera Depan
    final faceCapture = await Navigator.of(
      context,
      rootNavigator: true,
    ).push<FaceCaptureResult>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => FaceCameraScreen(
          mode: FaceCameraMode.verify,
          subjectLabel: '${session.subjectName} • ${session.className}',
        ),
      ),
    );

    if (faceCapture == null || !context.mounted) return;

    // Langkah 2: Ambil GPS & kirim Wajah + GPS bersama ke server untuk validasi
    await ref.read(attendanceProvider.notifier).submitCheckIn(
          session,
          faceCapture: faceCapture,
        );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(attendanceProvider);
    final profileAsync = ref.watch(profileProvider);
    final isOnline = ref.watch(isOnlineProvider).asData?.value ?? true;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    final isFaceEnrolled =
        profileAsync.asData?.value.faceEnrollmentStatus == 'terdaftar';

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: RefreshIndicator(
          color: AppColors.primary,
          onRefresh: () async {
            await ref.read(attendanceProvider.notifier).loadActiveSessions();
            await ref.read(profileProvider.notifier).refresh();
          },
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              // Hero Header Presensi Biometrik + GPS
              SliverToBoxAdapter(
                child: GradientHeroHeader(
                  bottomRadius: 28,
                  padding: const EdgeInsets.fromLTRB(20, 14, 20, 22),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Presensi Wajah & GPS',
                                  style: TextStyle(
                                    color: Colors.white,
                                    fontSize: 21,
                                    fontWeight: FontWeight.w800,
                                    letterSpacing: -0.3,
                                  ),
                                ),
                                SizedBox(height: 3),
                                Text(
                                  'Verifikasi biometrik & radius real-time di server',
                                  style: TextStyle(
                                    color: Color(0xD9FFFFFF),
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
                            onPressed: state.isBusy
                                ? null
                                : () => context.push('/leave-requests'),
                          ),
                          const SizedBox(width: 8),
                          HeroIconButton(
                            tooltip: 'Segarkan sesi aktif',
                            icon: Icons.refresh_rounded,
                            onPressed: state.isBusy
                                ? null
                                : () {
                                    ref
                                        .read(attendanceProvider.notifier)
                                        .loadActiveSessions();
                                    ref
                                        .read(profileProvider.notifier)
                                        .refresh();
                                  },
                          ),
                        ],
                      ),
                      const SizedBox(height: 16),

                      // Status Biometrik Wajah terintegrasi di dalam Hero
                      Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.14),
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(
                            color: Colors.white.withValues(alpha: 0.24),
                          ),
                        ),
                        child: Row(
                          children: [
                            Container(
                              width: 44,
                              height: 44,
                              decoration: BoxDecoration(
                                color: isFaceEnrolled
                                    ? AppColors.hadir.withValues(alpha: 0.28)
                                    : AppColors.terlambat
                                        .withValues(alpha: 0.30),
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(
                                  color: Colors.white.withValues(alpha: 0.30),
                                ),
                              ),
                              child: Icon(
                                isFaceEnrolled
                                    ? Icons.face_retouching_natural_rounded
                                    : Icons.face_unlock_outlined,
                                color: Colors.white,
                                size: 23,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          isFaceEnrolled
                                              ? 'Biometrik Wajah Aktif'
                                              : 'Wajah Belum Terdaftar',
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontWeight: FontWeight.w800,
                                            fontSize: 13.5,
                                          ),
                                        ),
                                      ),
                                      if (isFaceEnrolled) ...[
                                        const SizedBox(width: 6),
                                        const Icon(
                                          Icons.verified_rounded,
                                          color: Color(0xFF86EFAC),
                                          size: 16,
                                        ),
                                      ],
                                    ],
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    isFaceEnrolled
                                        ? 'Siap check-in dengan senyum liveness & GPS sesi guru.'
                                        : 'Daftarkan wajah 1 kali (±5 detik) untuk mulai presensi.',
                                    style: TextStyle(
                                      color:
                                          Colors.white.withValues(alpha: 0.85),
                                      fontSize: 11.8,
                                      height: 1.35,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(width: 8),
                            FilledButton(
                              onPressed: (!isOnline || state.isBusy)
                                  ? null
                                  : () => _runFaceEnrollment(context, ref),
                              style: FilledButton.styleFrom(
                                backgroundColor: Colors.white,
                                foregroundColor: isFaceEnrolled
                                    ? AppColors.primary
                                    : AppColors.terlambat,
                                minimumSize: const Size(0, 36),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(11),
                                ),
                              ),
                              child: Text(
                                isFaceEnrolled ? 'Perbarui' : 'Daftar',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 12.5,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              // Konten Utama
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
                sliver: SliverList(
                  delegate: SliverChildListDelegate([
                    // Status Proses / Hasil Check-in
                    if (state.phase == CheckInPhase.fetchingLocation ||
                        state.phase == CheckInPhase.submitting) ...[
                      _ProcessStatusCard(
                        title: state.phase == CheckInPhase.fetchingLocation
                            ? 'Wajah Terverifikasi • Mengambil GPS...'
                            : 'Memverifikasi Wajah & Lokasi di Server...',
                        subtitle: state.phase == CheckInPhase.fetchingLocation
                            ? 'Mengambil koordinat perangkat saat ini untuk dicocokkan dengan lokasi sesi dari Web Guru.'
                            : 'Server SIPSI sedang memvalidasi kecocokan wajah, sesi, kelas, dan radius lokasi.',
                      ),
                      const SizedBox(height: 14),
                    ],

                    if (state.phase == CheckInPhase.success &&
                        state.lastResult != null) ...[
                      _CheckInSuccessCard(
                        result: state.lastResult!,
                        onDismiss: () => ref
                            .read(attendanceProvider.notifier)
                            .resetFeedback(),
                      ),
                      const SizedBox(height: 14),
                    ],

                    if (state.phase == CheckInPhase.error &&
                        state.checkInError != null) ...[
                      _CheckInErrorCard(
                        message: state.checkInError!,
                        locationErrorType: state.locationErrorType,
                        onOpenLocationSettings: () => ref
                            .read(locationServiceProvider)
                            .openLocationSettings(),
                        onOpenAppSettings: () => ref
                            .read(locationServiceProvider)
                            .openAppSettings(),
                        onDismiss: () => ref
                            .read(attendanceProvider.notifier)
                            .resetFeedback(),
                      ),
                      const SizedBox(height: 14),
                    ],

                    // Kartu Lokasi Resmi Sekolah — SMAN 1 Bojonegara (Google Maps)
                    _SchoolLocationCard(
                      activeSession:
                          state.sessions.isNotEmpty ? state.sessions.first : null,
                    ),
                    const SizedBox(height: 18),

                    // Header Daftar Sesi Aktif
                    SectionHeader(
                      title: 'Sesi Absensi Aktif Kelas Anda',
                      subtitle: state.sessions.isNotEmpty
                          ? '${state.sessions.length} sesi sedang dibuka oleh guru'
                          : 'Tarik ke bawah untuk memeriksa sesi terbaru',
                    ),
                    const SizedBox(height: 12),

                    if (state.isLoadingSessions)
                      const Column(
                        children: [
                          SkeletonBox(height: 210, borderRadius: 20),
                          SizedBox(height: 12),
                          SkeletonBox(height: 160, borderRadius: 20),
                        ],
                      )
                    else if (state.sessionsError != null)
                      ErrorStateCard(
                        isOffline: !isOnline,
                        message: state.sessionsError!,
                        onRetry: () => ref
                            .read(attendanceProvider.notifier)
                            .loadActiveSessions(),
                      )
                    else if (state.sessions.isEmpty)
                      EmptyStateCard(
                        icon: Icons.sensors_off_rounded,
                        title: 'Belum Ada Sesi Aktif',
                        message:
                            'Guru mata pelajaran Anda belum membuka sesi absensi saat ini. Tarik ke bawah untuk memeriksa kembali.',
                        actionLabel: 'Periksa Lagi',
                        onAction: () => ref
                            .read(attendanceProvider.notifier)
                            .loadActiveSessions(),
                      )
                    else
                      ...state.sessions.map(
                        (session) => Padding(
                          padding: const EdgeInsets.only(bottom: 14),
                          child: _ActiveSessionCard(
                            session: session,
                            isOnline: isOnline,
                            isDark: isDark,
                            isSubmittingThis: state.isBusy &&
                                state.submittingSessionId == session.id,
                            isAnyBusy: state.isBusy,
                            onStartCheckIn: () => _confirmAndCheckIn(
                              context,
                              ref,
                              session,
                              isFaceEnrolled,
                            ),
                          ),
                        ),
                      ),
                  ]),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ActiveSessionCard extends StatelessWidget {
  const _ActiveSessionCard({
    required this.session,
    required this.isOnline,
    required this.isDark,
    required this.isSubmittingThis,
    required this.isAnyBusy,
    required this.onStartCheckIn,
  });

  final ActiveAttendanceSession session;
  final bool isOnline;
  final bool isDark;
  final bool isSubmittingThis;
  final bool isAnyBusy;
  final VoidCallback onStartCheckIn;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;

    return SurfaceCard(
      padding: const EdgeInsets.all(18),
      borderRadius: 22,
      borderColor: session.alreadyCheckedIn
          ? AppColors.hadir.withValues(alpha: 0.35)
          : AppColors.primary.withValues(alpha: 0.25),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (!session.alreadyCheckedIn) ...[
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.hadir
                        .withValues(alpha: isDark ? 0.22 : 0.12),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      PulsingLiveDot(size: 8),
                      SizedBox(width: 6),
                      Text(
                        'LIVE • Sesi Berlangsung',
                        style: TextStyle(
                          color: AppColors.hadir,
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ],
                  ),
                ),
              ] else
                StatusBadge(
                  status: session.myAttendanceStatus,
                  customLabel: 'Sudah Presensi',
                ),
              const Spacer(),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 9,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: isDark
                      ? AppColors.surfaceElevatedDark
                      : AppColors.primarySoft,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  session.subjectCode,
                  style: TextStyle(
                    color: isDark ? AppColors.primaryLight : AppColors.primary,
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          Text(
            session.subjectName,
            style: theme.textTheme.titleLarge?.copyWith(
              fontWeight: FontWeight.w900,
              fontSize: 19,
              letterSpacing: -0.3,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            session.teacherName,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: secondaryText,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 14),

          // Grid Meta Info Sesi (Jam, Ruangan, Radius GPS Web Guru)
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: isDark
                  ? AppColors.surfaceElevatedDark
                  : AppColors.surfaceMutedLight,
              borderRadius: BorderRadius.circular(15),
              border: Border.all(
                color: isDark ? AppColors.borderDark : AppColors.borderLight,
              ),
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: _MetaItem(
                        icon: Icons.access_time_rounded,
                        label: 'Jam Pelajaran',
                        value: '${session.startTime} – ${session.endTime}',
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _MetaItem(
                        icon: Icons.meeting_room_outlined,
                        label: 'Kelas / Ruang',
                        value: session.room.isNotEmpty
                            ? session.room
                            : session.className,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Divider(
                  height: 1,
                  color: isDark ? AppColors.borderDark : AppColors.borderLight,
                ),
                const SizedBox(height: 10),
                _MetaItem(
                  icon: Icons.radar_rounded,
                  label: 'Radius Lokasi Sesi (${session.schoolName})',
                  value:
                      'Maksimal ${session.radiusMeters} meter (${session.schoolLatitude.toStringAsFixed(5)}, ${session.schoolLongitude.toStringAsFixed(5)})',
                ),
                const SizedBox(height: 8),
                InkWell(
                  onTap: () => ExternalLauncher.openUrl(
                    context,
                    'https://www.google.com/maps/search/?api=1&query=${session.schoolLatitude},${session.schoolLongitude}',
                  ),
                  borderRadius: BorderRadius.circular(10),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      children: [
                        Icon(
                          Icons.map_outlined,
                          size: 15,
                          color: isDark
                              ? AppColors.primaryLight
                              : AppColors.primary,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          'Buka Titik Lokasi Sesi di Google Maps',
                          style: TextStyle(
                            color: isDark
                                ? AppColors.primaryLight
                                : AppColors.primary,
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(width: 4),
                        Icon(
                          Icons.open_in_new_rounded,
                          size: 13.5,
                          color: isDark
                              ? AppColors.primaryLight
                              : AppColors.primary,
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),

          if (session.alreadyCheckedIn)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.hadir.withValues(alpha: isDark ? 0.20 : 0.10),
                borderRadius: BorderRadius.circular(15),
                border: Border.all(
                  color: AppColors.hadir.withValues(alpha: 0.35),
                ),
              ),
              child: Row(
                children: [
                  const Icon(
                    Icons.verified_rounded,
                    color: AppColors.hadir,
                    size: 22,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Kehadiran tercatat (${AttendanceStatusMeta.fromCode(session.myAttendanceStatus).label})${session.checkInAt != null ? ' pukul ${DateFormatter.formatTimestampTime(session.checkInAt)} WIB' : ''}. Presensi ganda dicegah otomatis.',
                      style: const TextStyle(
                        color: AppColors.hadir,
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        height: 1.35,
                      ),
                    ),
                  ),
                ],
              ),
            )
          else ...[
            // Panduan 2 Langkah Singkat agar alur jelas bagi siswa
            Row(
              children: [
                Expanded(
                  child: _StepPill(
                    step: '1',
                    icon: Icons.face_retouching_natural_rounded,
                    label: 'Pindai Wajah',
                    isDark: isDark,
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 6),
                  child: Icon(
                    Icons.arrow_forward_rounded,
                    size: 15,
                    color: secondaryText,
                  ),
                ),
                Expanded(
                  child: _StepPill(
                    step: '2',
                    icon: Icons.my_location_rounded,
                    label: 'Validasi GPS',
                    isDark: isDark,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            PrimaryGradientButton(
              key: Key('start_checkin_btn_${session.id}'),
              onPressed: (!isOnline || isAnyBusy) ? null : onStartCheckIn,
              loading: isSubmittingThis,
              icon: Icons.face_retouching_natural_rounded,
              label: !isOnline
                  ? 'Offline — Presensi Tidak Tersedia'
                  : (isSubmittingThis
                      ? 'Memproses Presensi...'
                      : 'Mulai Presensi (Wajah + GPS)'),
            ),
          ],
        ],
      ),
    );
  }
}

class _StepPill extends StatelessWidget {
  const _StepPill({
    required this.step,
    required this.icon,
    required this.label,
    required this.isDark,
  });

  final String step;
  final IconData icon;
  final String label;
  final bool isDark;

  @override
  Widget build(BuildContext context) {
    final accent = isDark ? AppColors.primaryLight : AppColors.primary;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: accent.withValues(alpha: isDark ? 0.16 : 0.08),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: accent.withValues(alpha: 0.18)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Container(
            width: 18,
            height: 18,
            decoration: BoxDecoration(
              color: accent,
              shape: BoxShape.circle,
            ),
            child: Center(
              child: Text(
                step,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 10.5,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ),
          ),
          const SizedBox(width: 6),
          Icon(icon, size: 14.5, color: accent),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                color: accent,
                fontSize: 11.5,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MetaItem extends StatelessWidget {
  const _MetaItem({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(
          icon,
          size: 16,
          color: isDark ? AppColors.primaryLight : AppColors.primary,
        ),
        const SizedBox(width: 8),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: TextStyle(
                  fontSize: 11,
                  color: secondaryText,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 1),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _EnrollPromptSheet extends StatelessWidget {
  const _EnrollPromptSheet({
    required this.onCancel,
    required this.onProceed,
  });

  final VoidCallback onCancel;
  final VoidCallback onProceed;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(22, 12, 22, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 42,
              height: 4.5,
              decoration: BoxDecoration(
                color: Colors.grey.withValues(alpha: 0.35),
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            const SizedBox(height: 20),
            const TintedIconBox(
              icon: Icons.face_retouching_natural_rounded,
              color: AppColors.primary,
              size: 62,
              iconSize: 32,
              borderRadius: 20,
            ),
            const SizedBox(height: 16),
            Text(
              'Daftar Wajah Terlebih Dahulu',
              textAlign: TextAlign.center,
              style: theme.textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.w800,
                fontSize: 19,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Presensi SIPSI Student menggunakan verifikasi Wajah + GPS. Anda hanya perlu mendaftarkan wajah 1 kali (±5 detik) sebelum check-in.',
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: secondaryText,
                height: 1.45,
              ),
            ),
            const SizedBox(height: 22),
            PrimaryGradientButton(
              onPressed: onProceed,
              icon: Icons.camera_alt_rounded,
              label: 'Daftar Wajah Sekarang',
            ),
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: TextButton(
                onPressed: onCancel,
                child: const Text('Nanti Saja'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _CheckInConfirmSheet extends StatelessWidget {
  const _CheckInConfirmSheet({
    required this.session,
    required this.onCancel,
    required this.onProceed,
  });

  final ActiveAttendanceSession session;
  final VoidCallback onCancel;
  final VoidCallback onProceed;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(22, 12, 22, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 42,
                height: 4.5,
                decoration: BoxDecoration(
                  color: Colors.grey.withValues(alpha: 0.35),
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 18),
            Row(
              children: [
                const TintedIconBox(
                  icon: Icons.verified_user_rounded,
                  color: AppColors.primary,
                  size: 46,
                  iconSize: 24,
                  borderRadius: 15,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Konfirmasi Presensi',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w800,
                          fontSize: 17.5,
                        ),
                      ),
                      Text(
                        '${session.subjectName} • ${session.teacherName}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: secondaryText,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 18),
            _CheckStepRow(
              step: '1',
              title: 'Verifikasi Wajah & Senyum (Liveness)',
              desc:
                  'Kamera depan memindai wajah lurus lalu senyum untuk mencegah titip absen.',
            ),
            const SizedBox(height: 10),
            _CheckStepRow(
              step: '2',
              title: 'Validasi Radius GPS ${session.radiusMeters} meter',
              desc:
                  'Koordinat hanya dibaca sekali saat check-in (tanpa pelacakan latar belakang) sesuai titik lokasi Web Guru.',
            ),
            const SizedBox(height: 22),
            PrimaryGradientButton(
              key: const Key('confirm_gps_checkin_btn'),
              onPressed: onProceed,
              icon: Icons.camera_front_rounded,
              label: 'Buka Kamera Wajah',
            ),
            const SizedBox(height: 8),
            TextButton(
              onPressed: onCancel,
              child: const Text('Batal'),
            ),
          ],
        ),
      ),
    );
  }
}

class _CheckStepRow extends StatelessWidget {
  const _CheckStepRow({
    required this.step,
    required this.title,
    required this.desc,
  });

  final String step;
  final String title;
  final String desc;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: isDark
            ? AppColors.surfaceElevatedDark
            : AppColors.surfaceMutedLight,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: isDark ? AppColors.borderDark : AppColors.borderLight,
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 26,
            height: 26,
            decoration: const BoxDecoration(
              color: AppColors.primary,
              shape: BoxShape.circle,
            ),
            child: Center(
              child: Text(
                step,
                style: const TextStyle(
                  color: Colors.white,
                  fontWeight: FontWeight.w800,
                  fontSize: 12.5,
                ),
              ),
            ),
          ),
          const SizedBox(width: 11),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 13.5,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  desc,
                  style: TextStyle(
                    color: secondaryText,
                    fontSize: 12.2,
                    height: 1.4,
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

class _ProcessStatusCard extends StatelessWidget {
  const _ProcessStatusCard({required this.title, required this.subtitle});

  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return SurfaceCard(
      borderColor: AppColors.primary.withValues(alpha: 0.35),
      padding: const EdgeInsets.all(16),
      child: Row(
        children: [
          const SizedBox(
            width: 28,
            height: 28,
            child: CircularProgressIndicator(
              strokeWidth: 3,
              color: AppColors.primary,
            ),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  subtitle,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        height: 1.35,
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

class _CheckInSuccessCard extends StatelessWidget {
  const _CheckInSuccessCard({
    required this.result,
    required this.onDismiss,
  });

  final CheckInResult result;
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.hadir.withValues(alpha: isDark ? 0.22 : 0.10),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.hadir.withValues(alpha: 0.45)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const TintedIconBox(
                icon: Icons.verified_rounded,
                color: AppColors.hadir,
                size: 38,
                iconSize: 20,
                borderRadius: 12,
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Text(
                  'Presensi Dikonfirmasi Server!',
                  style: TextStyle(
                    color: AppColors.hadir,
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                  ),
                ),
              ),
              IconButton(
                icon: const Icon(Icons.close_rounded, size: 18),
                onPressed: onDismiss,
                visualDensity: VisualDensity.compact,
              ),
            ],
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              _ResultMetricChip(
                icon: Icons.check_circle_outline_rounded,
                label: AttendanceStatusMeta.fromCode(result.status).label,
                color: AppColors.hadir,
              ),
              _ResultMetricChip(
                icon: Icons.location_on_outlined,
                label: '${result.distanceMeters.round()} m',
                color: AppColors.primary,
              ),
              if (result.faceVerified)
                _ResultMetricChip(
                  icon: Icons.face_retouching_natural_rounded,
                  label: result.faceConfidence != null
                      ? 'Wajah ${(result.faceConfidence! * 100).round()}%'
                      : 'Wajah Cocok',
                  color: AppColors.hadir,
                ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            'Tercatat pada ${DateFormatter.formatTimestampFull(result.checkInAt)} WIB',
            style: TextStyle(
              fontSize: 12.2,
              color: isDark
                  ? AppColors.textSecondaryDark
                  : AppColors.textSecondaryLight,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

class _ResultMetricChip extends StatelessWidget {
  const _ResultMetricChip({
    required this.icon,
    required this.label,
    required this.color,
  });

  final IconData icon;
  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: isDark ? AppColors.surfaceDark : Colors.white,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: color),
          const SizedBox(width: 5),
          Text(
            label,
            style: TextStyle(
              color: color,
              fontSize: 12,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class _CheckInErrorCard extends StatelessWidget {
  const _CheckInErrorCard({
    required this.message,
    required this.locationErrorType,
    required this.onOpenLocationSettings,
    required this.onOpenAppSettings,
    required this.onDismiss,
  });

  final String message;
  final LocationErrorType? locationErrorType;
  final VoidCallback onOpenLocationSettings;
  final VoidCallback onOpenAppSettings;
  final VoidCallback onDismiss;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.alpa.withValues(alpha: isDark ? 0.22 : 0.09),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.alpa.withValues(alpha: 0.4)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const TintedIconBox(
                icon: Icons.error_outline_rounded,
                color: AppColors.alpa,
                size: 38,
                iconSize: 20,
                borderRadius: 12,
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Text(
                  'Presensi Belum Berhasil',
                  style: TextStyle(
                    color: AppColors.alpa,
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                  ),
                ),
              ),
              IconButton(
                icon: const Icon(Icons.close_rounded, size: 18),
                onPressed: onDismiss,
                visualDensity: VisualDensity.compact,
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            message,
            style: const TextStyle(fontSize: 13, height: 1.45),
          ),
          if (locationErrorType == LocationErrorType.serviceDisabled) ...[
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: onOpenLocationSettings,
              icon: const Icon(Icons.gps_fixed_rounded, size: 18),
              label: const Text('Buka Pengaturan Lokasi'),
            ),
          ] else if (locationErrorType ==
              LocationErrorType.permissionDeniedForever) ...[
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: onOpenAppSettings,
              icon: const Icon(Icons.settings_outlined, size: 18),
              label: const Text('Buka Pengaturan Aplikasi'),
            ),
          ],
        ],
      ),
    );
  }
}

class _SchoolLocationCard extends ConsumerStatefulWidget {
  const _SchoolLocationCard({this.activeSession});

  final ActiveAttendanceSession? activeSession;

  @override
  ConsumerState<_SchoolLocationCard> createState() =>
      _SchoolLocationCardState();
}

class _SchoolLocationCardState extends ConsumerState<_SchoolLocationCard> {
  bool _checkingDistance = false;
  double? _distanceMeters;
  String? _distanceError;

  Future<void> _checkMyDistance() async {
    setState(() {
      _checkingDistance = true;
      _distanceError = null;
    });
    try {
      final point = await ref
          .read(locationServiceProvider)
          .getCurrentLocationForCheckIn();
      final targetLat =
          widget.activeSession?.schoolLatitude ?? AppConfig.schoolLatitude;
      final targetLng =
          widget.activeSession?.schoolLongitude ?? AppConfig.schoolLongitude;
      final meters = ExternalLauncher.haversineMeters(
        point.latitude,
        point.longitude,
        targetLat,
        targetLng,
      );
      if (!mounted) return;
      setState(() {
        _distanceMeters = meters;
        _checkingDistance = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _distanceError = e.toString();
        _checkingDistance = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final secondaryText =
        isDark ? AppColors.textSecondaryDark : AppColors.textSecondaryLight;
    final accent = isDark ? AppColors.primaryLight : AppColors.primary;
    final radiusLimit = widget.activeSession?.radiusMeters ?? 100;
    final insideRadius =
        _distanceMeters != null && _distanceMeters! <= radiusLimit;

    return FadeSlideIn(
      offsetY: 12,
      child: SurfaceCard(
        borderRadius: 22,
        padding: const EdgeInsets.all(16),
        borderColor: accent.withValues(alpha: 0.24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 46,
                  height: 46,
                  decoration: BoxDecoration(
                    gradient: AppColors.primaryButtonGradient,
                    borderRadius: BorderRadius.circular(14),
                    boxShadow: AppColors.primaryGlow(0.22),
                  ),
                  child: const Icon(
                    Icons.location_on_rounded,
                    color: Colors.white,
                    size: 24,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              AppConfig.schoolName,
                              style: theme.textTheme.titleSmall?.copyWith(
                                fontWeight: FontWeight.w900,
                                fontSize: 15.5,
                                letterSpacing: -0.2,
                              ),
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: accent.withValues(
                                alpha: isDark ? 0.20 : 0.10,
                              ),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              'Lokasi Sekolah',
                              style: TextStyle(
                                color: accent,
                                fontSize: 10.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        AppConfig.schoolAddress,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: secondaryText,
                          height: 1.38,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Row(
                        children: [
                          Icon(
                            Icons.my_location_rounded,
                            size: 13,
                            color: accent,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            '${AppConfig.schoolLatitude.toStringAsFixed(6)}, ${AppConfig.schoolLongitude.toStringAsFixed(6)}',
                            style: TextStyle(
                              color: accent,
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              fontFeatures: const [
                                FontFeature.tabularFigures(),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),

            if (_distanceMeters != null) ...[
              const SizedBox(height: 12),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 9,
                ),
                decoration: BoxDecoration(
                  color: (insideRadius ? AppColors.hadir : AppColors.terlambat)
                      .withValues(alpha: isDark ? 0.20 : 0.10),
                  borderRadius: BorderRadius.circular(13),
                  border: Border.all(
                    color: (insideRadius ? AppColors.hadir : AppColors.terlambat)
                        .withValues(alpha: 0.35),
                  ),
                ),
                child: Row(
                  children: [
                    Icon(
                      insideRadius
                          ? Icons.check_circle_rounded
                          : Icons.near_me_rounded,
                      size: 17,
                      color:
                          insideRadius ? AppColors.hadir : AppColors.terlambat,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        insideRadius
                            ? 'Anda berada di dalam radius (${ExternalLauncher.formatDistance(_distanceMeters!)} dari ${AppConfig.schoolName}).'
                            : 'Jarak Anda ${ExternalLauncher.formatDistance(_distanceMeters!)} dari ${AppConfig.schoolName} (batas $radiusLimit m).',
                        style: TextStyle(
                          color: insideRadius
                              ? AppColors.hadir
                              : AppColors.terlambat,
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          height: 1.35,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ] else if (_distanceError != null) ...[
              const SizedBox(height: 10),
              Text(
                _distanceError!,
                style: const TextStyle(
                  color: AppColors.alpa,
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],

            const SizedBox(height: 13),
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () => ExternalLauncher.openUrl(
                      context,
                      AppConfig.schoolMapsUrl,
                    ),
                    style: FilledButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: Colors.white,
                      minimumSize: const Size(0, 42),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(13),
                      ),
                    ),
                    icon: const Icon(Icons.map_rounded, size: 17),
                    label: const Text(
                      'Buka Google Maps',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                OutlinedButton.icon(
                  onPressed: _checkingDistance ? null : _checkMyDistance,
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(0, 42),
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(13),
                    ),
                  ),
                  icon: _checkingDistance
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.gps_fixed_rounded, size: 16),
                  label: Text(
                    _checkingDistance ? 'Cek...' : 'Cek Jarak',
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                const SizedBox(width: 6),
                IconButton.outlined(
                  tooltip: 'Salin tautan Google Maps',
                  onPressed: () async {
                    await Clipboard.setData(
                      const ClipboardData(text: AppConfig.schoolMapsUrl),
                    );
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Link Google Maps SMAN 1 Bojonegara disalin.',
                          ),
                        ),
                      );
                    }
                  },
                  icon: const Icon(Icons.copy_rounded, size: 17),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
