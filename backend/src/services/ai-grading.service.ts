import { env } from "../config/env.js";

export interface RubricBreakdownItem {
  criterion: string;
  matched: boolean;
  score: number;
  maxScore: number;
  note: string;
}

export interface AiGradingEvaluation {
  score: number;
  maxScore: number;
  gradeLetter: string;
  confidence: number;
  summaryFeedback: string;
  strengths: string[];
  improvements: string[];
  rubricBreakdown: RubricBreakdownItem[];
  plagiarismRisk: "rendah" | "sedang" | "tinggi";
  similarityPercent: number;
  engine: string;
  gradedAt: string;
}

export interface AiGradingInput {
  taskTitle: string;
  subjectName: string;
  taskDescription: string;
  answerKey: string;
  maxScore: number;
  studentName: string;
  answerText: string;
  attachmentUrl: string;
  isLate: boolean;
  peerAnswers: string[];
}

const INDONESIAN_STOPWORDS = new Set([
  "yang",
  "dan",
  "di",
  "ke",
  "dari",
  "untuk",
  "pada",
  "dengan",
  "adalah",
  "itu",
  "ini",
  "atau",
  "juga",
  "oleh",
  "karena",
  "maka",
  "sebagai",
  "dalam",
  "agar",
  "dapat",
  "bisa",
  "akan",
  "telah",
  "sudah",
  "tidak",
  "bukan",
  "lebih",
  "sangat",
  "seperti",
  "yaitu",
  "bahwa",
  "kita",
  "kami",
  "saya",
  "anda",
  "mereka",
  "ada",
  "jika",
  "kalau",
  "saat",
  "ketika",
  "hanya",
  "tersebut",
  "tentang",
  "secara",
  "antara",
  "serta",
  "supaya",
]);

function computeGradeLetter(score: number, maxScore: number): string {
  const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
  if (pct >= 90) return "A";
  if (pct >= 83) return "A-";
  if (pct >= 76) return "B+";
  if (pct >= 70) return "B";
  if (pct >= 60) return "C";
  return "D";
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s=+\-*/^.,]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[.,]+|[.,]+$/g, ""))
    .filter((w) => w.length >= 2 && !INDONESIAN_STOPWORDS.has(w));
}

function jaccardSimilarity(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersect = 0;
  for (const t of setA) {
    if (setB.has(t)) intersect += 1;
  }
  const union = setA.size + setB.size - intersect;
  return union > 0 ? intersect / union : 0;
}

function evaluatePeerSimilarity(
  answerText: string,
  peerAnswers: string[],
): { risk: "rendah" | "sedang" | "tinggi"; percent: number } {
  const myTokens = tokenize(answerText);
  if (myTokens.length < 6 || peerAnswers.length === 0) {
    return { risk: "rendah", percent: 0 };
  }

  let maxSim = 0;
  for (const peer of peerAnswers) {
    const peerTokens = tokenize(peer);
    if (peerTokens.length < 6) continue;
    const sim = jaccardSimilarity(myTokens, peerTokens);
    if (sim > maxSim) maxSim = sim;
  }

  const percent = Math.round(maxSim * 100);
  if (percent >= 78) return { risk: "tinggi", percent };
  if (percent >= 52) return { risk: "sedang", percent };
  return { risk: "rendah", percent };
}

function extractRubricCriteria(
  answerKey: string,
  taskDescription: string,
): string[] {
  const source = answerKey.trim() || taskDescription.trim();
  if (!source) {
    return ["Ketepatan konsep utama", "Kelengkapan penjelasan & langkah"];
  }

  const rawLines = source
    .split(/\r?\n|;|•|(?:\d+[.)]\s+)/)
    .map((line) => line.replace(/^[-*]\s*/, "").trim())
    .filter((line) => line.length >= 4);

  if (rawLines.length >= 2) {
    return rawLines.slice(0, 6);
  }

  const sentences = source
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);

  if (sentences.length >= 2) {
    return sentences.slice(0, 5);
  }

  return [source];
}

