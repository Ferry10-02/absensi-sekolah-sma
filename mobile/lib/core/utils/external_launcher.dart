import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// Pembuka tautan eksternal (seperti Google Maps) melalui Android Intent native
/// tanpa ketergantungan plugin tambahan, dengan fallback salin tautan ke clipboard.
class ExternalLauncher {
  const ExternalLauncher._();

  static const MethodChannel _channel = MethodChannel(
    'id.sch.sipsi/external_launcher',
  );

  static Future<bool> openUrl(
    BuildContext context,
    String url, {
    String fallbackCopyMessage = 'Tautan Google Maps disalin ke clipboard.',
  }) async {
    try {
      final opened = await _channel.invokeMethod<bool>('openUrl', {'url': url});
      if (opened == true) return true;
    } catch (_) {
      // Fallback ke clipboard pada platform non-Android / unit test
    }

    await Clipboard.setData(ClipboardData(text: url));
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(fallbackCopyMessage)),
      );
    }
    return false;
  }

  /// Menghitung jarak permukaan bumi (meter) antara 2 koordinat (Haversine).
  static double haversineMeters(
    double lat1,
    double lng1,
    double lat2,
    double lng2,
  ) {
    const earthRadiusMeters = 6371000.0;
    final dLat = _degToRad(lat2 - lat1);
    final dLng = _degToRad(lng2 - lng1);
    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(_degToRad(lat1)) *
            math.cos(_degToRad(lat2)) *
            math.sin(dLng / 2) *
            math.sin(dLng / 2);
    final c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
    return earthRadiusMeters * c;
  }

  static double _degToRad(double deg) => deg * (math.pi / 180.0);

  static String formatDistance(double meters) {
    if (meters >= 1000) {
      return '${(meters / 1000).toStringAsFixed(2)} km';
    }
    return '${meters.round()} m';
  }
}
