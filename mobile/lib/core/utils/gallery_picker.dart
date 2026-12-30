import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

class PickedGalleryImage {
  const PickedGalleryImage({
    required this.dataUrl,
    required this.bytes,
    required this.fileName,
    required this.sizeBytes,
  });

  final String dataUrl;
  final Uint8List bytes;
  final String fileName;
  final int sizeBytes;

  String get readableSize {
    if (sizeBytes >= 1024 * 1024) {
      return '${(sizeBytes / (1024 * 1024)).toStringAsFixed(1)} MB';
    }
    final kb = (sizeBytes / 1024).round().clamp(1, 9999);
    return '$kb KB';
  }
}

/// Pemilih foto langsung dari Galeri HP (Android Photo Picker / Galeri Sistem).
class GalleryPicker {
  const GalleryPicker._();

  static const MethodChannel _channel =
      MethodChannel('id.sch.sipsi/media_picker');

  static Future<PickedGalleryImage?> pickImageFromGallery() async {
    if (kIsWeb) return null;
    try {
      final raw = await _channel.invokeMapMethod<String, dynamic>(
        'pickImageFromGallery',
      );
      if (raw == null || raw['picked'] != true) return null;

      final dataUrl = (raw['dataUrl'] as String?) ?? '';
      final bytes = decodeDataUrlBytes(dataUrl);
      if (bytes == null || bytes.isEmpty) return null;

      return PickedGalleryImage(
        dataUrl: dataUrl,
        bytes: bytes,
        fileName: (raw['fileName'] as String?) ?? 'surat_izin.jpg',
        sizeBytes: (raw['sizeBytes'] as num?)?.toInt() ?? bytes.length,
      );
    } on MissingPluginException {
      return null;
    } catch (_) {
      return null;
    }
  }

  /// Mendekode `data:image/...;base64,...` menjadi bytes gambar untuk `Image.memory`.
  static Uint8List? decodeDataUrlBytes(String? dataUrl) {
    if (dataUrl == null || !dataUrl.startsWith('data:image/')) return null;
    final commaIndex = dataUrl.indexOf(',');
    if (commaIndex < 0 || commaIndex + 1 >= dataUrl.length) return null;
    try {
      return base64Decode(dataUrl.substring(commaIndex + 1));
    } catch (_) {
      return null;
    }
  }
}
