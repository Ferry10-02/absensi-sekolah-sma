/**
 * Modul ML Backend (`backend/src/ml/face-matcher.ts`)
 * - Mendukung vektor embedding Deep Learning 192-D (MobileFaceNet TensorFlow Lite)
 *   serta kompatibilitas mundur 12-D geometri landmark ML Kit.
 * - Bila microservice `ml/` (`ML_SERVICE_URL`, mis. http://localhost:5000) aktif,
 *   verifikasi otomatis didelegasikan ke layanan ML tersebut; bila tidak aktif,
 *   otomatis menggunakan mesin matematika ML lokal identik (zero downtime).
 */

export interface MlFaceVerifyOutcome {
  matched: boolean;
  modelType: "mobilefacenet_tflite_192d" | "mlkit_landmark_12d";
  embeddingDim: number;
  confidence: number;
  cosineSimilarity: number;
  euclideanDistance: number;
  threshold: number;
  dimensionMismatch: boolean;
  reason: string;
  source: "ml_service" | "embedded_ml_engine";
}

export const MOBILEFACENET_MIN_DIM = 64;
export const MOBILEFACENET_THRESHOLD = 0.68;
export const MOBILEFACENET_MAX_EUCLIDEAN = 0.85;
export const LEGACY_GEOMETRY_THRESHOLD = 0.72;

export function l2NormalizeEmbedding(vector: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vector.length; i++) {
    const v = vector[i];
    if (Number.isFinite(v)) sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (norm <= 1e-12) return vector.map(() => 0);
  return vector.map((v) =>
    Number((Number.isFinite(v) ? v / norm : 0).toFixed(6)),
  );
}

export function detectFaceEmbeddingModel(
  descriptor: number[],
): "mobilefacenet_tflite_192d" | "mlkit_landmark_12d" {
  return descriptor.length >= MOBILEFACENET_MIN_DIM
    ? "mobilefacenet_tflite_192d"
    : "mlkit_landmark_12d";
}

