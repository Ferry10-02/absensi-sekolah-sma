import 'package:dio/dio.dart';

/// Exception terstandarisasi untuk seluruh komunikasi API SIPSI.
class ApiException implements Exception {
  const ApiException({
    required this.message,
    this.statusCode,
    this.code,
    this.details,
    this.isOffline = false,
  });

  final String message;
  final int? statusCode;
  final String? code;
  final Map<String, dynamic>? details;
  final bool isOffline;

  bool get isUnauthorized => statusCode == 401;
  bool get isForbidden => statusCode == 403;
  bool get isNotFound => statusCode == 404;
  bool get isConflict => statusCode == 409;
  bool get isRateLimited => statusCode == 429;
  bool get isServerError => (statusCode ?? 0) >= 500;

  factory ApiException.fromDioException(DioException err) {
    if (err.type == DioExceptionType.connectionError ||
        err.type == DioExceptionType.unknown) {
      return const ApiException(
        message:
            'Tidak dapat terhubung ke server SIPSI. Periksa koneksi internet Anda.',
        code: 'NETWORK_ERROR',
        isOffline: true,
      );
    }

    if (err.type == DioExceptionType.connectionTimeout ||
        err.type == DioExceptionType.receiveTimeout ||
        err.type == DioExceptionType.sendTimeout) {
      return const ApiException(
        message:
            'Koneksi ke server SIPSI melebihi batas waktu. Silakan coba lagi.',
        code: 'TIMEOUT',
        isOffline: true,
      );
    }

    final statusCode = err.response?.statusCode;
    final body = err.response?.data;

    String? serverMessage;
    String? serverCode;
    Map<String, dynamic>? details;

    if (body is Map<String, dynamic>) {
      final rawMsg = body['message'];
      if (rawMsg is String && rawMsg.trim().isNotEmpty) {
        serverMessage = rawMsg.trim();
      }
      final errObj = body['error'];
      if (errObj is Map<String, dynamic>) {
        if (serverMessage == null && errObj['message'] is String) {
          serverMessage = (errObj['message'] as String).trim();
        }
        if (errObj['code'] is String) {
          serverCode = errObj['code'] as String;
        }
        if (errObj['details'] is Map<String, dynamic>) {
          details = errObj['details'] as Map<String, dynamic>;
        }
      }
    }

    final fallbackMessage = switch (statusCode) {
      400 => 'Permintaan tidak valid. Periksa kembali data yang dikirim.',
      401 => 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.',
      403 => 'Akses ditolak. Aplikasi ini khusus untuk akun siswa SIPSI.',
      404 => 'Data yang diminta tidak ditemukan di server.',
      409 => 'Data sudah tercatat sebelumnya atau terjadi konflik status.',
      422 => 'Validasi data gagal. Pastikan seluruh kolom sudah benar.',
      429 => 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.',
      500 || 502 || 503 => 'Terjadi gangguan pada server SIPSI. Coba lagi beberapa saat.',
      _ => 'Terjadi kesalahan komunikasi dengan server.',
    };

    return ApiException(
      message: serverMessage ?? fallbackMessage,
      statusCode: statusCode,
      code: serverCode,
      details: details,
    );
  }

  @override
  String toString() => message;
}