function runLocalRubricAiGrading(input: AiGradingInput): AiGradingEvaluation {
  const maxScore = Math.max(10, Math.min(100, input.maxScore || 100));
  const answer = input.answerText.trim();
  const answerTokens = tokenize(answer);
  const answerSet = new Set(answerTokens);
  const wordCount = answer ? answer.split(/\s+/).length : 0;

  const { risk: plagiarismRisk, percent: similarityPercent } =
    evaluatePeerSimilarity(answer, input.peerAnswers);

  const criteria = extractRubricCriteria(
    input.answerKey,
    input.taskDescription,
  );
  const hasAnswerKey = input.answerKey.trim().length > 0;

  // Alokasi 70% untuk kesesuaian rubrik/kunci jawaban, 20% kedalaman penjelasan, 10% ketepatan waktu & kelengkapan
  const rubricBudget = Math.round(maxScore * 0.72);
  const perCriterionMax = Math.max(
    1,
    Math.round(rubricBudget / Math.max(1, criteria.length)),
  );

  const rubricBreakdown: RubricBreakdownItem[] = [];
  let earnedRubric = 0;
  let matchedCount = 0;

  for (const criterion of criteria) {
    const critTokens = tokenize(criterion);
    if (critTokens.length === 0) continue;

    let hit = 0;
    for (const token of critTokens) {
      if (
        answerSet.has(token) ||
        answerTokens.some(
          (at) =>
            at.length >= 4 &&
            token.length >= 4 &&
            (at.includes(token.slice(0, 4)) || token.includes(at.slice(0, 4))),
        )
      ) {
        hit += 1;
      }
    }

    const ratio = hit / critTokens.length;
    const matched = ratio >= 0.42;
    if (matched) matchedCount += 1;

    const itemScore = Math.min(
      perCriterionMax,
      Math.round(perCriterionMax * Math.min(1, ratio * 1.25)),
    );
    earnedRubric += itemScore;

    rubricBreakdown.push({
      criterion:
        criterion.length > 90 ? `${criterion.slice(0, 87)}...` : criterion,
      matched,
      score: itemScore,
      maxScore: perCriterionMax,
      note: matched
        ? "Konsep inti ditemukan dan sesuai dengan poin penilaian."
        : ratio >= 0.2
          ? "Sudah menyinggung sebagian konsep, perlu diperjelas lagi."
          : "Poin ini belum tampak jelas pada jawaban siswa.",
    });
  }

  // Skala ulang skor rubrik ke rubricBudget agar proporsional
  const rawRubricCap = rubricBreakdown.reduce((s, r) => s + r.maxScore, 0) || 1;
  const normalizedRubric = Math.round(
    (earnedRubric / rawRubricCap) * rubricBudget,
  );

  // Skor kedalaman & struktur jawaban (20%)
  const depthBudget = Math.round(maxScore * 0.2);
  let depthRatio = 0;
  if (wordCount >= 45) depthRatio = 1;
  else if (wordCount >= 25) depthRatio = 0.85;
  else if (wordCount >= 12) depthRatio = 0.65;
  else if (wordCount >= 5) depthRatio = 0.45;
  else if (wordCount > 0) depthRatio = 0.25;
  if (input.attachmentUrl.trim().length > 0) {
    depthRatio = Math.min(1, depthRatio + 0.25);
  }
  const earnedDepth = Math.round(depthBudget * depthRatio);

  // Skor ketepatan waktu & kerapian (sisa budget)
  const disciplineBudget = Math.max(0, maxScore - rubricBudget - depthBudget);
  const earnedDiscipline = input.isLate
    ? Math.round(disciplineBudget * 0.5)
    : disciplineBudget;

  let totalScore = normalizedRubric + earnedDepth + earnedDiscipline;

  // Jika jawaban hanya berupa lampiran tautan tanpa teks panjang, beri nilai dasar yang wajar + catatan guru perlu cek lampiran
  if (wordCount < 5 && input.attachmentUrl.trim().length > 0) {
    totalScore = Math.max(totalScore, Math.round(maxScore * 0.72));
  }
  if (wordCount === 0 && input.attachmentUrl.trim().length === 0) {
    totalScore = 0;
  }

  totalScore = Math.max(0, Math.min(maxScore, totalScore));
  const gradeLetter = computeGradeLetter(totalScore, maxScore);

  const strengths: string[] = [];
  const improvements: string[] = [];

  if (matchedCount > 0) {
    strengths.push(
      `Memenuhi ${matchedCount} dari ${rubricBreakdown.length} indikator utama ${hasAnswerKey ? "kunci jawaban" : "instruksi tugas"}.`,
    );
  }
  if (wordCount >= 20) {
    strengths.push(
      `Penjelasan cukup terstruktur (${wordCount} kata) sehingga alur pemikiran mudah diikuti.`,
    );
  }
  if (!input.isLate) {
    strengths.push("Tugas dikumpulkan tepat waktu sebelum tenggat berakhir.");
  }
  if (input.attachmentUrl.trim().length > 0) {
    strengths.push(
      input.attachmentUrl.startsWith("data:image/")
        ? "Melampirkan foto lembar jawaban dari galeri HP untuk mendukung penilaian."
        : "Melampirkan tautan pendukung tambahan untuk melengkapi jawaban.",
    );
  }

  if (matchedCount < rubricBreakdown.length) {
    improvements.push(
      `Masih ada ${rubricBreakdown.length - matchedCount} poin rubrik yang belum dijelaskan lengkap pada jawaban.`,
    );
  }
  if (wordCount < 15 && wordCount > 0) {
    improvements.push(
      "Jawaban masih terlalu singkat; tambahkan langkah penyelesaian atau alasan konsep agar nilai maksimal.",
    );
  }
  if (input.isLate) {
    improvements.push(
      "Pengumpulan melewati batas tenggat waktu; usahakan mengumpulkan lebih awal pada tugas berikutnya.",
    );
  }
  if (plagiarismRisk !== "rendah") {
    improvements.push(
      `Terdeteksi kemiripan teks ${similarityPercent}% dengan pengumpulan siswa lain — guru disarankan memverifikasi orisinalitas jawaban.`,
    );
  }
  if (input.attachmentUrl.trim().length > 0 && wordCount < 10) {
    improvements.push(
      "Jawaban utama berada di tautan lampiran — guru disarankan membuka lampiran sebelum mengunci nilai akhir.",
    );
  }

  if (strengths.length === 0) {
    strengths.push("Siswa telah berupaya mengumpulkan tugas melalui sistem.");
  }
  if (improvements.length === 0) {
    improvements.push(
      "Pertahankan kualitas analisis, ketelitian, dan kedisiplinan pengumpulan tugas.",
    );
  }

  const pct = Math.round((totalScore / maxScore) * 100);
  const summaryFeedback =
    pct >= 85
      ? `Sangat baik, ${input.studentName}! Jawaban pada tugas "${input.taskTitle}" sudah mencakup sebagian besar poin kunci dengan penjelasan yang jelas (Rekomendasi AI: ${totalScore}/${maxScore}).`
      : pct >= 70
        ? `Cukup baik, ${input.studentName}. Sebagian besar konsep pada tugas "${input.taskTitle}" sudah dipahami, namun beberapa rincian rubrik masih bisa dilengkapi agar lebih optimal (Rekomendasi AI: ${totalScore}/${maxScore}).`
        : `Perlu pendalaman kembali pada materi "${input.subjectName}". Beberapa poin utama dari kunci jawaban belum terlihat jelas — tinjau saran perbaikan di bawah (Rekomendasi AI: ${totalScore}/${maxScore}).`;

  const confidence = hasAnswerKey
    ? wordCount >= 12
      ? 91
      : 78
    : 74;

  return {
    score: totalScore,
    maxScore,
    gradeLetter,
    confidence,
    summaryFeedback,
    strengths,
    improvements,
    rubricBreakdown,
    plagiarismRisk,
    similarityPercent,
    engine: "sipsi-rubric-ai",
    gradedAt: new Date().toISOString(),
  };
}

