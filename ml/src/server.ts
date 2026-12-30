import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderMlDashboardHtml } from "./dashboard-html.ts";
import {
  computeCentroidEmbedding,
  l2Normalize,
  verifyFaceEmbedding,
} from "./face-embedding-math.ts";
import {
  clearMlEvents,
  getMlMetricsSummary,
  recordMlEvent,
} from "./ml-telemetry.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const MODELS_DIR = path.join(ROOT_DIR, "models");
const MODEL_PATH = path.join(MODELS_DIR, "mobilefacenet.tflite");
const MANIFEST_PATH = path.join(MODELS_DIR, "model_manifest.json");

const PORT = Number(process.env.ML_PORT || 5000);

function inspectModelStatus() {
  const manifest = existsSync(MANIFEST_PATH)
    ? (JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as Record<string, unknown>)
    : null;

  if (!existsSync(MODEL_PATH)) {
    return {
      ready: false,
      error: "File models/mobilefacenet.tflite tidak ditemukan.",
      manifest,
    };
  }

  const bytes = readFileSync(MODEL_PATH);
  const magic = bytes.subarray(4, 8).toString("ascii");
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  return {
    ready: magic === "TFL3" && bytes.length > 100_000,
    file: "models/mobilefacenet.tflite",
    magic,
    sizeBytes: bytes.length,
    sha256,
    manifest,
  };
}

function sendJson(
  res: http.ServerResponse,
  statusCode: number,
  body: Record<string, unknown>,
) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Access-Control-Allow-Origin": "*",
  });
  res.end(payload);
}

function sendHtml(res: http.ServerResponse, statusCode: number, html: string) {
  res.writeHead(statusCode, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Length": Buffer.byteLength(html),
  });
  res.end(html);
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > 2 * 1024 * 1024) {
        reject(new Error("Payload melebihi batas 2MB."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        reject(new Error("Format JSON tidak valid."));
      }
    });
    req.on("error", reject);
  });
}

function makeDemoEmbedding(seed: number, dim = 192): number[] {
  const vec: number[] = [];
  for (let i = 0; i < dim; i++) {
    vec.push(Math.sin((i + 1) * seed * 0.73) + Math.cos((i + 3) * seed * 0.31));
  }
  return l2Normalize(vec);
}

const DEMO_STUDENTS = [
  { name: "Alya Putri Ramadhani", className: "X IPA 1" },
  { name: "Bagas Pratama", className: "X IPA 1" },
  { name: "Fajar Nugroho", className: "XI IPA 1" },
  { name: "Gita Savitri", className: "XI IPA 1" },
  { name: "Jihan Aulia", className: "XII IPA 1" },
];
let demoCounter = 0;

const modelStatus = inspectModelStatus();

