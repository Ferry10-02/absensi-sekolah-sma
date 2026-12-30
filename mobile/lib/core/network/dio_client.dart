import 'dart:async';

import 'package:dio/dio.dart';

import '../config/app_config.dart';
import '../../services/token_storage_service.dart';
import 'api_exception.dart';

typedef SessionExpiredCallback = void Function(String reason);

/// HTTP Client berbasis Dio dengan Bearer Token & auto-refresh token pada 401.
///
/// Keamanan:
/// - Tidak pernah mencetak token atau koordinat GPS ke log produksi.
/// - Mencegah refresh paralel berulang menggunakan Completer tunggal.
class DioClient {
  DioClient({
    required this._tokenStorage,
    String? baseUrl,
    this._onSessionExpired,
    Dio? dioOverride,
  }) : _fallbackBaseUrls = (dioOverride != null || baseUrl != null)
           ? const []
           : AppConfig.fallbackApiBaseUrls,
       dio =
           dioOverride ??
           Dio(
             BaseOptions(
               baseUrl: baseUrl ?? AppConfig.apiBaseUrl,
               connectTimeout: AppConfig.connectTimeout,
               receiveTimeout: AppConfig.receiveTimeout,
               sendTimeout: AppConfig.sendTimeout,
               headers: const {
                 'Content-Type': 'application/json',
                 'Accept': 'application/json',
               },
             ),
           ) {
    _attachInterceptors();
  }

  final Dio dio;
  final TokenStorageService _tokenStorage;
  final SessionExpiredCallback? _onSessionExpired;
  final List<String> _fallbackBaseUrls;
  Completer<String?>? _refreshCompleter;

  void _attachInterceptors() {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final skipAuth = options.extra['skipAuth'] == true;
          if (!skipAuth) {
            final accessToken = await _tokenStorage.getAccessToken();
            if (accessToken != null && accessToken.isNotEmpty) {
              options.headers['Authorization'] = 'Bearer $accessToken';
            }
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          final status = err.response?.statusCode;
          final requestOptions = err.requestOptions;

          // Auto-fallback antar jalur koneksi (USB adb reverse <-> Wi-Fi lokal)
          final isConnectionFailure =
              err.response == null &&
              (err.type == DioExceptionType.connectionError ||
                  err.type == DioExceptionType.connectionTimeout ||
                  err.type == DioExceptionType.unknown);
          if (isConnectionFailure &&
              _fallbackBaseUrls.length > 1 &&
              requestOptions.extra['fallbackTried'] != true) {
            final currentBase = requestOptions.baseUrl;
            final alternatives = _fallbackBaseUrls
                .where((url) => url != currentBase)
                .toList();
            for (final altBaseUrl in alternatives) {
              final retryOptions = requestOptions.copyWith(
                baseUrl: altBaseUrl,
                extra: {...requestOptions.extra, 'fallbackTried': true},
              );
              try {
                final response = await dio.fetch<dynamic>(retryOptions);
                dio.options.baseUrl = altBaseUrl;
                handler.resolve(response);
                return;
              } on DioException catch (altErr) {
                if (altErr.response != null) {
                  dio.options.baseUrl = altBaseUrl;
                  handler.next(altErr);
                  return;
                }
              }
            }
          }

          final alreadyRetried = requestOptions.extra['retried'] == true;
          final skipRefresh =
              requestOptions.extra['skipAuth'] == true ||
              requestOptions.path.contains('/auth/login') ||
              requestOptions.path.contains('/auth/refresh') ||
              requestOptions.path.contains('/auth/logout');

          if (status == 401 && !alreadyRetried && !skipRefresh) {
            final newAccessToken = await _tryRefreshToken();
            if (newAccessToken != null && newAccessToken.isNotEmpty) {
              final retryOptions = requestOptions;
              retryOptions.headers['Authorization'] = 'Bearer $newAccessToken';
              retryOptions.extra['retried'] = true;
              try {
                final response = await dio.fetch<dynamic>(retryOptions);
                handler.resolve(response);
                return;
              } on DioException catch (retryErr) {
                handler.next(retryErr);
                return;
              }
            } else {
              await _tokenStorage.clearTokens();
              _onSessionExpired?.call(
                'Sesi login Anda telah kedaluwarsa. Silakan masuk kembali.',
              );
            }
          }
          handler.next(err);
        },
      ),
    );
  }

  Future<String?> _tryRefreshToken() async {
    if (_refreshCompleter != null) {
      return _refreshCompleter!.future;
    }

    final completer = Completer<String?>();
    _refreshCompleter = completer;

    try {
      final refreshToken = await _tokenStorage.getRefreshToken();
      if (refreshToken == null || refreshToken.isEmpty) {
        completer.complete(null);
        return null;
      }

      final refreshDio = Dio(
        BaseOptions(
          baseUrl: dio.options.baseUrl,
          connectTimeout: AppConfig.connectTimeout,
          receiveTimeout: AppConfig.receiveTimeout,
          headers: const {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
        ),
      );
      refreshDio.httpClientAdapter = dio.httpClientAdapter;

      final res = await refreshDio.post<Map<String, dynamic>>(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
      );

      final body = res.data;
      final data = body?['data'] as Map<String, dynamic>?;
      final user = data?['user'] as Map<String, dynamic>?;
      final role = user?['role'] as String?;
      final nextAccess = data?['accessToken'] as String?;
      final nextRefresh = data?['refreshToken'] as String?;

      if (role != 'siswa' || nextAccess == null || nextAccess.isEmpty) {
        completer.complete(null);
        return null;
      }

      await _tokenStorage.saveTokens(
        accessToken: nextAccess,
        refreshToken: nextRefresh ?? refreshToken,
      );
      completer.complete(nextAccess);
      return nextAccess;
    } catch (_) {
      completer.complete(null);
      return null;
    } finally {
      _refreshCompleter = null;
    }
  }

  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, dynamic>? queryParameters,
    bool skipAuth = false,
  }) async {
    try {
      final response = await dio.get<Map<String, dynamic>>(
        path,
        queryParameters: queryParameters,
        options: Options(extra: {'skipAuth': skipAuth}),
      );
      return response.data ?? <String, dynamic>{};
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  Future<Map<String, dynamic>> post(
    String path, {
    Object? data,
    bool skipAuth = false,
  }) async {
    try {
      final response = await dio.post<Map<String, dynamic>>(
        path,
        data: data,
        options: Options(extra: {'skipAuth': skipAuth}),
      );
      return response.data ?? <String, dynamic>{};
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }

  Future<Map<String, dynamic>> patch(String path, {Object? data}) async {
    try {
      final response = await dio.patch<Map<String, dynamic>>(path, data: data);
      return response.data ?? <String, dynamic>{};
    } on DioException catch (e) {
      throw ApiException.fromDioException(e);
    }
  }
}
