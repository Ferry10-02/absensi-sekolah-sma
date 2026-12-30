import 'package:connectivity_plus/connectivity_plus.dart';

/// Abstraksi deteksi konektivitas internet agar mudah diuji (unit & widget test).
abstract class ConnectivityService {
  Future<bool> hasConnection();
  Stream<bool> get onStatusChanged;
}

class DeviceConnectivityService implements ConnectivityService {
  DeviceConnectivityService({Connectivity? connectivity})
      : _connectivity = connectivity ?? Connectivity();

  final Connectivity _connectivity;

  bool _isConnected(List<ConnectivityResult> results) {
    if (results.isEmpty) return false;
    return results.any((r) => r != ConnectivityResult.none);
  }

  @override
  Future<bool> hasConnection() async {
    try {
      final results = await _connectivity.checkConnectivity();
      return _isConnected(results);
    } catch (_) {
      return true;
    }
  }

  @override
  Stream<bool> get onStatusChanged {
    return _connectivity.onConnectivityChanged.map(_isConnected).distinct();
  }
}
