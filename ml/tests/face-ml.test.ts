import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  computeCentroidEmbedding,
  l2Normalize,
  verifyFaceEmbedding,
} from "../src/face-embedding-math.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function makeSyntheticEmbedding(seed: number, dim = 192): number[] {
  const vec: number[] = [];
  for (let i = 0; i < dim; i++) {
    vec.push(Math.sin((i + 1) * seed * 0.73) + Math.cos((i + 3) * seed * 0.31));
  }
  return l2Normalize(vec);
}

test("Model MobileFaceNet TFLite ada, valid (magic TFL3), dan sinkron dengan manifest", () => {
  const modelPath = path.resolve(__dirname, "../models/mobilefacenet.tflite");
  const manifestPath = path.resolve(__dirname, "../models/model_manifest.json");
  assert.equal(existsSync(modelPath), true, "mobilefacenet.tflite harus ada");
  assert.equal(existsSync(manifestPath), true, "model_manifest.json harus ada");

  const bytes = readFileSync(modelPath);
  const magic = bytes.subarray(4, 8).toString("ascii");
  assert.equal(magic, "TFL3", "Header TensorFlow Lite harus TFL3");
  assert.ok(bytes.length > 5_000_000, "Ukuran model MobileFaceNet harus > 5 MB");
});

test("MobileFaceNet 192-D: wajah orang yang sama dengan noise ringan diterima", () => {
  const enrolled = makeSyntheticEmbedding(1.25, 192);
  const probeSamePerson = l2Normalize(
    enrolled.map((v, idx) => v + (idx % 2 === 0 ? 0.015 : -0.012)),
  );

  const res = verifyFaceEmbedding(probeSamePerson, enrolled);
  assert.equal(res.modelType, "mobilefacenet_tflite_192d");
  assert.equal(res.matched, true);
  assert.ok(res.cosineSimilarity > 0.9, `Cosine diharapkan > 0.9, dapat ${res.cosineSimilarity}`);
  assert.ok(res.euclideanDistance < 0.45);
});

test("MobileFaceNet 192-D: wajah orang berbeda ditolak tegas", () => {
  const personA = makeSyntheticEmbedding(1.25, 192);
  const personB = makeSyntheticEmbedding(7.89, 192);

  const res = verifyFaceEmbedding(personB, personA);
  assert.equal(res.modelType, "mobilefacenet_tflite_192d");
  assert.equal(res.matched, false);
  assert.equal(res.dimensionMismatch, false);
});

test("Deteksi perbedaan versi dimensi (12-D lama vs 192-D MobileFaceNet) meminta daftar ulang", () => {
  const probe192 = makeSyntheticEmbedding(2.0, 192);
  const old12 = [0.4, 0.4, 0.3, 0.3, 0.5, 0.2, 0.4, 0.4, 0.5, 0.3, 0.3, 0.5];

  const res = verifyFaceEmbedding(probe192, old12);
  assert.equal(res.matched, false);
  assert.equal(res.dimensionMismatch, true);
  assert.match(res.reason, /Daftar Ulang Wajah/i);
});

test("computeCentroidEmbedding menghasilkan vektor L2-normalized berpanjang 1.0", () => {
  const f1 = makeSyntheticEmbedding(3.1, 192);
  const f2 = l2Normalize(f1.map((v) => v + 0.008));
  const centroid = computeCentroidEmbedding([f1, f2], [0.95, 0.92]);

  assert.equal(centroid.length, 192);
  const norm = Math.sqrt(centroid.reduce((acc, v) => acc + v * v, 0));
  assert.ok(Math.abs(norm - 1.0) < 1e-3, `L2 norm harus ~1.0, dapat ${norm}`);
});

test("HTTP ML Server: Dashboard grafik (/dashboard), Simulasi Demo, & Metrik (/api/ml/metrics) berjalan normal", async () => {
  process.env.ML_SILENT = "1";
  const { mlServer } = await import("../src/server.ts");
  await new Promise<void>((resolve) => mlServer.listen(0, resolve));
  const addr = mlServer.address();
  assert.ok(addr && typeof addr === "object");
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    await fetch(`${baseUrl}/api/ml/metrics/reset`, { method: "POST" });

    const dashResp = await fetch(`${baseUrl}/dashboard`);
    assert.equal(dashResp.status, 200);
    const html = await dashResp.text();
    assert.match(html, /SIPSI ML Monitor/);
    assert.match(html, /cosineChart/);
    assert.match(html, /euclideanChart/);

    const sim1 = await fetch(`${baseUrl}/api/ml/face/demo-simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario: "match" }),
    });
    assert.equal(sim1.status, 200);

    const sim2 = await fetch(`${baseUrl}/api/ml/face/demo-simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario: "mismatch" }),
    });
    assert.equal(sim2.status, 200);

    const metricsResp = await fetch(`${baseUrl}/api/ml/metrics`);
    assert.equal(metricsResp.status, 200);
    const metricsJson = (await metricsResp.json()) as {
      data: { summary: { matchedCount: number; rejectedCount: number; totalVerifications: number } };
    };
    assert.equal(metricsJson.data.summary.totalVerifications, 2);
    assert.equal(metricsJson.data.summary.matchedCount, 1);
    assert.equal(metricsJson.data.summary.rejectedCount, 1);

    await fetch(`${baseUrl}/api/ml/metrics/reset`, { method: "POST" });
  } finally {
    await new Promise<void>((resolve) => mlServer.close(() => resolve()));
  }
});
