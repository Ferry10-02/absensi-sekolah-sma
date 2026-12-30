import 'dart:ui';

class MlEngineStatus {
  const MlEngineStatus({
    required this.available,
    required this.displayName,
    this.model = 'mobilefacenet_tflite',
    this.inputWidth = 112,
    this.inputHeight = 112,
    this.outputDim = 192,
  });

  final bool available;
  final String displayName;
  final String model;
  final int inputWidth;
  final int inputHeight;
  final int outputDim;

  static const MlEngineStatus fallback = MlEngineStatus(
    available: false,
    displayName: 'Google ML Kit Face Detection',
    model: 'mlkit_landmark_12d',
    outputDim: 12,
  );
}

class FaceCaptureResult {
  const FaceCaptureResult({
    required this.descriptor,
    required this.livenessPassed,
    required this.qualityScore,
    required this.smilingProbability,
    this.mlEngine = 'MobileFaceNet TFLite (192-D)',
    this.inferenceMs = 0,
  });

  final List<double> descriptor;
  final bool livenessPassed;
  final double qualityScore;
  final double smilingProbability;
  final String mlEngine;
  final int inferenceMs;
}

class FaceFrameAnalysis {
  const FaceFrameAnalysis({
    required this.isValid,
    required this.faceCount,
    required this.isStraightPose,
    required this.eyesOpen,
    required this.smilingProbability,
    required this.feedbackMessage,
    this.descriptor,
    this.qualityScore = 0,
    this.mlEngine = 'Google ML Kit',
    this.inferenceMs = 0,
  });

  final bool isValid;
  final int faceCount;
  final bool isStraightPose;
  final bool eyesOpen;
  final double smilingProbability;
  final String feedbackMessage;
  final List<double>? descriptor;
  final double qualityScore;
  final String mlEngine;
  final int inferenceMs;
}

/// Hasil deteksi real-time Google ML Kit per frame stream kamera.
/// Koordinat boundingBox dan landmarks dinormalisasi ke rentang 0.0..1.0
/// agar mudah digambar di atas preview kamera pada berbagai rasio layar.
class LiveFaceTrackingState {
  const LiveFaceTrackingState({
    required this.faceCount,
    required this.isStraightPose,
    required this.eyesOpen,
    required this.isCentered,
    required this.smilingProbability,
    required this.leftEyeOpenProbability,
    required this.rightEyeOpenProbability,
    required this.yawAngle,
    required this.rollAngle,
    required this.feedbackMessage,
    this.normalizedBox,
    this.normalizedLandmarks = const [],
  });

  final int faceCount;
  final bool isStraightPose;
  final bool eyesOpen;
  final bool isCentered;
  final double smilingProbability;
  final double leftEyeOpenProbability;
  final double rightEyeOpenProbability;
  final double yawAngle;
  final double rollAngle;
  final String feedbackMessage;
  final Rect? normalizedBox;
  final List<Offset> normalizedLandmarks;

  bool get hasSingleFace => faceCount == 1 && normalizedBox != null;

  bool get readyForStep1 => hasSingleFace && isStraightPose && eyesOpen && isCentered;

  static const LiveFaceTrackingState empty = LiveFaceTrackingState(
    faceCount: 0,
    isStraightPose: false,
    eyesOpen: false,
    isCentered: false,
    smilingProbability: 0,
    leftEyeOpenProbability: 0,
    rightEyeOpenProbability: 0,
    yawAngle: 0,
    rollAngle: 0,
    feedbackMessage: 'Arahkan wajah ke dalam bingkai oval...',
  );
}
