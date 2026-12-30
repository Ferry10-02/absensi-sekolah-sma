import 'package:geolocator/geolocator.dart';

class StudentLocationPoint {
  const StudentLocationPoint({
    required this.latitude,
    required this.longitude,
    required this.accuracyMeters,
    required this.isMocked,
  });

  final double latitude;
  final double longitude;
  final double accuracyMeters;
  final bool isMocked;
}

enum LocationErrorType {
  serviceDisabled,
  permissionDenied,
  permissionDeniedForever,
  mockLocationDetected,
  acquisitionFailed,
}

class LocationServiceException implements Exception {
  const LocationServiceException({
    required this.type,
    required this.message,
  });

  final LocationErrorType type;
  final String message;

  @override
  String toString() => message;
}

/// Abstraksi pengambilan koordinat GPS HANYA saat proses presensi (foreground).
/// - Tidak pernah melacak lokasi di background.
/// - Tidak pernah memalsukan atau mengubah koordinat.
/// - Validasi radius sekolah tetap wajib dilakukan di server backend.
abstract class LocationService {
  Future<StudentLocationPoint> getCurrentLocationForCheckIn();
  Future<void> openLocationSettings();
  Future<void> openAppSettings();
}

class GeolocatorLocationService implements LocationService {
  @override
  Future<StudentLocationPoint> getCurrentLocationForCheckIn() async {
    final serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      throw const LocationServiceException(
        type: LocationErrorType.serviceDisabled,
        message:
            'Layanan lokasi (GPS) pada perangkat Anda sedang mati. Aktifkan GPS terlebih dahulu untuk melakukan presensi.',
      );
    }

    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }

    if (permission == LocationPermission.denied) {
      throw const LocationServiceException(
        type: LocationErrorType.permissionDenied,
        message:
            'Izin lokasi ditolak. Presensi tidak dapat dikirim tanpa izin lokasi saat aplikasi digunakan.',
      );
    }

    if (permission == LocationPermission.deniedForever) {
      throw const LocationServiceException(
        type: LocationErrorType.permissionDeniedForever,
        message:
            'Izin lokasi ditolak secara permanen. Buka Pengaturan Aplikasi untuk mengizinkan akses lokasi.',
      );
    }

    try {
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 15),
        ),
      );

      if (position.isMocked) {
        throw const LocationServiceException(
          type: LocationErrorType.mockLocationDetected,
          message:
              'Terdeteksi lokasi tiruan (Fake GPS). Nonaktifkan aplikasi lokasi palsu untuk melakukan presensi.',
        );
      }

      return StudentLocationPoint(
        latitude: position.latitude,
        longitude: position.longitude,
        accuracyMeters: position.accuracy,
        isMocked: position.isMocked,
      );
    } on LocationServiceException {
      rethrow;
    } catch (_) {
      throw const LocationServiceException(
        type: LocationErrorType.acquisitionFailed,
        message:
            'Gagal memperoleh sinyal GPS yang akurat. Pastikan Anda berada di area terbuka lalu coba lagi.',
      );
    }
  }

  @override
  Future<void> openLocationSettings() async {
    await Geolocator.openLocationSettings();
  }

  @override
  Future<void> openAppSettings() async {
    await Geolocator.openAppSettings();
  }
}
