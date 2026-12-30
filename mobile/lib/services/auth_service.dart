import '../core/network/api_exception.dart';
import '../core/network/dio_client.dart';
import '../models/auth_models.dart';
import 'token_storage_service.dart';

/// Layanan autentikasi SIPSI Student melalui Backend Express.js.
///
/// Ketentuan keamanan wajib:
/// 1. Menggunakan Bearer Token yang disimpan di FlutterSecureStorage.
/// 2. Memverifikasi identitas dengan `GET /api/auth/me`.
/// 3. Hanya role `siswa` yang diperbolehkan masuk; akun `admin` & `guru` ditolak
///    sekaligus token langsung dibersihkan.
class AuthService {
  AuthService({
    required this.client,
    required this.tokenStorage,
  });

  final DioClient client;
  final TokenStorageService tokenStorage;

  Future<AuthUser> login({
    required String email,
    required String password,
  }) async {
    final res = await client.post(
      '/auth/login',
      data: {
        'email': email.trim().toLowerCase(),
        'password': password,
      },
      skipAuth: true,
    );

    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    final loginRes = LoginResponse.fromJson(data);

    // Tolak role selain siswa sebelum menyimpan sesi
    if (!loginRes.user.isStudent) {
      await tokenStorage.clearTokens();
      final roleLabel =
          loginRes.user.role == 'admin' ? 'Admin' : 'Guru';
      throw ApiException(
        statusCode: 403,
        code: 'ROLE_NOT_ALLOWED',
        message:
            'Akun $roleLabel tidak dapat masuk ke aplikasi SIPSI Student. Silakan gunakan Website Portal SIPSI.',
      );
    }

    if (loginRes.accessToken.isEmpty) {
      throw const ApiException(
        statusCode: 401,
        message: 'Token autentikasi tidak diterima dari server.',
      );
    }

    await tokenStorage.saveTokens(
      accessToken: loginRes.accessToken,
      refreshToken: loginRes.refreshToken,
    );

    // Verifikasi ulang identitas & status akun aktual melalui GET /api/auth/me
    final verifiedUser = await fetchCurrentUser();
    if (!verifiedUser.isStudent) {
      await tokenStorage.clearTokens();
      throw const ApiException(
        statusCode: 403,
        code: 'ROLE_NOT_ALLOWED',
        message:
            'Aplikasi ini khusus untuk akun siswa. Silakan gunakan Website Portal SIPSI.',
      );
    }
    return verifiedUser;
  }

  /// Login cepat menggunakan refresh token terenkripsi (setelah verifikasi biometrik HP).
  Future<AuthUser> loginWithRefreshToken(String refreshToken) async {
    final res = await client.post(
      '/auth/refresh',
      data: {'refreshToken': refreshToken},
      skipAuth: true,
    );

    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    final loginRes = LoginResponse.fromJson(data);

    if (!loginRes.user.isStudent) {
      await tokenStorage.clearTokens();
      final roleLabel =
          loginRes.user.role == 'admin' ? 'Admin' : 'Guru';
      throw ApiException(
        statusCode: 403,
        code: 'ROLE_NOT_ALLOWED',
        message:
            'Akun $roleLabel tidak dapat masuk ke aplikasi SIPSI Student. Silakan gunakan Website Portal SIPSI.',
      );
    }

    if (loginRes.accessToken.isEmpty) {
      throw const ApiException(
        statusCode: 401,
        message: 'Sesi biometrik tidak valid. Silakan masuk dengan kata sandi.',
      );
    }

    await tokenStorage.saveTokens(
      accessToken: loginRes.accessToken,
      refreshToken: loginRes.refreshToken,
    );

    final verifiedUser = await fetchCurrentUser();
    if (!verifiedUser.isStudent || !verifiedUser.isActive) {
      await tokenStorage.clearTokens();
      throw const ApiException(
        statusCode: 403,
        code: 'ROLE_NOT_ALLOWED',
        message:
            'Akun siswa tidak aktif atau tidak memiliki izin masuk ke SIPSI Student.',
      );
    }
    return verifiedUser;
  }

  Future<AuthUser> fetchCurrentUser() async {
    final res = await client.get('/auth/me');
    final data = (res['data'] as Map<String, dynamic>?) ?? const {};
    return AuthUser.fromJson(data);
  }

  Future<AuthUser?> restoreSession() async {
    final token = await tokenStorage.getAccessToken();
    if (token == null || token.isEmpty) return null;

    try {
      final user = await fetchCurrentUser();
      if (!user.isStudent || !user.isActive) {
        await tokenStorage.clearTokens();
        return null;
      }
      return user;
    } on ApiException catch (e) {
      if (e.isOffline) {
        // Biarkan caller menangani mode offline / retry tanpa menghapus token valid
        rethrow;
      }
      await tokenStorage.clearTokens();
      return null;
    }
  }

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    await client.post(
      '/auth/change-password',
      data: {
        'currentPassword': currentPassword,
        'newPassword': newPassword,
      },
    );
  }

  Future<void> logout() async {
    try {
      await client.post('/auth/logout');
    } catch (_) {
      // Tetap lanjutkan pembersihan token lokal meskipun jaringan terputus.
    } finally {
      await tokenStorage.clearTokens();
    }
  }
}
