import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sipsi_student/core/network/dio_client.dart';
import 'package:sipsi_student/core/theme/app_theme.dart';
import 'package:sipsi_student/core/utils/local_cache.dart';
import 'package:sipsi_student/features/auth/login_screen.dart';
import 'package:sipsi_student/features/dashboard/dashboard_screen.dart';
import 'package:sipsi_student/features/history/statistics_screen.dart';
import 'package:sipsi_student/features/leave/leave_requests_screen.dart';
import 'package:sipsi_student/features/notifications/notifications_screen.dart';
import 'package:sipsi_student/features/profile/profile_screen.dart';
import 'package:sipsi_student/features/schedule/schedule_screen.dart';
import 'package:sipsi_student/providers/core_providers.dart';
import 'package:sipsi_student/services/biometric_auth_service.dart';
import 'package:sipsi_student/services/siswa_service.dart';
import 'test_helpers.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('Data Layanan Siswa & Isolasi Cache Lintas Siswa', () {
    test(
        'SiswaService membaca profil, jadwal, riwayat, statistik, notifikasi & PATCH profil hanya field aman',
        () async {
      final storage = InMemoryTokenStorage()..accessToken = 'siswa-jwt';
      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'));
      Map<String, dynamic>? lastPatchBody;

      dio.httpClientAdapter = MockHttpClientAdapter((options) async {
        if (options.path == '/siswa/me') {
          return jsonResponse({
            'success': true,
            'data': {
              'id': 'stud-1',
              'profileId': 'prof-1',
              'name': 'Alya Putri Ramadhani',
              'email': 'alya@siswa.sipsi.sch.id',
              'phone': '0812345678',
              'address': 'Bandung',
              'avatarUrl': '',
              'nis': '24101001',
              'nisn': '0091234501',
              'gender': 'P',
              'classId': 'cls-1',
              'className': 'X IPA 1',
              'grade': 'X',
              'major': 'MIPA',
              'room': 'Ruang A-101',
              'academicYear': '2026/2027',
              'parentName': 'Budi Santoso',
              'parentPhone': '081290011001',
              'mobileAccountStatus': 'aktif',
              'faceEnrollmentStatus': 'terdaftar',
            },
          });
        }
        if (options.path == '/siswa/profile' && options.method == 'PATCH') {
          lastPatchBody = options.data as Map<String, dynamic>;
          return jsonResponse({
            'success': true,
            'data': {
              'id': 'stud-1',
              'profileId': 'prof-1',
              'name': 'Alya Putri Ramadhani',
              'email': 'alya@siswa.sipsi.sch.id',
              'phone': lastPatchBody?['phone'] ?? '',
              'address': lastPatchBody?['address'] ?? '',
              'avatarUrl': '',
              'nis': '24101001',
              'nisn': '0091234501',
              'gender': 'P',
              'classId': 'cls-1',
              'className': 'X IPA 1',
              'grade': 'X',
              'major': 'MIPA',
              'room': 'Ruang A-101',
              'academicYear': '2026/2027',
              'parentName': 'Budi Santoso',
              'parentPhone': '081290011001',
              'mobileAccountStatus': 'aktif',
              'faceEnrollmentStatus': 'terdaftar',
            },
          });
        }
        if (options.path == '/siswa/schedules') {
          return jsonResponse({
            'success': true,
            'data': {
              'todayDayName': 'Senin',
              'todayDate': '2026-11-30',
              'className': 'X IPA 1',
              'todaySchedules': [
                {
                  'id': 'sc-1',
                  'dayOfWeek': 1,
                  'dayName': 'Senin',
                  'startTime': '07:30',
                  'endTime': '09:00',
                  'room': 'Ruang A-101',
                  'className': 'X IPA 1',
                  'subjectId': 'sub-1',
                  'subjectCode': 'MAT-W',
                  'subjectName': 'Matematika Wajib',
                  'teacherName': 'Siti Rahmawati, S.Pd.',
                  'isToday': true,
                  'status': 'akan_datang',
                },
              ],
              'schedules': [
                {
                  'id': 'sc-1',
                  'dayOfWeek': 1,
                  'dayName': 'Senin',
                  'startTime': '07:30',
                  'endTime': '09:00',
                  'room': 'Ruang A-101',
                  'className': 'X IPA 1',
                  'subjectId': 'sub-1',
                  'subjectCode': 'MAT-W',
                  'subjectName': 'Matematika Wajib',
                  'teacherName': 'Siti Rahmawati, S.Pd.',
                  'isToday': true,
                  'status': 'akan_datang',
                },
              ],
            },
          });
        }
        if (options.path == '/siswa/attendance/history') {
          return jsonResponse({
            'success': true,
            'data': [
              {
                'id': 'rec-1',
                'sessionId': 'sess-1',
                'date': '2026-11-29',
                'startTime': '07:30',
                'endTime': '09:00',
                'sessionTime': '07:30 - 09:00',
                'subjectCode': 'MAT-W',
                'subjectName': 'Matematika Wajib',
                'teacherName': 'Siti Rahmawati, S.Pd.',
                'status': 'hadir',
                'checkInAt': '2026-11-29T00:32:00.000Z',
                'gpsDistanceMeters': 15.0,
                'verificationMethod': 'gps_wajah',
                'notes': 'Tepat waktu',
              },
            ],
            'meta': {'page': 1, 'limit': 15, 'total': 1, 'totalPages': 1},
          });
        }
        if (options.path == '/siswa/statistics') {
          return jsonResponse({
            'success': true,
            'data': {
              'totalRecords': 10,
              'hadir': 8,
              'terlambat': 1,
              'izin': 1,
              'sakit': 0,
              'alpa': 0,
              'attendancePercentage': 90.0,
              'monthly': [
                {
                  'month': '2026-11',
                  'label': 'Nov 2026',
                  'total': 10,
                  'hadir': 8,
                  'terlambat': 1,
                  'izin': 1,
                  'sakit': 0,
                  'alpa': 0,
                  'attendancePercentage': 90.0,
                },
              ],
            },
          });
        }
        if (options.path == '/siswa/notifications') {
          return jsonResponse({
            'success': true,
            'data': {
              'unreadCount': 1,
              'items': [
                {
                  'id': 'notif-1',
                  'title': 'Pengumuman Upacara Senin',
                  'message': 'Harap hadir pukul 06:45 WIB.',
                  'category': 'sistem',
                  'linkTo': '',
                  'isRead': false,
                  'createdAt': '2026-11-29T01:00:00.000Z',
                },
              ],
            },
          });
        }
        if (options.path == '/siswa/announcements') {
          return jsonResponse({
            'success': true,
            'data': [
              {
                'id': 'ann-1',
                'title': 'Jadwal PAS Ganjil SMAN 1 Bojonegara',
                'content': 'Penilaian Akhir Semester dimulai Senin pukul 07.30 WIB.',
                'priority': 'penting',
                'targetClassName': 'Seluruh Sekolah',
                'authorName': 'Drs. Hendra Wijaya',
                'authorRole': 'admin',
                'createdAt': '2026-12-06T01:00:00.000Z',
              },
            ],
          });
        }
        return jsonResponse({'success': true, 'data': {}});
      });

      final client = DioClient(tokenStorage: storage, dioOverride: dio);
      final siswaService = SiswaService(client: client);

      final profile = await siswaService.getProfile();
      expect(profile.nis, '24101001');
      expect(profile.academicYear, '2026/2027');

      final updated = await siswaService.updateProfile(
        phone: '081399990000',
        address: 'Jl. Pendidikan 12',
      );
      expect(updated.phone, '081399990000');
      expect(lastPatchBody?.containsKey('role'), isFalse);
      expect(lastPatchBody?.containsKey('nis'), isFalse);
      expect(lastPatchBody?.containsKey('classId'), isFalse);

      final sched = await siswaService.getSchedules();
      expect(sched.schedules.first.subjectName, 'Matematika Wajib');

      final hist = await siswaService.getAttendanceHistory(period: 'bulanan');
      expect(hist.items.first.teacherName, 'Siti Rahmawati, S.Pd.');

      final stats = await siswaService.getStatistics();
      expect(stats.attendancePercentage, 90.0);
      expect(stats.monthly.length, 1);

      final notifs = await siswaService.getNotifications();
      expect(notifs.unreadCount, 1);
      expect(notifs.items.first.title, 'Pengumuman Upacara Senin');
    });

    test('Cache lokal terisolasi per studentId dan dibersihkan saat logout',
        () async {
      final cache = LocalCache();
      await cache.saveSchedules('siswa-A', {'className': 'X IPA 1'});
      await cache.saveSchedules('siswa-B', {'className': 'XII IPA 2'});

      final a = await cache.readSchedules('siswa-A');
      final b = await cache.readSchedules('siswa-B');
      expect(a?['className'], 'X IPA 1');
      expect(b?['className'], 'XII IPA 2');

      await cache.clearAllStudentCaches();
      expect(await cache.readSchedules('siswa-A'), isNull);
      expect(await cache.readSchedules('siswa-B'), isNull);
    });
  });

  group('Widget UI SIPSI Student', () {
    testWidgets('LoginScreen memvalidasi form kosong dengan pesan Indonesia',
        (tester) async {
      final connectivity = FakeConnectivityService(online: true);
      addTearDown(connectivity.dispose);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            connectivityServiceProvider.overrideWithValue(connectivity),
          ],
          child: MaterialApp(
            theme: AppTheme.light,
            home: const LoginScreen(),
          ),
        ),
      );

      expect(find.text('SIPSI Student'), findsOneWidget);
      await tester.tap(find.byKey(const Key('login_submit_btn')));
      await tester.pump();

      expect(find.text('Email siswa wajib diisi.'), findsOneWidget);
      expect(find.text('Kata sandi wajib diisi.'), findsOneWidget);
    });

    testWidgets(
        'LoginScreen adaptif fitur HP: tampilkan tombol Sidik Jari bila didukung & sembunyikan bila tidak didukung',
        (tester) async {
      final connectivity = FakeConnectivityService(online: true);
      addTearDown(connectivity.dispose);

      // 1. HP punya sensor Sidik Jari & akun sudah tertaut -> tombol muncul
      final bioReady = FakeBiometricAuthService(
        enrollment: const BiometricEnrollmentData(
          email: 'alya@siswa.sipsi.sch.id',
          name: 'Alya Putri Ramadhani',
          refreshToken: 'rt-bio-1',
        ),
      );
      await tester.pumpWidget(
        ProviderScope(
          key: const ValueKey('scope_bio_ready'),
          overrides: [
            connectivityServiceProvider.overrideWithValue(connectivity),
            biometricAuthServiceProvider.overrideWithValue(bioReady),
          ],
          child: MaterialApp(
            theme: AppTheme.light,
            home: const LoginScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('login_biometric_card')), findsOneWidget);
      expect(find.text('Masuk dengan Sidik Jari'), findsOneWidget);

      // 2. HP tidak punya sensor biometrik -> tombol sidik jari tersembunyi otomatis
      final bioUnsupported = FakeBiometricAuthService(
        capability: const BiometricCapability.unavailable(),
      );
      await tester.pumpWidget(
        ProviderScope(
          key: const ValueKey('scope_bio_unsupported'),
          overrides: [
            connectivityServiceProvider.overrideWithValue(connectivity),
            biometricAuthServiceProvider.overrideWithValue(bioUnsupported),
          ],
          child: MaterialApp(
            theme: AppTheme.light,
            home: const LoginScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('login_biometric_card')), findsNothing);
      expect(
        find.byKey(const Key('login_enable_biometric_toggle')),
        findsNothing,
      );
      expect(
        find.byKey(const Key('login_biometric_enroll_hint')),
        findsNothing,
      );

      // 3. HP punya sensor sidik jari tapi belum daftar di Pengaturan HP -> tampilkan petunjuk Atur
      final bioNeedsEnroll = FakeBiometricAuthService(
        capability: const BiometricCapability(
          isSupported: true,
          canAuthenticate: false,
          needsEnrollment: true,
          hasFingerprint: true,
          hasFace: false,
          hasIris: false,
        ),
      );
      await tester.pumpWidget(
        ProviderScope(
          key: const ValueKey('scope_bio_needs_enroll'),
          overrides: [
            connectivityServiceProvider.overrideWithValue(connectivity),
            biometricAuthServiceProvider.overrideWithValue(bioNeedsEnroll),
          ],
          child: MaterialApp(
            theme: AppTheme.light,
            home: const LoginScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('login_biometric_card')), findsNothing);
      expect(
        find.byKey(const Key('login_biometric_enroll_hint')),
        findsOneWidget,
      );
    });

    testWidgets(
        'DashboardScreen, ScheduleScreen, StatisticsScreen, NotificationsScreen & ProfileScreen merender data API',
        (tester) async {
      final storage = InMemoryTokenStorage()..accessToken = 'siswa-jwt';
      final connectivity = FakeConnectivityService(online: true);
      addTearDown(connectivity.dispose);

      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'));
      dio.httpClientAdapter = MockHttpClientAdapter((options) async {
        if (options.path == '/siswa/dashboard') {
          return jsonResponse({
            'success': true,
            'data': {
              'student': {
                'id': 'stud-1',
                'profileId': 'prof-1',
                'name': 'Alya Putri Ramadhani',
                'email': 'alya@siswa.sipsi.sch.id',
                'avatarUrl': '',
                'nis': '24101001',
                'nisn': '0091234501',
                'classId': 'cls-1',
                'className': 'X IPA 1',
                'grade': 'X',
                'major': 'MIPA',
                'room': 'Ruang A-101',
                'academicYear': '2026/2027',
              },
              'unreadNotifications': 2,
              'todayDate': '2026-11-29',
              'todayDayName': 'Senin',
              'todayStatus': {
                'status': 'hadir',
                'label': 'Hadir (Matematika Wajib)',
                'activeSessionsCount': 0,
                'checkedInTodayCount': 1,
              },
              'summary': {
                'totalRecords': 10,
                'hadir': 9,
                'terlambat': 0,
                'izin': 1,
                'sakit': 0,
                'alpa': 0,
                'attendancePercentage': 90.0,
              },
              'todaySchedules': [],
              'activeSessions': [],
              'recentActivities': [],
            },
          });
        }
        if (options.path == '/siswa/schedules') {
          return jsonResponse({
            'success': true,
            'data': {
              'todayDayName': 'Senin',
              'todayDate': '2026-11-29',
              'className': 'X IPA 1',
              'todaySchedules': [],
              'schedules': [
                {
                  'id': 'sc-1',
                  'dayOfWeek': 1,
                  'dayName': 'Senin',
                  'startTime': '07:30',
                  'endTime': '09:00',
                  'room': 'Ruang A-101',
                  'className': 'X IPA 1',
                  'subjectId': 'sub-1',
                  'subjectCode': 'MAT-W',
                  'subjectName': 'Matematika Wajib',
                  'teacherName': 'Siti Rahmawati, S.Pd.',
                  'isToday': true,
                  'status': 'akan_datang',
                },
              ],
            },
          });
        }
        if (options.path == '/siswa/statistics') {
          return jsonResponse({
            'success': true,
            'data': {
              'totalRecords': 10,
              'hadir': 9,
              'terlambat': 0,
              'izin': 1,
              'sakit': 0,
              'alpa': 0,
              'attendancePercentage': 90.0,
              'monthly': [
                {
                  'month': '2026-11',
                  'label': 'Nov 2026',
                  'total': 10,
                  'hadir': 9,
                  'terlambat': 0,
                  'izin': 1,
                  'sakit': 0,
                  'alpa': 0,
                  'attendancePercentage': 90.0,
                },
              ],
            },
          });
        }
        if (options.path == '/siswa/notifications') {
          return jsonResponse({
            'success': true,
            'data': {
              'unreadCount': 1,
              'items': [
                {
                  'id': 'notif-1',
                  'title': 'Jadwal Ujian Semester',
                  'message': 'Ujian dimulai tanggal 7 Desember.',
                  'category': 'jadwal',
                  'linkTo': '/schedule',
                  'isRead': false,
                  'createdAt': '2026-11-29T01:00:00.000Z',
                },
              ],
            },
          });
        }
        if (options.path == '/siswa/me') {
          return jsonResponse({
            'success': true,
            'data': {
              'id': 'stud-1',
              'profileId': 'prof-1',
              'name': 'Alya Putri Ramadhani',
              'email': 'alya@siswa.sipsi.sch.id',
              'phone': '0812-3456-7890',
              'address': 'Bandung',
              'avatarUrl': '',
              'nis': '24101001',
              'nisn': '0091234501',
              'gender': 'P',
              'classId': 'cls-1',
              'className': 'X IPA 1',
              'grade': 'X',
              'major': 'MIPA',
              'room': 'Ruang A-101',
              'academicYear': '2026/2027',
              'parentName': 'Budi Santoso',
              'parentPhone': '0812-9001-1001',
              'mobileAccountStatus': 'aktif',
              'faceEnrollmentStatus': 'belum_daftar',
            },
          });
        }
        if (options.path == '/siswa/leave-requests') {
          return jsonResponse({
            'success': true,
            'data': [
              {
                'id': 'leave-1',
                'studentId': 'stud-1',
                'studentName': 'Alya Putri Ramadhani',
                'studentNis': '24101001',
                'classId': 'cls-1',
                'className': 'X IPA 1',
                'type': 'sakit',
                'date': '2026-12-03',
                'reason': 'Demam ringan dan istirahat di rumah.',
                'attachmentUrl': '',
                'status': 'disetujui',
                'reviewedByName': 'Siti Rahmawati, S.Pd.',
                'reviewNotes': 'Semoga lekas sembuh.',
                'syncedSessionCount': 1,
                'createdAt': '2026-12-03T01:00:00.000Z',
              },
            ],
          });
        }
        if (options.path == '/siswa/announcements') {
          return jsonResponse({
            'success': true,
            'data': [
              {
                'id': 'ann-1',
                'title': 'Jadwal PAS Ganjil SMAN 1 Bojonegara',
                'content': 'Harap membawa kartu ujian dan datang tepat waktu.',
                'priority': 'penting',
                'targetClassName': 'Seluruh Sekolah',
                'authorName': 'Admin Sekolah',
                'authorRole': 'admin',
                'createdAt': '2026-12-06T01:00:00.000Z',
              },
            ],
          });
        }
        return jsonResponse({'success': true, 'data': {}});
      });

      final client = DioClient(tokenStorage: storage, dioOverride: dio);
      final siswaService = SiswaService(client: client);
      final overrides = [
        tokenStorageProvider.overrideWithValue(storage),
        connectivityServiceProvider.overrideWithValue(connectivity),
        siswaServiceProvider.overrideWithValue(siswaService),
      ];

      // 1. DashboardScreen
      await tester.pumpWidget(
        ProviderScope(
          overrides: overrides,
          child: MaterialApp(theme: AppTheme.light, home: const DashboardScreen()),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Alya Putri Ramadhani'), findsOneWidget);
      expect(find.text('Kelas X IPA 1'), findsOneWidget);
      expect(find.text('90%'), findsOneWidget);

      // 2. ScheduleScreen
      await tester.pumpWidget(
        ProviderScope(
          overrides: overrides,
          child: MaterialApp(theme: AppTheme.light, home: const ScheduleScreen()),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Matematika Wajib'), findsOneWidget);
      expect(find.text('Siti Rahmawati, S.Pd.'), findsOneWidget);

      // 3. StatisticsScreen
      await tester.pumpWidget(
        ProviderScope(
          overrides: overrides,
          child:
              MaterialApp(theme: AppTheme.light, home: const StatisticsScreen()),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Persentase Kehadiran'), findsOneWidget);
      expect(find.text('Nov 2026'), findsWidgets);

      // 4. NotificationsScreen
      await tester.pumpWidget(
        ProviderScope(
          overrides: overrides,
          child: MaterialApp(
            theme: AppTheme.light,
            home: const NotificationsScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Jadwal Ujian Semester'), findsOneWidget);

      // 5. ProfileScreen
      await tester.pumpWidget(
        ProviderScope(
          overrides: overrides,
          child: MaterialApp(theme: AppTheme.light, home: const ProfileScreen()),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('24101001'), findsOneWidget);
      expect(find.text('0091234501'), findsOneWidget);

      // 6. LeaveRequestsScreen
      await tester.pumpWidget(
        ProviderScope(
          overrides: overrides,
          child: MaterialApp(
            theme: AppTheme.light,
            home: const LeaveRequestsScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Pengajuan Sakit'), findsOneWidget);
      expect(find.text('Demam ringan dan istirahat di rumah.'), findsOneWidget);
    });
  });
}
