import 'package:material_ui/material_ui.dart';
import 'face_ml_models.dart';

/// Painter khusus overlay ML Real-Time:
/// - Vignette + Bingkai Oval Biometrik + Scan Beam
/// - Kotak deteksi wajah real-time mengikuti posisi wajah dari Google ML Kit
/// - Titik landmark wajah (mata, hidung, pipi, mulut) secara langsung
class FaceMlOverlayPainter extends CustomPainter {
  const FaceMlOverlayPainter({
    required this.frameColor,
    required this.scanProgress,
    required this.tracking,
    this.showScanLine = true,
  });

  final Color frameColor;
  final double scanProgress;
  final LiveFaceTrackingState tracking;
  final bool showScanLine;

  @override
  void paint(Canvas canvas, Size size) {
    final ovalWidth = size.width * 0.68;
    final ovalHeight = size.height * 0.58;
    final ovalRect = Rect.fromCenter(
      center: Offset(size.width / 2, size.height * 0.46),
      width: ovalWidth,
      height: ovalHeight,
    );

    // 1. Lapisan gelap semi-transparan di luar oval
    final fullPath = Path()
      ..addRect(Rect.fromLTWH(0, 0, size.width, size.height));
    final ovalPath = Path()..addOval(ovalRect);
    final cutoutPath = Path.combine(
      PathOperation.difference,
      fullPath,
      ovalPath,
    );
    canvas.drawPath(
      cutoutPath,
      Paint()..color = const Color(0xFF040814).withValues(alpha: 0.54),
    );

    // 2. Halo + garis bingkai oval panduan
    canvas.drawOval(
      ovalRect,
      Paint()
        ..color = frameColor.withValues(alpha: 0.25)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 9
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 7),
    );
    canvas.drawOval(
      ovalRect,
      Paint()
        ..color = frameColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.6,
    );

    // 3. Kotak deteksi wajah REAL-TIME dari Google ML Kit + titik landmark
    final normBox = tracking.normalizedBox;
    if (tracking.hasSingleFace && normBox != null) {
      final boxRect = Rect.fromLTRB(
        normBox.left * size.width,
        normBox.top * size.height,
        normBox.right * size.width,
        normBox.bottom * size.height,
      );

      final boxColor = tracking.readyForStep1
          ? const Color(0xFF4ADE80)
          : frameColor;

      // Garis tipis transparan kotak wajah ML
      canvas.drawRRect(
        RRect.fromRectAndRadius(boxRect, const Radius.circular(14)),
        Paint()
          ..color = boxColor.withValues(alpha: 0.35)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 1.4,
      );

      // Siku-siku sudut (corner brackets) pelacak wajah ML
      final bracketPaint = Paint()
        ..color = boxColor
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.0
        ..strokeCap = StrokeCap.round;

      final bLen = (boxRect.width * 0.16).clamp(14.0, 28.0);
      // Kiri atas
      canvas.drawLine(boxRect.topLeft, boxRect.topLeft + Offset(bLen, 0), bracketPaint);
      canvas.drawLine(boxRect.topLeft, boxRect.topLeft + Offset(0, bLen), bracketPaint);
      // Kanan atas
      canvas.drawLine(boxRect.topRight, boxRect.topRight + Offset(-bLen, 0), bracketPaint);
      canvas.drawLine(boxRect.topRight, boxRect.topRight + Offset(0, bLen), bracketPaint);
      // Kiri bawah
      canvas.drawLine(boxRect.bottomLeft, boxRect.bottomLeft + Offset(bLen, 0), bracketPaint);
      canvas.drawLine(boxRect.bottomLeft, boxRect.bottomLeft + Offset(0, -bLen), bracketPaint);
      // Kanan bawah
      canvas.drawLine(boxRect.bottomRight, boxRect.bottomRight + Offset(-bLen, 0), bracketPaint);
      canvas.drawLine(boxRect.bottomRight, boxRect.bottomRight + Offset(0, -bLen), bracketPaint);

      // Titik-titik landmark wajah (mata, hidung, pipi, mulut)
      final dotGlow = Paint()
        ..color = boxColor.withValues(alpha: 0.35)
        ..style = PaintingStyle.fill;
      final dotCore = Paint()
        ..color = Colors.white
        ..style = PaintingStyle.fill;

      for (final pt in tracking.normalizedLandmarks) {
        final mapped = Offset(pt.dx * size.width, pt.dy * size.height);
        canvas.drawCircle(mapped, 5.2, dotGlow);
        canvas.drawCircle(mapped, 2.4, dotCore);
      }
    }

    // 4. Garis scan laser halus di dalam oval
    if (showScanLine) {
      canvas.save();
      canvas.clipPath(ovalPath);
      final scanY = ovalRect.top + (ovalRect.height * scanProgress);
      final beamRect = Rect.fromLTWH(
        ovalRect.left,
        scanY - 14,
        ovalRect.width,
        28,
      );
      canvas.drawRect(
        beamRect,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              frameColor.withValues(alpha: 0.0),
              frameColor.withValues(alpha: 0.30),
              frameColor.withValues(alpha: 0.0),
            ],
          ).createShader(beamRect),
      );
      canvas.drawLine(
        Offset(ovalRect.left, scanY),
        Offset(ovalRect.right, scanY),
        Paint()
          ..color = frameColor.withValues(alpha: 0.85)
          ..strokeWidth = 1.8,
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(covariant FaceMlOverlayPainter oldDelegate) {
    return oldDelegate.frameColor != frameColor ||
        oldDelegate.scanProgress != scanProgress ||
        oldDelegate.tracking != tracking ||
        oldDelegate.showScanLine != showScanLine;
  }
}