/**
 * Mencoba koreksi via Google Gemini API jika `GEMINI_API_KEY` dikonfigurasi di `.env`.
 * Mendukung kunci baru Google AI Studio / Vertex AI Express Mode (`AQ.`) maupun kunci klasik (`AIza...`)
 * menggunakan header `x-goog-api-key`. Jika belum dikonfigurasi atau terjadi gangguan jaringan,
 * otomatis fallback ke SIPSI Rubric AI Engine sehingga fitur AI Koreksi selalu berjalan mulus tanpa error.
 */
async function requestGeminiGenerateContent(
  apiKey: string,
  model: string,
  prompt: string,
): Promise<string | null> {
  const encodedModel = encodeURIComponent(model);
  const endpoints = [
    {
      label: "Gemini API",
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent`,
    },
  ];

  // Kunci berawalan `AQ.` dapat berupa AI Studio Auth Key atau Vertex AI Express Mode Key.
  if (apiKey.startsWith("AQ.")) {
    endpoints.push({
      label: "Vertex AI Express",
      url: `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodedModel}:generateContent`,
    });
  }

  const payload = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
    },
  });

  for (let i = 0; i < endpoints.length; i++) {
    const endpoint = endpoints[i];
    try {
      const response = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: payload,
        signal: AbortSignal.timeout(18000),
      });

      if (!response.ok) {
        const errSnippet = (await response.text().catch(() => "")).slice(0, 180);
        console.warn(
          `[SIPSI AI Koreksi] ${endpoint.label} (${model}) HTTP ${response.status}: ${errSnippet || response.statusText}`,
        );
        // Hanya coba Vertex AI Express jika endpoint Gemini API menolak autentikasi (401/403)
        if (response.status !== 401 && response.status !== 403) {
          break;
        }
        continue;
      }

      const body = (await response.json()) as {
        candidates?: {
          content?: {
            parts?: { text?: string; thought?: boolean }[];
          };
        }[];
      };
      const parts = body.candidates?.[0]?.content?.parts ?? [];
      const nonThoughtText = parts
        .filter((part) => !part.thought && typeof part.text === "string")
        .map((part) => part.text ?? "")
        .join("\n")
        .trim();
      const rawText =
        nonThoughtText ||
        parts
          .map((part) => part.text ?? "")
          .join("\n")
          .trim();
      if (rawText.length > 0) {
        return rawText;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[SIPSI AI Koreksi] Gagal menghubungi ${endpoint.label} (${model}): ${message}`,
      );
      break;
    }
  }

  return null;
}

