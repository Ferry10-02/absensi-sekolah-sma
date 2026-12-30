import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sipsi_student/core/network/api_exception.dart';
import 'package:sipsi_student/core/network/dio_client.dart';
import 'package:sipsi_student/providers/auth_provider.dart';
import 'package:sipsi_student/providers/core_providers.dart';
import 'package:sipsi_student/services/auth_service.dart';
import 'test_helpers.dart';

void main() {
  group('Authentication SIPSI Student', () {
    test('Login siswa benar menyimpan Bearer token & verifikasi /auth/me',
        () async {
      final storage = InMemoryTokenStorage();
      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'));
      final adapter = MockHttpClientAdapter((options) async {
        if (options.path == '/auth/login') {
          return jsonResponse({
            'success': true,
            'data': {
              'user': {
                'id': 'prof-siswa-1',
                'email': 'alya@siswa.sipsi.sch.id',
                'name': 'Alya Putri Ramadhani',
                'role': 'siswa',
                'isActive': true,
                'studentId': 'stud-1',
                'studentClassId': 'cls-1',
              },
              'accessToken': 'valid-siswa-token',
              'refreshToken': 'valid-siswa-refresh',
              'expiresIn': 3600,
            },
          });
        }
        if (options.path == '/auth/me') {
          expect(
            options.headers['Authorization'],
            'Bearer valid-siswa-token',
          );
          return jsonResponse({
            'success': true,
            'data': {
              'id': 'prof-siswa-1',
              'email': 'alya@siswa.sipsi.sch.id',
              'name': 'Alya Putri Ramadhani',
              'role': 'siswa',
              'isActive': true,
              'studentId': 'stud-1',
              'studentClassId': 'cls-1',
            },
          });
        }
        return jsonResponse({'success': false}, statusCode: 404);
      });
      dio.httpClientAdapter = adapter;

      final client = DioClient(tokenStorage: storage, dioOverride: dio);
      final authService = AuthService(client: client, tokenStorage: storage);

      final user = await authService.login(
        email: 'alya@siswa.sipsi.sch.id',
        password: 'Password123',
      );

      expect(user.role, 'siswa');
      expect(user.studentId, 'stud-1');
      expect(storage.accessToken, 'valid-siswa-token');
      expect(storage.refreshToken, 'valid-siswa-refresh');
    });

    test('Password salah melempar ApiException 401 dan tidak menyimpan token',
        () async {
      final storage = InMemoryTokenStorage();
      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'));
      dio.httpClientAdapter = MockHttpClientAdapter((options) async {
        return jsonResponse(
          {
            'success': false,
            'message': 'Email atau kata sandi tidak valid. Silakan coba lagi.',
          },
          statusCode: 401,
        );
      });

      final client = DioClient(tokenStorage: storage, dioOverride: dio);
      final authService = AuthService(client: client, tokenStorage: storage);

      await expectLater(
        () => authService.login(
          email: 'alya@siswa.sipsi.sch.id',
          password: 'SalahPassword',
        ),
        throwsA(
          isA<ApiException>()
              .having((e) => e.statusCode, 'statusCode', 401)
              .having((e) => e.message, 'message', contains('tidak valid')),
        ),
      );
      expect(storage.accessToken, isNull);
    });

    test('Login akun Guru ditolak dan token tidak tersimpan', () async {
      final storage = InMemoryTokenStorage();
      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'));
      dio.httpClientAdapter = MockHttpClientAdapter((options) async {
        return jsonResponse({
          'success': true,
          'data': {
            'user': {
              'id': 'prof-guru-1',
              'email': 'guru@sipsi.sch.id',
              'name': 'Siti Rahmawati, S.Pd.',
              'role': 'guru',
              'isActive': true,
            },
            'accessToken': 'guru-token',
            'refreshToken': 'guru-refresh',
            'expiresIn': 3600,
          },
        });
      });

      final client = DioClient(tokenStorage: storage, dioOverride: dio);
      final authService = AuthService(client: client, tokenStorage: storage);

      await expectLater(
        () => authService.login(
          email: 'guru@sipsi.sch.id',
          password: 'Password123',
        ),
        throwsA(
          isA<ApiException>()
              .having((e) => e.statusCode, 'statusCode', 403)
              .having((e) => e.message, 'message', contains('Guru')),
        ),
      );
      expect(storage.accessToken, isNull);
    });

    test('Login akun Admin ditolak dan token tidak tersimpan', () async {
      final storage = InMemoryTokenStorage();
      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'));
      dio.httpClientAdapter = MockHttpClientAdapter((options) async {
        return jsonResponse({
          'success': true,
          'data': {
            'user': {
              'id': 'prof-admin-1',
              'email': 'admin@sipsi.sch.id',
              'name': 'Drs. Hendra Wijaya',
              'role': 'admin',
              'isActive': true,
            },
            'accessToken': 'admin-token',
            'refreshToken': 'admin-refresh',
            'expiresIn': 3600,
          },
        });
      });

      final client = DioClient(tokenStorage: storage, dioOverride: dio);
      final authService = AuthService(client: client, tokenStorage: storage);

      await expectLater(
        () => authService.login(
          email: 'admin@sipsi.sch.id',
          password: 'Password123',
        ),
        throwsA(
          isA<ApiException>()
              .having((e) => e.statusCode, 'statusCode', 403)
              .having((e) => e.message, 'message', contains('Admin')),
        ),
      );
      expect(storage.accessToken, isNull);
    });

    test(
        'Token kedaluwarsa: auto-refresh berhasil mengulang request dengan token baru',
        () async {
      final storage = InMemoryTokenStorage()
        ..accessToken = 'expired-token'
        ..refreshToken = 'valid-refresh-token';
      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'));

      dio.httpClientAdapter = MockHttpClientAdapter((options) async {
        if (options.path == '/auth/refresh') {
          return jsonResponse({
            'success': true,
            'data': {
              'user': {
                'id': 'prof-siswa-1',
                'email': 'alya@siswa.sipsi.sch.id',
                'name': 'Alya Putri',
                'role': 'siswa',
                'isActive': true,
              },
              'accessToken': 'fresh-siswa-token',
              'refreshToken': 'fresh-refresh-token',
              'expiresIn': 3600,
            },
          });
        }
        if (options.path == '/auth/me') {
          if (options.headers['Authorization'] == 'Bearer expired-token') {
            return jsonResponse(
              {'success': false, 'message': 'Token kedaluwarsa'},
              statusCode: 401,
            );
          }
          return jsonResponse({
            'success': true,
            'data': {
              'id': 'prof-siswa-1',
              'email': 'alya@siswa.sipsi.sch.id',
              'name': 'Alya Putri',
              'role': 'siswa',
              'isActive': true,
              'studentId': 'stud-1',
            },
          });
        }
        return jsonResponse({'success': false}, statusCode: 404);
      });

      final client = DioClient(tokenStorage: storage, dioOverride: dio);
      final authService = AuthService(client: client, tokenStorage: storage);

      final user = await authService.fetchCurrentUser();
      expect(user.id, 'prof-siswa-1');
      expect(storage.accessToken, 'fresh-siswa-token');
      expect(storage.refreshToken, 'fresh-refresh-token');
    });

    test(
        'Token & refresh kedaluwarsa: menghapus token dan memicu onSessionExpired',
        () async {
      final storage = InMemoryTokenStorage()
        ..accessToken = 'expired-token'
        ..refreshToken = 'expired-refresh';
      String? expiredNotice;

      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'));
      dio.httpClientAdapter = MockHttpClientAdapter((options) async {
        return jsonResponse(
          {'success': false, 'message': 'Sesi berakhir'},
          statusCode: 401,
        );
      });

      final client = DioClient(
        tokenStorage: storage,
        dioOverride: dio,
        onSessionExpired: (reason) => expiredNotice = reason,
      );
      final authService = AuthService(client: client, tokenStorage: storage);

      final restored = await authService.restoreSession();
      expect(restored, isNull);
      expect(storage.accessToken, isNull);
      expect(expiredNotice, isNotNull);
    });

    test('Logout memanggil POST /auth/logout dan menghapus token lokal',
        () async {
      final storage = InMemoryTokenStorage()
        ..accessToken = 'valid-token'
        ..refreshToken = 'valid-refresh';
      var logoutCalled = false;

      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'));
      dio.httpClientAdapter = MockHttpClientAdapter((options) async {
        if (options.path == '/auth/logout') {
          logoutCalled = true;
          return jsonResponse({
            'success': true,
            'data': {'loggedOut': true},
          });
        }
        return jsonResponse({'success': false}, statusCode: 404);
      });

      final client = DioClient(tokenStorage: storage, dioOverride: dio);
      final authService = AuthService(client: client, tokenStorage: storage);

      await authService.logout();
      expect(logoutCalled, isTrue);
      expect(storage.accessToken, isNull);
      expect(storage.refreshToken, isNull);
    });

    test(
        'Akses cepat Sidik Jari: login -> aktifkan biometrik -> logout -> login sidik jari memutar refresh token tanpa password',
        () async {
      SharedPreferences.setMockInitialValues({});
      final storage = InMemoryTokenStorage();
      final connectivity = FakeConnectivityService(online: true);
      final bioService = FakeBiometricAuthService();

      var refreshCounter = 0;
      final dio = Dio(BaseOptions(baseUrl: 'http://localhost:4000/api'));
      dio.httpClientAdapter = MockHttpClientAdapter((options) async {
        if (options.path == '/auth/login') {
          return jsonResponse({
            'success': true,
            'data': {
              'user': {
                'id': 'prof-siswa-1',
                'email': 'alya@siswa.sipsi.sch.id',
                'name': 'Alya Putri Ramadhani',
                'role': 'siswa',
                'isActive': true,
                'studentId': 'stud-1',
                'studentClassId': 'cls-1',
              },
              'accessToken': 'token-v1',
              'refreshToken': 'rt-v1',
              'expiresIn': 3600,
            },
          });
        }
        if (options.path == '/auth/refresh') {
          refreshCounter += 1;
          final body = options.data as Map<String, dynamic>;
          expect(body['refreshToken'], 'rt-v1');
          return jsonResponse({
            'success': true,
            'data': {
              'user': {
                'id': 'prof-siswa-1',
                'email': 'alya@siswa.sipsi.sch.id',
                'name': 'Alya Putri Ramadhani',
                'role': 'siswa',
                'isActive': true,
                'studentId': 'stud-1',
                'studentClassId': 'cls-1',
              },
              'accessToken': 'token-v2',
              'refreshToken': 'rt-v2',
              'expiresIn': 3600,
            },
          });
        }
        if (options.path == '/auth/me') {
          return jsonResponse({
            'success': true,
            'data': {
              'id': 'prof-siswa-1',
              'email': 'alya@siswa.sipsi.sch.id',
              'name': 'Alya Putri Ramadhani',
              'role': 'siswa',
              'isActive': true,
              'studentId': 'stud-1',
              'studentClassId': 'cls-1',
            },
          });
        }
        if (options.path == '/auth/logout') {
          return jsonResponse({
            'success': true,
            'data': {'loggedOut': true},
          });
        }
        return jsonResponse({'success': false}, statusCode: 404);
      });

      final client = DioClient(tokenStorage: storage, dioOverride: dio);
      final authService = AuthService(client: client, tokenStorage: storage);
      final container = ProviderContainer(
        overrides: [
          tokenStorageProvider.overrideWithValue(storage),
          connectivityServiceProvider.overrideWithValue(connectivity),
          biometricAuthServiceProvider.overrideWithValue(bioService),
          authServiceProvider.overrideWithValue(authService),
        ],
      );
      addTearDown(() {
        container.dispose();
        connectivity.dispose();
      });

      // 1. Login manual pertama dengan opsi aktifkan akses cepat sidik jari
      final loggedIn = await container.read(authProvider.notifier).login(
            email: 'alya@siswa.sipsi.sch.id',
            password: 'Password123',
            enableBiometricQuickLogin: true,
          );
      expect(loggedIn, isTrue);
      expect(bioService.enrollment?.refreshToken, 'rt-v1');

      // 2. Logout: token sesi aktif dihapus, tetapi brankas biometrik tetap tersinkron
      await container.read(authProvider.notifier).logout();
      expect(container.read(authProvider).status, AuthStatus.unauthenticated);
      expect(storage.accessToken, isNull);
      expect(bioService.enrollment?.refreshToken, 'rt-v1');

      // 3. Login cepat dengan Sidik Jari -> memanggil /auth/refresh & merotasi token
      final bioOk =
          await container.read(authProvider.notifier).loginWithBiometrics();
      expect(bioOk, isTrue);
      expect(bioService.authenticateCalls, 1);
      expect(refreshCounter, 1);
      expect(container.read(authProvider).status, AuthStatus.authenticated);
      expect(storage.accessToken, 'token-v2');
      expect(bioService.enrollment?.refreshToken, 'rt-v2');
    });
  });
}