export const mlServer = http.createServer(async (req, res) => {
  const method = req.method ?? "GET";
  const url = (req.url ?? "/").split("?")[0];

  if (method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  // Dashboard Grafik Real-Time ML
  if (method === "GET" && (url === "/" || url === "/dashboard")) {
    sendHtml(res, 200, renderMlDashboardHtml());
    return;
  }

  if (method === "GET" && (url === "/health" || url === "/api/ml/health")) {
    sendJson(res, 200, {
      success: true,
      service: "sipsi-absensi-ml",
      dashboardUrl: `http://localhost:${PORT}/dashboard`,
      model: modelStatus,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (method === "GET" && url === "/api/ml/metrics") {
    sendJson(res, 200, {
      success: true,
      data: getMlMetricsSummary(),
    });
    return;
  }

  if (method === "POST" && url === "/api/ml/metrics/reset") {
    clearMlEvents();
    console.log("\n\x1b[33m[SIPSI-ML] Riwayat metrik & grafik demo telah direset.\x1b[0m");
    sendJson(res, 200, {
      success: true,
      message: "Riwayat grafik ML berhasil direset.",
    });
    return;
  }

  if (method === "POST" && url === "/api/ml/face/verify") {
    try {
      const start = performance.now();
      const body = await readJsonBody(req);
      const probe = body.probe as number[];
      const enrolled = body.enrolled as number[];
      const studentName =
        typeof body.studentName === "string" && body.studentName.trim()
          ? body.studentName.trim()
          : "Siswa SIPSI";
      const className =
        typeof body.className === "string" && body.className.trim()
          ? body.className.trim()
          : "SMAN 1 Bojonegara";
      const subjectName =
        typeof body.subjectName === "string" ? body.subjectName.trim() : undefined;

      const result = verifyFaceEmbedding(probe, enrolled);
      const elapsed = Math.max(1, Math.round(performance.now() - start));

      recordMlEvent({
        id: randomUUID(),
        timestamp: new Date().toISOString(),
        type: "verify",
        studentName,
        className,
        subjectName,
        matched: result.matched,
        modelType: result.modelType,
        embeddingDim: result.embeddingDim,
        confidence: result.confidence,
        cosineSimilarity: result.cosineSimilarity,
        euclideanDistance: result.euclideanDistance,
        threshold: result.threshold,
        inferenceMs: elapsed,
        reason: result.reason,
      });

      sendJson(res, 200, { success: true, data: result });
    } catch (err) {
      sendJson(res, 400, {
        success: false,
        message: err instanceof Error ? err.message : "Permintaan tidak valid.",
      });
    }
    return;
  }

  if (method === "POST" && url === "/api/ml/face/enroll-log") {
    try {
      const body = await readJsonBody(req);
      const studentName =
        typeof body.studentName === "string" && body.studentName.trim()
          ? body.studentName.trim()
          : "Siswa SIPSI";
      const className =
        typeof body.className === "string" && body.className.trim()
          ? body.className.trim()
          : "SMAN 1 Bojonegara";
      const embeddingDim = Number(body.embeddingDim || 192);
      const modelType =
        embeddingDim >= 64
          ? "mobilefacenet_tflite_192d"
          : "mlkit_landmark_12d";
      const qualityScore = Number(body.qualityScore || 0.94);

      const ev = recordMlEvent({
        id: randomUUID(),
        timestamp: new Date().toISOString(),
        type: "enroll",
        studentName,
        className,
        matched: true,
        modelType,
        embeddingDim,
        confidence: qualityScore,
        cosineSimilarity: 1,
        euclideanDistance: 0,
        threshold: 0.68,
        qualityScore,
        inferenceMs: Number(body.inferenceMs || 42),
        reason: `Template wajah ${embeddingDim}-D berhasil didaftarkan.`,
      });

      sendJson(res, 200, { success: true, data: ev });
    } catch (err) {
      sendJson(res, 400, {
        success: false,
        message: err instanceof Error ? err.message : "Permintaan tidak valid.",
      });
    }
    return;
  }

  if (method === "POST" && url === "/api/ml/face/demo-simulate") {
    try {
      const body = await readJsonBody(req);
      const scenario = String(body.scenario || "match");
      const student = DEMO_STUDENTS[demoCounter % DEMO_STUDENTS.length];
      demoCounter += 1;

      if (scenario === "enroll") {
        const q = Number((0.91 + (demoCounter % 7) * 0.01).toFixed(3));
        const ev = recordMlEvent({
          id: randomUUID(),
          timestamp: new Date().toISOString(),
          type: "enroll",
          studentName: student.name,
          className: student.className,
          matched: true,
          modelType: "mobilefacenet_tflite_192d",
          embeddingDim: 192,
          confidence: q,
          cosineSimilarity: 1,
          euclideanDistance: 0,
          threshold: 0.68,
          qualityScore: q,
          inferenceMs: 38 + (demoCounter % 15),
          reason: "Simulasi pendaftaran wajah 192-D berhasil.",
          isDemo: true,
        });
        sendJson(res, 200, {
          success: true,
          message: `Simulasi Daftar Wajah (${student.name}) muncul di Terminal & Grafik!`,
          data: ev,
        });
        return;
      }

      const start = performance.now();
      const base = makeDemoEmbedding(1.4 + demoCounter * 0.35, 192);
      const probe =
        scenario === "mismatch"
          ? makeDemoEmbedding(9.7 + demoCounter * 1.13, 192)
          : l2Normalize(
              base.map(
                (v, i) =>
                  v +
                  ((i % 2 === 0 ? 1 : -1) * (0.018 + (demoCounter % 4) * 0.008)),
              ),
            );

      const result = verifyFaceEmbedding(probe, base);
      const elapsed = Math.max(1, Math.round(performance.now() - start));

      const ev = recordMlEvent({
        id: randomUUID(),
        timestamp: new Date().toISOString(),
        type: "verify",
        studentName: student.name,
        className: student.className,
        subjectName: "Demo UAS ML",
        matched: result.matched,
        modelType: result.modelType,
        embeddingDim: result.embeddingDim,
        confidence: result.confidence,
        cosineSimilarity: result.cosineSimilarity,
        euclideanDistance: result.euclideanDistance,
        threshold: result.threshold,
        inferenceMs: elapsed,
        reason: result.reason,
        isDemo: true,
      });

      sendJson(res, 200, {
        success: true,
        message: result.matched
          ? `Simulasi COCOK (${(result.cosineSimilarity * 100).toFixed(1)}%) — cek Terminal & Grafik!`
          : `Simulasi DITOLAK (${(result.cosineSimilarity * 100).toFixed(1)}%) — cek Terminal & Grafik!`,
        data: ev,
      });
    } catch (err) {
      sendJson(res, 400, {
        success: false,
        message: err instanceof Error ? err.message : "Gagal menjalankan simulasi.",
      });
    }
    return;
  }

  if (method === "POST" && url === "/api/ml/face/enroll-centroid") {
    try {
      const body = await readJsonBody(req);
      const embeddings = body.embeddings as number[][];
      const weights = body.weights as number[] | undefined;
      if (!Array.isArray(embeddings) || embeddings.length === 0) {
        sendJson(res, 400, {
          success: false,
          message: "Field embeddings harus berupa array vektor wajah.",
        });
        return;
      }
      const centroid = computeCentroidEmbedding(embeddings, weights);
      sendJson(res, 200, {
        success: true,
        data: {
          descriptor: centroid,
          embeddingDim: centroid.length,
          modelType:
            centroid.length >= 64
              ? "mobilefacenet_tflite_192d"
              : "mlkit_landmark_12d",
        },
      });
    } catch (err) {
      sendJson(res, 400, {
        success: false,
        message: err instanceof Error ? err.message : "Permintaan tidak valid.",
      });
    }
    return;
  }

  sendJson(res, 404, {
    success: false,
    message: `Endpoint ML ${method} ${url} tidak ditemukan.`,
  });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mlServer.listen(PORT, () => {
    console.log("");
    console.log("\x1b[36m\x1b[1m╔══════════════════════════════════════════════════════════════════╗\x1b[0m");
    console.log("\x1b[36m\x1b[1m║   SIPSI ABSENSI — LIVE ML FACE ENGINE (MOBILEFACENET 192-D)      ║\x1b[0m");
    console.log("\x1b[36m╠══════════════════════════════════════════════════════════════════╣\x1b[0m");
    console.log(`\x1b[36m║\x1b[0m   Status Model  : \x1b[32m${modelStatus.ready ? "READY (TFL3 · 5.23 MB)" : "MISSING"}\x1b[0m`);
    console.log(`\x1b[36m║\x1b[0m   API Endpoint  : http://localhost:${PORT}/health`);
    console.log(`\x1b[36m║\x1b[0m   Grafik Live   : \x1b[33m\x1b[1mhttp://localhost:${PORT}/dashboard\x1b[0m`);
    console.log("\x1b[36m║\x1b[0m   Notifikasi    : Otomatis muncul di terminal ini tiap siswa scan");
    console.log("\x1b[36m╚══════════════════════════════════════════════════════════════════╝\x1b[0m");
    console.log("");
  });
}