export async function evaluateSubmissionWithAi(
  input: AiGradingInput,
): Promise<AiGradingEvaluation> {
  const apiKey = env.GEMINI_API_KEY.trim();
  if (!apiKey) {
    return runLocalRubricAiGrading(input);
  }

  const { risk: plagiarismRisk, percent: similarityPercent } =
    evaluatePeerSimilarity(input.answerText, input.peerAnswers);

  const attachmentSummary = !input.attachmentUrl.trim()
    ? "(Tidak ada)"
    : input.attachmentUrl.startsWith("data:image/")
      ? "(Foto hasil pengerjaan tugas dilampirkan dari Galeri HP siswa)"
      : input.attachmentUrl;

  const prompt = [
    "Anda adalah asisten guru SMA profesional di Indonesia untuk sistem SIPSI Absensi & Tugas.",
    "Koreksi jawaban siswa berikut secara objektif, konstruktif, dan adil dalam Bahasa Indonesia.",
    `Mata Pelajaran: ${input.subjectName}`,
    `Judul Tugas: ${input.taskTitle}`,
    `Instruksi/Soal: ${input.taskDescription}`,
    `Kunci Jawaban / Rubrik Guru: ${input.answerKey || "(Belum diisi — nilai berdasarkan relevansi dan ketepatan materi)"}`,
    `Skor Maksimal: ${input.maxScore}`,
    `Status Keterlambatan: ${input.isLate ? "Terlambat" : "Tepat Waktu"}`,
    `Nama Siswa: ${input.studentName}`,
    `Jawaban Siswa:\n${input.answerText || "(Tidak ada teks, hanya lampiran)"}`,
    `Lampiran Siswa: ${attachmentSummary}`,
    "",
    'Kembalikan HANYA JSON valid tanpa markdown dengan struktur tepat berikut:',
    '{"score":85,"confidence":92,"summaryFeedback":"...","strengths":["..."],"improvements":["..."],"rubricBreakdown":[{"criterion":"...","matched":true,"score":30,"maxScore":35,"note":"..."}]}',
  ].join("\n");

  try {
    const rawText = await requestGeminiGenerateContent(
      apiKey,
      env.GEMINI_MODEL,
      prompt,
    );
    if (!rawText) {
      return runLocalRubricAiGrading(input);
    }

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return runLocalRubricAiGrading(input);
    }

    const parsed = JSON.parse(jsonMatch[0]) as Partial<AiGradingEvaluation>;
    const score = Math.max(
      0,
      Math.min(input.maxScore, Math.round(Number(parsed.score ?? 0))),
    );
    return {
      score,
      maxScore: input.maxScore,
      gradeLetter: computeGradeLetter(score, input.maxScore),
      confidence: Math.max(
        50,
        Math.min(99, Math.round(Number(parsed.confidence ?? 90))),
      ),
      summaryFeedback:
        typeof parsed.summaryFeedback === "string" &&
          parsed.summaryFeedback.trim().length > 0
          ? parsed.summaryFeedback.trim()
          : `Rekomendasi nilai AI untuk ${input.studentName}: ${score}/${input.maxScore}.`,
      strengths:
        Array.isArray(parsed.strengths) && parsed.strengths.length > 0
          ? parsed.strengths.map(String).slice(0, 5)
          : ["Jawaban relevan dengan topik tugas."],
      improvements:
        Array.isArray(parsed.improvements) && parsed.improvements.length > 0
          ? parsed.improvements.map(String).slice(0, 5)
          : ["Lengkapi penjelasan konsep agar lebih detail."],
      rubricBreakdown: Array.isArray(parsed.rubricBreakdown)
        ? parsed.rubricBreakdown.slice(0, 8).map((r) => ({
          criterion: String(r.criterion ?? "Kriteria"),
          matched: Boolean(r.matched),
          score: Number(r.score ?? 0),
          maxScore: Number(r.maxScore ?? 20),
          note: String(r.note ?? ""),
        }))
        : [],
      plagiarismRisk,
      similarityPercent,
      engine: env.GEMINI_MODEL,
      gradedAt: new Date().toISOString(),
    };
  } catch {
    return runLocalRubricAiGrading(input);
  }
}
