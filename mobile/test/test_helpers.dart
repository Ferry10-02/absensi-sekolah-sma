import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:sipsi_student/core/network/connectivity_service.dart';
import 'package:sipsi_student/services/biometric_auth_service.dart';
import 'package:sipsi_student/services/location_service.dart';
import 'package:sipsi_student/services/token_storage_service.dart';

class InMemoryTokenStorage implements TokenStorageService {
  String? accessToken;
  String? refreshToken;

  @override
  Future<void> clearTokens() async {
    accessToken = null;
    refreshToken = null;
  }

  @override
  Future<String?> getAccessToken() async => accessToken;

  @override
  Future<String?> getRefreshToken() async => refreshToken;

  @override
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
  }
}

class FakeConnectivityService implements ConnectivityService {
  FakeConnectivityService({this.online = true});

  bool online;
  final _controller = StreamController<bool>.broadcast();

  void setOnline(bool value) {
    online = value;
    _controller.add(value);
  }

  @override
  Future<bool> hasConnection() async => online;

  @override
  Stream<bool> get onStatusChanged => _controller.stream;

  void dispose() => _controller.close();
}

class FakeLocationService implements LocationService {
  FakeLocationService({this.point, this.error});

  StudentLocationPoint? point;
  LocationServiceException? error;
  int callCount = 0;

  @override
  Future<StudentLocationPoint> getCurrentLocationForCheckIn() async {
    callCount += 1;
    if (error != null) throw error!;
    return point ??
        const StudentLocationPoint(
          latitude: -6.917464,
          longitude: 107.619123,
          accuracyMeters: 8.5,
          isMocked: false,
        );
  }

  @override
  Future<void> openAppSettings() async {}

  @override
  Future<void> openLocationSettings() async {}
}

class FakeBiometricAuthService implements BiometricAuthService {
  FakeBiometricAuthService({
    this.capability = const BiometricCapability(
      isSupported: true,
      canAuthenticate: true,
      needsEnrollment: false,
      hasFingerprint: true,
      hasFace: false,
      hasIris: false,
    ),
    this.authResult = const BiometricAuthResult(
      authenticated: true,
      code: 'SUCCESS',
      message: 'Verifikasi sidik jari berhasil.',
    ),
    this.enrollment,
  });

  BiometricCapability capability;
  BiometricAuthResult authResult;
  BiometricEnrollmentData? enrollment;
  int authenticateCalls = 0;
  int openSettingsCalls = 0;

  @override
  Future<BiometricCapability> getCapabilities() async => capability;

  @override
  Future<BiometricAuthResult> authenticate({
    required String title,
    required String subtitle,
    String negativeButtonText = 'Gunakan Kata Sandi',
  }) async {
    authenticateCalls += 1;
    return authResult;
  }

  @override
  Future<bool> openBiometricSettings() async {
    openSettingsCalls += 1;
    return true;
  }

  @override
  Future<BiometricEnrollmentData?> getEnrollment() async => enrollment;

  @override
  Future<void> saveEnrollment({
    required String email,
    required String name,
    required String refreshToken,
  }) async {
    enrollment = BiometricEnrollmentData(
      email: email.trim().toLowerCase(),
      name: name.trim(),
      refreshToken: refreshToken,
    );
  }

  @override
  Future<void> updateRefreshTokenIfEnrolled({
    required String email,
    required String refreshToken,
  }) async {
    if (enrollment == null) return;
    if (enrollment!.email.trim().toLowerCase() != email.trim().toLowerCase()) {
      return;
    }
    enrollment = BiometricEnrollmentData(
      email: enrollment!.email,
      name: enrollment!.name,
      refreshToken: refreshToken,
    );
  }

  @override
  Future<void> clearEnrollment() async {
    enrollment = null;
  }
}

typedef MockHttpHandler = Future<ResponseBody> Function(RequestOptions options);

class MockHttpClientAdapter implements HttpClientAdapter {
  MockHttpClientAdapter(this.handler);

  final MockHttpHandler handler;
  final List<RequestOptions> recordedRequests = [];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) {
    recordedRequests.add(options);
    return handler(options);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody jsonResponse(
  Map<String, dynamic> body, {
  int statusCode = 200,
}) {
  return ResponseBody.fromString(
    jsonEncode(body),
    statusCode,
    headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    },
  );
}
