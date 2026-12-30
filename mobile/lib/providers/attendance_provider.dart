import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/network/api_exception.dart';
import '../core/utils/local_notification_service.dart';
import '../models/attendance_models.dart';
import '../services/face_recognition_service.dart';
import '../services/location_service.dart';
import 'core_providers.dart';
import 'dashboard_provider.dart';
import 'history_provider.dart';
import 'statistics_provider.dart';

enum CheckInPhase {
  idle,
  fetchingLocation,
  submitting,
  success,
  error,
}

class AttendanceState {
  const AttendanceState({
    this.sessions = const [],
    this.isLoadingSessions = true,
    this.sessionsError,
    this.phase = CheckInPhase.idle,
    this.submittingSessionId,
    this.lastResult,
    this.checkInError,
    this.locationErrorType,
    this.lastAccuracyMeters,
  });

  final List<ActiveAttendanceSession> sessions;
  final bool isLoadingSessions;
  final String? sessionsError;
  final CheckInPhase phase;
  final String? submittingSessionId;
  final CheckInResult? lastResult;
  final String? checkInError;
  final LocationErrorType? locationErrorType;
  final double? lastAccuracyMeters;

  bool get isBusy =>
      phase == CheckInPhase.fetchingLocation ||
      phase == CheckInPhase.submitting;

  AttendanceState copyWith({
    List<ActiveAttendanceSession>? sessions,
    bool? isLoadingSessions,
    String? sessionsError,
    bool clearSessionsError = false,
    CheckInPhase? phase,
    String? submittingSessionId,
    bool clearSubmittingId = false,
    CheckInResult? lastResult,
    bool clearResult = false,
    String? checkInError,
    bool clearCheckInError = false,
    LocationErrorType? locationErrorType,
    bool clearLocationError = false,
    double? lastAccuracyMeters,
  }) {
    return AttendanceState(
      sessions: sessions ?? this.sessions,
      isLoadingSessions: isLoadingSessions ?? this.isLoadingSessions,
      sessionsError:
          clearSessionsError ? null : (sessionsError ?? this.sessionsError),
      phase: phase ?? this.phase,
      submittingSessionId: clearSubmittingId
          ? null
          : (submittingSessionId ?? this.submittingSessionId),
      lastResult: clearResult ? null : (lastResult ?? this.lastResult),
      checkInError:
          clearCheckInError ? null : (checkInError ?? this.checkInError),
      locationErrorType: clearLocationError
          ? null
          : (locationErrorType ?? this.locationErrorType),
      lastAccuracyMeters: lastAccuracyMeters ?? this.lastAccuracyMeters,
    );
  }
}

class AttendanceNotifier extends Notifier<AttendanceState> {
  @override
  AttendanceState build() {
    Future.microtask(() {
      if (ref.mounted) loadActiveSessions();
    });
    return const AttendanceState(isLoadingSessions: true);
  }

  Future<void> loadActiveSessions() async {
    if (!ref.mounted) return;
    state = state.copyWith(isLoadingSessions: true, clearSessionsError: true);

    final isOnline = await ref.read(connectivityServiceProvider).hasConnection();
    if (!ref.mounted) return;
    if (!isOnline) {
      state = state.copyWith(
        isLoadingSessions: false,
        sessionsError:
            'Koneksi internet terputus. Presensi membutuhkan koneksi aktif ke server SIPSI.',
      );
      return;
    }

    try {
      final sessions = await ref.read(siswaServiceProvider).getActiveSessions();
      if (!ref.mounted) return;
      state = state.copyWith(
        sessions: sessions,
        isLoadingSessions: false,
        clearSessionsError: true,
      );
    } on ApiException catch (e) {
      if (!ref.mounted) return;
      state = state.copyWith(
        isLoadingSessions: false,
        sessionsError: e.message,
      );
    } catch (_) {
      if (!ref.mounted) return;
      state = state.copyWith(
        isLoadingSessions: false,
        sessionsError: 'Gagal memuat daftar sesi absensi aktif.',
      );
    }
  }

