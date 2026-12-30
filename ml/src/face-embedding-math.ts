export interface FaceVerificationResult {
  matched: boolean;
  modelType: "mobilefacenet_tflite_192d" | "mlkit_landmark_12d";
  embeddingDim: number;
  confidence: number;
  cosineSimilarity: number;
  euclideanDistance: number;
  threshold: number;
  dimensionMismatch: boolean;
  reason: string;
}

export const MOBILEFACENET_MIN_DIM = 64;
export const MOBILEFACENET_THRESHOLD = 0.68;
export const MOBILEFACENET_MAX_EUCLIDEAN = 0.85;
export const LEGACY_GEOMETRY_THRESHOLD = 0.72;

/**
 * Menormalisasi vektor embedding ke panjang satuan (L2-norm = 1.0)
 * sesuai standar ruang vektor MobileFaceNet / FaceNet.
 */
export function l2Normalize(vector: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vector.length; i++) {
    const v = vector[i];
    if (Number.isFinite(v)) sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (norm <= 1e-12) {
    return vector.map(() => 0);
  }
  return vector.map((v) =>
    Number((Number.isFinite(v) ? v / norm : 0).toFixed(6)),
  );
}

/**
 * Menghitung centroid (rata-rata terbobot) dari beberapa frame wajah saat pendaftaran
 * lalu menerapkan L2-normalisasi ulang agar akurasi pencocokan optimal.
 */
export function computeCentroidEmbedding(
  embeddings: number[][],
  weights?: number[],
): number[] {
  if (embeddings.length === 0) return [];
  const dim = embeddings[0].length;
  if (dim === 0) return [];

  const isDeep = dim >= MOBILEFACENET_MIN_DIM;
  const accum = new Array<number>(dim).fill(0);
  let totalWeight = 0;

  for (let idx = 0; idx < embeddings.length; idx++) {
    const raw = embeddings[idx];
    if (raw.length !== dim) continue;
    const vec = isDeep ? l2Normalize(raw) : raw;
    const w =
      weights && typeof weights[idx] === "number" && weights[idx] > 0
        ? weights[idx]
        : 1;
    for (let i = 0; i < dim; i++) {
      accum[i] += vec[i] * w;
    }
    totalWeight += w;
  }

  if (totalWeight <= 0) return [];
  const averaged = accum.map((v) => Number((v / totalWeight).toFixed(6)));
  return isDeep ? l2Normalize(averaged) : averaged;
}

/**
 * Memverifikasi kemiripan vektor wajah masuk (`probe`) terhadap template terdaftar (`enrolled`).
 * - Untuk embedding Deep Learning (dim >= 64, mis. MobileFaceNet 192-D):
 *   menggunakan Cosine Similarity & Euclidean Distance pada ruang unit-hypersphere.
 * - Untuk vektor geometri ML Kit lama (dim < 64):
 *   menggunakan rumus kompatibilitas lama agar data lama tetap bisa dikenali.
 */
export function verifyFaceEmbedding(
  probe: number[],
  enrolled: number[],
): FaceVerificationResult {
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
    };
  }

  const probeIsDeep = probe.length >= MOBILEFACENET_MIN_DIM;
  const enrolledIsDeep = enrolled.length >= MOBILEFACENET_MIN_DIM;

  if (probeIsDeep !== enrolledIsDeep || probe.length !== enrolled.length) {
    return {
      matched: false,
      modelType: probeIsDeep ? "mobilefacenet_tflite_192d" : "mlkit_landmark_12d",
      embeddingDim: probe.length,
      confidence: 0,
      cosineSimilarity: 0,
      euclideanDistance: 99,
      threshold: probeIsDeep ? MOBILEFACENET_THRESHOLD : LEGACY_GEOMETRY_THRESHOLD,
      dimensionMismatch: true,
      reason:
        "Model biometrik wajah telah ditingkatkan ke Deep Learning (MobileFaceNet 192-D). Silakan lakukan Daftar Ulang Wajah di menu Profil.",
    };
  }

  if (probeIsDeep) {
    const a = l2Normalize(probe);
    const b = l2Normalize(enrolled);
    let dot = 0;
    let sqDiff = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      const d = a[i] - b[i];
      sqDiff += d * d;
    }

    const cosine = Math.max(-1, Math.min(1, dot));
    const euclidean = Math.sqrt(sqDiff);
    // Konversi skor ke rentang 0..1 yang intuitif untuk tampilan persentase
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
        : `Wajah tidak cocok menurut model MobileFaceNet (kemiripan ${Math.round(confidence * 100)}%, minimal ${Math.round(MOBILEFACENET_THRESHOLD * 100)}%).`,
    };
  }

  // Fallback kompatibilitas vektor geometri 12-D ML Kit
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
      : `Verifikasi wajah belum cocok (${Math.round(confidence * 100)}%, minimal ${Math.round(LEGACY_GEOMETRY_THRESHOLD * 100)}%).`,
  };
}
