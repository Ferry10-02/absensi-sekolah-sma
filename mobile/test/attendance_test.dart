import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sipsi_student/core/network/dio_client.dart';
import 'package:sipsi_student/models/attendance_models.dart';
import 'package:sipsi_student/providers/attendance_provider.dart';
import 'package:sipsi_student/providers/core_providers.dart';
import 'package:sipsi_student/services/face_recognition_service.dart';
import 'package:sipsi_student/services/location_service.dart';
import 'package:sipsi_student/services/siswa_service.dart';
import 'test_helpers.dart';

ActiveAttendanceSession _sampleSession({bool alreadyCheckedIn = false}) {
  return ActiveAttendanceSession(
    id: 'sess-1',
    className: 'X IPA 1',
    date: '2026-11-29',
    startTime: '07:30',
    endTime: '09:00',
    room: 'Ruang A-101',
    durationMinutes: 90,
    radiusMeters: 100,
    schoolName: 'SMA Negeri SIPSI',
    schoolLatitude: -6.917464,
    schoolLongitude: 107.619123,
    subjectCode: 'MAT-W',
    subjectName: 'Matematika Wajib',
    teacherName: 'Siti Rahmawati, S.Pd.',
    status: 'berlangsung',
    alreadyCheckedIn: alreadyCheckedIn,
    myAttendanceStatus: alreadyCheckedIn ? 'hadir' : 'tidak_hadir',
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  ProviderContainer createContainer({
    required MockHttpClientAdapter adapter,
    required FakeConnectivityService connectivity,
    required FakeLocationService location,
  }) {
    final storage = InMemoryTokenStorage()..accessToken = 'siswa-jwt';
    final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'))
      ..httpClientAdapter = adapter;
    final client = DioClient(tokenStorage: storage, dioOverride: dio);
    final siswaService = SiswaService(client: client);

    return ProviderContainer(
      overrides: [
        tokenStorageProvider.overrideWithValue(storage),
        connectivityServiceProvider.overrideWithValue(connectivity),
        locationServiceProvider.overrideWithValue(location),
        siswaServiceProvider.overrideWithValue(siswaService),
      ],
    );
  }

  group('Sistem Presensi GPS SIPSI Student', () {
    test('Sesi aktif tersedia & check-in dalam radius berhasil dikonfirmasi server',
        () async {
      final connectivity = FakeConnectivityService(online: true);
      final location = FakeLocationService(
        point: const StudentLocationPoint(
          latitude: -6.917464,
          longitude: 107.619123,
          accuracyMeters: 9,
          isMocked: false,
        ),
      );

      var checkedInOnServer = false;
      final adapter = MockHttpClientAdapter((options) async {
        if (options.path == '/siswa/sessions/active') {
          return jsonResponse({
            'success': true,
            'data': [
              {
                'id': 'sess-1',
                'className': 'X IPA 1',
                'date': '2026-11-29',
                'startTime': '07:30',
                'endTime': '09:00',
                'room': 'Ruang A-101',
                'durationMinutes': 90,
                'radiusMeters': 100,
                'schoolName': 'SMA Negeri SIPSI',
                'schoolLatitude': -6.917464,
                'schoolLongitude': 107.619123,
                'subjectCode': 'MAT-W',
                'subjectName': 'Matematika Wajib',
                'teacherName': 'Siti Rahmawati, S.Pd.',
                'status': 'berlangsung',
                'alreadyCheckedIn': checkedInOnServer,
                'myAttendanceStatus':
                    checkedInOnServer ? 'hadir' : 'tidak_hadir',
              },
            ],
          });
        }
        if (options.path == '/siswa/attendance/check-in') {
          checkedInOnServer = true;
          return jsonResponse(
            {
              'success': true,
              'message': 'Presensi berhasil dicatat.',
              'data': {
                'recordId': 'rec-1',
                'sessionId': 'sess-1',
                'status': 'hadir',
                'checkInAt': '2026-11-29T00:35:00.000Z',
                'distanceMeters': 12.4,
              },
            },
            statusCode: 201,
          );
        }
        return jsonResponse({'success': true, 'data': {}});
      });

      final container = createContainer(
        adapter: adapter,
        connectivity: connectivity,
        location: location,
      );
      addTearDown(() {
        container.dispose();
        connectivity.dispose();
      });

      await container.read(attendanceProvider.notifier).loadActiveSessions();
      expect(container.read(attendanceProvider).sessions.length, 1);

      final ok = await container
          .read(attendanceProvider.notifier)
          .submitCheckIn(container.read(attendanceProvider).sessions.first);

      final state = container.read(attendanceProvider);
      expect(ok, isTrue);
      expect(state.phase, CheckInPhase.success);
      expect(state.lastResult?.status, 'hadir');
      expect(state.sessions.first.alreadyCheckedIn, isTrue);
    });

    test('Izin lokasi ditolak: tidak mengirim request check-in ke server',
        () async {
      final connectivity = FakeConnectivityService(online: true);
      final location = FakeLocationService(
        error: const LocationServiceException(
          type: LocationErrorType.permissionDenied,
          message: 'Izin lokasi ditolak.',
        ),
      );
      final adapter = MockHttpClientAdapter((options) async {
        return jsonResponse({'success': true, 'data': []});
      });

      final container = createContainer(
        adapter: adapter,
        connectivity: connectivity,
        location: location,
      );
      addTearDown(() {
        container.dispose();
        connectivity.dispose();
      });

      final ok = await container
          .read(attendanceProvider.notifier)
          .submitCheckIn(_sampleSession());

      final state = container.read(attendanceProvider);
      expect(ok, isFalse);
      expect(state.phase, CheckInPhase.error);
      expect(state.locationErrorType, LocationErrorType.permissionDenied);
      expect(
        adapter.recordedRequests
            .where((r) => r.path == '/siswa/attendance/check-in'),
        isEmpty,
      );
    });

    test('Koordinat di luar radius sekolah ditolak server (400)', () async {
      final connectivity = FakeConnectivityService(online: true);
      final location = FakeLocationService(
        point: const StudentLocationPoint(
          latitude: -6.200000,
          longitude: 106.816666,
          accuracyMeters: 15,
          isMocked: false,
        ),
      );
      final adapter = MockHttpClientAdapter((options) async {
        if (options.path == '/siswa/attendance/check-in') {
          return jsonResponse(
            {
              'success': false,
              'message':
                  'Lokasi Anda berada di luar radius sekolah (120500 m dari batas 100 m).',
            },
            statusCode: 400,
          );
        }
        return jsonResponse({'success': true, 'data': []});
      });

      final container = createContainer(
        adapter: adapter,
        connectivity: connectivity,
        location: location,
      );
      addTearDown(() {
        container.dispose();
        connectivity.dispose();
      });

      final ok = await container
          .read(attendanceProvider.notifier)
          .submitCheckIn(_sampleSession());

      final state = container.read(attendanceProvider);
      expect(ok, isFalse);
      expect(state.phase, CheckInPhase.error);
      expect(state.checkInError, contains('di luar radius sekolah'));
    });

    test('Presensi ganda dicegah baik lokal maupun oleh server (409)',
        () async {
      final connectivity = FakeConnectivityService(online: true);
      final location = FakeLocationService();
      final adapter = MockHttpClientAdapter((options) async {
        if (options.path == '/siswa/attendance/check-in') {
          return jsonResponse(
            {
              'success': false,
              'message': 'Anda sudah tercatat hadir pada sesi absensi ini.',
            },
            statusCode: 409,
          );
        }
        return jsonResponse({'success': true, 'data': []});
      });

      final container = createContainer(
        adapter: adapter,
        connectivity: connectivity,
        location: location,
      );
      addTearDown(() {
        container.dispose();
        connectivity.dispose();
      });

      // 1. Cegah lokal bila alreadyCheckedIn == true
      final okLocal = await container
          .read(attendanceProvider.notifier)
          .submitCheckIn(_sampleSession(alreadyCheckedIn: true));
      expect(okLocal, isFalse);
      expect(location.callCount, 0);

      // 2. Cegah dari server bila status lokal belum sinkron -> 409
      final okServer = await container
          .read(attendanceProvider.notifier)
          .submitCheckIn(_sampleSession(alreadyCheckedIn: false));
      expect(okServer, isFalse);
      expect(
        container.read(attendanceProvider).checkInError,
        contains('sudah tercatat hadir'),
      );
    });

    test('Sesi sudah selesai ditolak oleh server (400)', () async {
      final connectivity = FakeConnectivityService(online: true);
      final location = FakeLocationService();
      final adapter = MockHttpClientAdapter((options) async {
        if (options.path == '/siswa/attendance/check-in') {
          return jsonResponse(
            {
              'success': false,
              'message':
                  'Sesi absensi belum dimulai atau sudah ditutup oleh guru.',
            },
            statusCode: 400,
          );
        }
        return jsonResponse({'success': true, 'data': []});
      });

      final container = createContainer(
        adapter: adapter,
        connectivity: connectivity,
        location: location,
      );
      addTearDown(() {
        container.dispose();
        connectivity.dispose();
      });

      final ok = await container
          .read(attendanceProvider.notifier)
          .submitCheckIn(_sampleSession());
      expect(ok, isFalse);
      expect(
        container.read(attendanceProvider).checkInError,
        contains('sudah ditutup'),
      );
    });

    test('Koneksi internet terputus (offline): presensi ditolak & tidak pernah dianggap berhasil',
        () async {
      final connectivity = FakeConnectivityService(online: false);
      final location = FakeLocationService();
      final adapter = MockHttpClientAdapter((options) async {
        return jsonResponse({'success': true, 'data': []});
      });

      final container = createContainer(
        adapter: adapter,
        connectivity: connectivity,
        location: location,
      );
      addTearDown(() {
        container.dispose();
        connectivity.dispose();
      });

      final ok = await container
          .read(attendanceProvider.notifier)
          .submitCheckIn(_sampleSession());

      final state = container.read(attendanceProvider);
      expect(ok, isFalse);
      expect(state.phase, CheckInPhase.error);
      expect(state.lastResult, isNull);
      expect(state.checkInError, contains('Tidak ada koneksi internet'));
      expect(location.callCount, 0);
    });

    test(
        'Check-in Wajah + GPS mengirim faceDescriptor & livenessPassed dan menerima konfirmasi faceVerified',
        () async {
      final connectivity = FakeConnectivityService(online: true);
      final location = FakeLocationService();
      Map<String, dynamic>? capturedPayload;

      final adapter = MockHttpClientAdapter((options) async {
        if (options.path == '/siswa/attendance/check-in') {
          capturedPayload = options.data as Map<String, dynamic>;
          return jsonResponse(
            {
              'success': true,
              'message': 'Presensi berhasil dicatat.',
              'data': {
                'recordId': 'rec-face-1',
                'sessionId': 'sess-1',
                'status': 'hadir',
                'checkInAt': '2026-11-29T01:00:00.000Z',
                'distanceMeters': 8.2,
                'faceVerified': true,
                'faceConfidence': 0.94,
              },
            },
            statusCode: 201,
          );
        }
        return jsonResponse({'success': true, 'data': []});
      });

      final container = createContainer(
        adapter: adapter,
        connectivity: connectivity,
        location: location,
      );
      addTearDown(() {
        container.dispose();
        connectivity.dispose();
      });

      const faceCapture = FaceCaptureResult(
        descriptor: [0.45, 0.38, 0.55, 0.61, 0.42, 0.70, 0.49, 0.53],
        livenessPassed: true,
        qualityScore: 0.94,
        smilingProbability: 0.85,
      );

      final ok = await container
          .read(attendanceProvider.notifier)
          .submitCheckIn(_sampleSession(), faceCapture: faceCapture);

      final state = container.read(attendanceProvider);
      expect(ok, isTrue);
      expect(capturedPayload?['faceVerified'], isTrue);
      expect(capturedPayload?['livenessPassed'], isTrue);
      expect(capturedPayload?['faceDescriptor'], faceCapture.descriptor);
      expect(state.lastResult?.faceVerified, isTrue);
      expect(state.lastResult?.faceConfidence, 0.94);

      // Verifikasi perhitungan kemiripan wajah identik vs berbeda
      final sameScore = FaceRecognitionService.computeSimilarity(
        faceCapture.descriptor,
        faceCapture.descriptor,
      );
      final diffScore = FaceRecognitionService.computeSimilarity(
        faceCapture.descriptor,
        const [0.02, 0.98, 0.01, 0.99, 0.95, 0.03, 0.97, 0.04],
      );
      expect(sameScore, greaterThan(0.95));
      expect(diffScore, lessThan(0.72));
    });
  });
}
