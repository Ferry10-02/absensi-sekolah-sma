import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/network/connectivity_service.dart';
import '../core/network/dio_client.dart';
import '../core/utils/local_cache.dart';
import '../services/auth_service.dart';
import '../services/biometric_auth_service.dart';
import '../services/location_service.dart';
import '../services/siswa_service.dart';
import '../services/token_storage_service.dart';
import 'auth_provider.dart';

final tokenStorageProvider = Provider<TokenStorageService>((ref) {
  return SecureTokenStorageService();
});

final localCacheProvider = Provider<LocalCache>((ref) {
  return LocalCache();
});

final connectivityServiceProvider = Provider<ConnectivityService>((ref) {
  return DeviceConnectivityService();
});

final locationServiceProvider = Provider<LocationService>((ref) {
  return GeolocatorLocationService();
});

final biometricAuthServiceProvider = Provider<BiometricAuthService>((ref) {
  return NativeBiometricAuthService();
});

final isOnlineProvider = StreamProvider<bool>((ref) async* {
  final service = ref.watch(connectivityServiceProvider);
  yield await service.hasConnection();
  yield* service.onStatusChanged;
});

final dioClientProvider = Provider<DioClient>((ref) {
  final tokenStorage = ref.watch(tokenStorageProvider);
  return DioClient(
    tokenStorage: tokenStorage,
    onSessionExpired: (reason) {
      ref.read(authProvider.notifier).handleSessionExpired(reason);
    },
  );
});

final authServiceProvider = Provider<AuthService>((ref) {
  return AuthService(
    client: ref.watch(dioClientProvider),
    tokenStorage: ref.watch(tokenStorageProvider),
  );
});

final siswaServiceProvider = Provider<SiswaService>((ref) {
  return SiswaService(client: ref.watch(dioClientProvider));
});