  /// Alur presensi GPS + Wajah resmi:
  /// 1. Tolak bila sedang offline (TIDAK PERNAH menganggap sukses saat offline).
  /// 2. Tolak bila siswa sudah tercatat check-in (anti presensi ganda).
  /// 3. Ambil koordinat GPS aktual (foreground only, tanpa background tracking).
  /// 4. Kirim koordinat GPS + deskriptor wajah & hasil liveness ke backend Express.
  /// 5. Nyatakan berhasil HANYA setelah server memvalidasi wajah & radius sesi dari Web Guru.
  Future<bool> submitCheckIn(
    ActiveAttendanceSession session, {
    FaceCaptureResult? faceCapture,
  }) async {
    if (state.isBusy) return false;

    if (session.alreadyCheckedIn) {
      state = state.copyWith(
        phase: CheckInPhase.error,
        checkInError: 'Anda sudah tercatat melakukan presensi pada sesi ini.',
        clearLocationError: true,
      );
      return false;
    }

    final isOnline = await ref.read(connectivityServiceProvider).hasConnection();
    if (!ref.mounted) return false;
    if (!isOnline) {
      state = state.copyWith(
        phase: CheckInPhase.error,
        checkInError:
            'Tidak ada koneksi internet. Presensi tidak dapat dikirim saat offline dan harus dikonfirmasi oleh server.',
        clearLocationError: true,
      );
      return false;
    }

    state = state.copyWith(
      phase: CheckInPhase.fetchingLocation,
      submittingSessionId: session.id,
      clearCheckInError: true,
      clearLocationError: true,
      clearResult: true,
    );

    StudentLocationPoint location;
    try {
      location = await ref
          .read(locationServiceProvider)
          .getCurrentLocationForCheckIn();
    } on LocationServiceException catch (e) {
      if (!ref.mounted) return false;
      state = state.copyWith(
        phase: CheckInPhase.error,
        clearSubmittingId: true,
        checkInError: e.message,
        locationErrorType: e.type,
      );
      return false;
    } catch (_) {
      if (!ref.mounted) return false;
      state = state.copyWith(
        phase: CheckInPhase.error,
        clearSubmittingId: true,
        checkInError:
            'Gagal mengambil lokasi GPS. Pastikan izin dan layanan lokasi aktif.',
        locationErrorType: LocationErrorType.acquisitionFailed,
      );
      return false;
    }

    // Cek ulang koneksi sesaat sebelum mengirim ke server
    final stillOnline =
        await ref.read(connectivityServiceProvider).hasConnection();
    if (!ref.mounted) return false;
    if (!stillOnline) {
      state = state.copyWith(
        phase: CheckInPhase.error,
        clearSubmittingId: true,
        checkInError:
            'Koneksi internet terputus sebelum data dikirim. Presensi dibatalkan.',
        clearLocationError: true,
      );
      return false;
    }

    state = state.copyWith(
      phase: CheckInPhase.submitting,
      lastAccuracyMeters: location.accuracyMeters,
    );

    try {
      final result = await ref.read(siswaServiceProvider).submitCheckIn(
            sessionId: session.id,
            latitude: location.latitude,
            longitude: location.longitude,
            accuracyMeters: location.accuracyMeters,
            faceVerified: faceCapture != null,
            livenessPassed: faceCapture?.livenessPassed ?? false,
            faceDescriptor: faceCapture?.descriptor,
          );
      if (!ref.mounted) return false;

      state = state.copyWith(
        phase: CheckInPhase.success,
        clearSubmittingId: true,
        lastResult: result,
        clearCheckInError: true,
        clearLocationError: true,
      );

      final faceInfo = result.faceVerified && result.faceConfidence != null
          ? ' • Wajah ${(result.faceConfidence! * 100).round()}%'
          : '';
      // Pastikan izin notifikasi aktif lalu tampilkan banner HP setelah konfirmasi server
      await LocalNotificationService.instance.requestPermissionIfNeeded();
      await LocalNotificationService.instance.showPresensiNotification(
        title: 'Presensi ${session.subjectName} Berhasil',
        body:
            'Status: ${result.status == 'terlambat' ? 'Terlambat' : 'Hadir'} (${result.distanceMeters.round()} m$faceInfo).',
      );

      // Segarkan data lintas halaman agar konsisten dengan backend
      await loadActiveSessions();
      ref.invalidate(dashboardProvider);
      ref.invalidate(historyProvider);
      ref.invalidate(statisticsProvider);
      return true;
    } on ApiException catch (e) {
      if (!ref.mounted) return false;
      state = state.copyWith(
        phase: CheckInPhase.error,
        clearSubmittingId: true,
        checkInError: e.message,
        clearLocationError: true,
      );
      return false;
    } catch (_) {
      if (!ref.mounted) return false;
      state = state.copyWith(
        phase: CheckInPhase.error,
        clearSubmittingId: true,
        checkInError:
            'Gagal mengirim presensi ke server SIPSI. Silakan coba lagi.',
        clearLocationError: true,
      );
      return false;
    }
  }

  void resetFeedback() {
    state = state.copyWith(
      phase: CheckInPhase.idle,
      clearCheckInError: true,
      clearLocationError: true,
      clearResult: true,
    );
  }
}

final attendanceProvider =
    NotifierProvider<AttendanceNotifier, AttendanceState>(
  AttendanceNotifier.new,
);