export function verifyFaceEmbeddingLocal(
  probe: number[],
  enrolled: number[],
): MlFaceVerifyOutcome {
  if (
    !Array.isArray(probe) ||
    !Array.isArray(enrolled) ||
    probe.length < 6 ||
    enrolled.length < 6
  ) {
    return {
      matched: false,
      modelType: "mlkit_landmark_12d",
      embeddingDim: probe?.length ?? 0,
      confidence: 0,
      cosineSimilarity: 0,
      euclideanDistance: 99,
      threshold: MOBILEFACENET_THRESHOLD,
      dimensionMismatch: true,
      reason: "Template fitur wajah tidak lengkap.",
      source: "embedded_ml_engine",
    };
  }

  const probeIsDeep = probe.length >= MOBILEFACENET_MIN_DIM;
  const enrolledIsDeep = enrolled.length >= MOBILEFACENET_MIN_DIM;

  if (probeIsDeep !== enrolledIsDeep || probe.length !== enrolled.length) {
    return {
      matched: false,
      modelType: probeIsDeep
        ? "mobilefacenet_tflite_192d"
        : "mlkit_landmark_12d",
      embeddingDim: probe.length,
      confidence: 0,
      cosineSimilarity: 0,
      euclideanDistance: 99,
      threshold: probeIsDeep
        ? MOBILEFACENET_THRESHOLD
        : LEGACY_GEOMETRY_THRESHOLD,
      dimensionMismatch: true,
      reason:
        "Model biometrik wajah telah ditingkatkan ke Deep Learning (MobileFaceNet 192-D). Silakan lakukan Daftar Ulang Wajah di menu Profil.",
      source: "embedded_ml_engine",
    };
  }

  if (probeIsDeep) {
    const a = l2NormalizeEmbedding(probe);
    const b = l2NormalizeEmbedding(enrolled);
    let dot = 0;
    let sqDiff = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      const d = a[i] - b[i];
      sqDiff += d * d;
    }

    const cosine = Math.max(-1, Math.min(1, dot));
    const euclidean = Math.sqrt(sqDiff);
    const cosineClamped = Math.max(0, cosine);
    const distScore = Math.exp(-euclidean * euclidean * 0.45);
    const confidence = Number(
      Math.max(0, Math.min(1, cosineClamped * 0.7 + distScore * 0.3)).toFixed(4),
    );
    const matched =
      cosine >= MOBILEFACENET_THRESHOLD &&
      euclidean <= MOBILEFACENET_MAX_EUCLIDEAN;

    return {
      matched,
      modelType: "mobilefacenet_tflite_192d",
      embeddingDim: a.length,
      confidence,
      cosineSimilarity: Number(cosine.toFixed(4)),
      euclideanDistance: Number(euclidean.toFixed(4)),
      threshold: MOBILEFACENET_THRESHOLD,
      dimensionMismatch: false,
      reason: matched
        ? `Wajah terverifikasi cocok dengan MobileFaceNet (${Math.round(confidence * 100)}%).`
        : `Verifikasi wajah MobileFaceNet belum cocok (${Math.round(confidence * 100)}%, minimal ${Math.round(MOBILEFACENET_THRESHOLD * 100)}%). Pastikan pencahayaan cukup dan hadap lurus ke kamera.`,
      source: "embedded_ml_engine",
    };
  }

  // Kompatibilitas vektor geometri 12-D lama
  const len = Math.min(probe.length, enrolled.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  let sqDiff = 0;
  for (let i = 0; i < len; i++) {
    dot += probe[i] * enrolled[i];
    normA += probe[i] * probe[i];
    normB += enrolled[i] * enrolled[i];
    const diff = probe[i] - enrolled[i];
    sqDiff += diff * diff;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  const cosine = denom > 0 ? Math.max(0, Math.min(1, dot / denom)) : 0;
  const rmse = Math.sqrt(sqDiff / len);
  const distScore = Math.exp(-rmse * 2.2);
  const confidence = Number(
    Math.max(0, Math.min(1, cosine * 0.55 + distScore * 0.45)).toFixed(4),
  );
  const matched = confidence >= LEGACY_GEOMETRY_THRESHOLD;

  return {
    matched,
    modelType: "mlkit_landmark_12d",
    embeddingDim: len,
    confidence,
    cosineSimilarity: Number(cosine.toFixed(4)),
    euclideanDistance: Number(Math.sqrt(sqDiff).toFixed(4)),
    threshold: LEGACY_GEOMETRY_THRESHOLD,
    dimensionMismatch: false,
    reason: matched
      ? `Wajah terverifikasi cocok (${Math.round(confidence * 100)}%).`
      : `Verifikasi wajah belum cocok (${Math.round(confidence * 100)}%, minimal ${Math.round(LEGACY_GEOMETRY_THRESHOLD * 100)}%). Pastikan pencahayaan cukup dan hadap lurus ke kamera.`,
    source: "embedded_ml_engine",
  };
}

/**
 * Verifikasi embedding wajah melalui microservice `ml/` (jika dikonfigurasi & aktif)
 * dengan fallback instan ke mesin ML bawaan yang identik.
 */
export async function verifyFaceEmbeddingWithMl(
  probe: number[],
  enrolled: number[],
  meta?: {
    studentName?: string;
    className?: string;
    subjectName?: string;
  },
): Promise<MlFaceVerifyOutcome> {
  const mlUrl = (process.env.ML_SERVICE_URL ?? "").trim().replace(/\/+$/, "");
  if (mlUrl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const resp = await fetch(`${mlUrl}/api/ml/face/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          probe,
          enrolled,
          studentName: meta?.studentName,
          className: meta?.className,
          subjectName: meta?.subjectName,
        }),
        signal: controller.signal,
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          success?: boolean;
          data?: Omit<MlFaceVerifyOutcome, "source">;
        };
        if (json.success && json.data) {
          return { ...json.data, source: "ml_service" };
        }
      }
    } catch {
      // Fallback otomatis ke mesin ML lokal agar absensi tetap 100% berjalan
    } finally {
      clearTimeout(timer);
    }
  }

  return verifyFaceEmbeddingLocal(probe, enrolled);
}

/**
 * Mengirim notifikasi pendaftaran wajah (enrollment) ke microservice `ml/`
 * agar langsung tampil di Terminal ML & Grafik Dashboard http://localhost:5000/dashboard.
 */
export async function notifyMlEnrollmentLog(payload: {
  studentName: string;
  className: string;
  embeddingDim: number;
  qualityScore: number;
}): Promise<void> {
  const mlUrl = (process.env.ML_SERVICE_URL ?? "").trim().replace(/\/+$/, "");
  if (!mlUrl) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    await fetch(`${mlUrl}/api/ml/face/enroll-log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    // Non-blocking: jangan ganggu proses pendaftaran wajah jika server ML mati
  } finally {
    clearTimeout(timer);
  }
}
