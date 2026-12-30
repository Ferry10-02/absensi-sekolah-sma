/// Detektor Liveness Anti-Spoofing (Pose Lurus, Kedipan Mata, & Senyum).
/// Mencegah pemalsuan presensi menggunakan foto cetak maupun layar HP lain.
class FaceLivenessDetector {
  bool _sawEyesOpen = false;
  bool _sawEyesClosed = false;
  bool _blinkCompleted = false;

  bool get blinkCompleted => _blinkCompleted;

  void reset() {
    _sawEyesOpen = false;
    _sawEyesClosed = false;
    _blinkCompleted = false;
  }

  /// Memperbarui state machine kedipan mata dari probabilitas ML Kit live stream.
  bool updateBlinkState({
    required double leftEyeOpenProb,
    required double rightEyeOpenProb,
  }) {
    final avgOpen = (leftEyeOpenProb + rightEyeOpenProb) / 2.0;
    if (!_sawEyesOpen && avgOpen >= 0.55) {
      _sawEyesOpen = true;
    } else if (_sawEyesOpen && !_sawEyesClosed && avgOpen <= 0.24) {
      _sawEyesClosed = true;
    } else if (_sawEyesClosed && avgOpen >= 0.50) {
      _blinkCompleted = true;
    }
    return _blinkCompleted;
  }

  static bool isStraightPose({
    required double yawAbs,
    required double rollAbs,
  }) {
    return yawAbs <= 24.0 && rollAbs <= 20.0;
  }

  static bool areEyesOpen({
    required double leftEyeOpenProb,
    required double rightEyeOpenProb,
  }) {
    return leftEyeOpenProb >= 0.30 && rightEyeOpenProb >= 0.30;
  }

  static bool isSmilePassed({
    required double currentSmileProb,
    required double baselineSmileProb,
  }) {
    return currentSmileProb >= 0.42 ||
        (currentSmileProb - baselineSmileProb) >= 0.25;
  }
}
