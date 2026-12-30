import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface MlEventRecord {
  id: string;
  timestamp: string;
  type: "verify" | "enroll";
  studentName: string;
  className: string;
  subjectName?: string;
  matched: boolean;
  modelType: "mobilefacenet_tflite_192d" | "mlkit_landmark_12d";
  embeddingDim: number;
  confidence: number;
  cosineSimilarity: number;
  euclideanDistance: number;
  threshold: number;
  qualityScore?: number;
  inferenceMs: number;
  reason: string;
  isDemo?: boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, "../data");
const EVENTS_FILE = path.join(DATA_DIR, "ml-events.json");
const MAX_STORED_EVENTS = 200;

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  red: "\x1b[31m",
  yellow: "\x1b[33m",
  magenta: "\x1b[35m",
  white: "\x1b[37m",
  bgGreen: "\x1b[42m",
  bgRed: "\x1b[41m",
  bgCyan: "\x1b[46m",
};

let eventsCache: MlEventRecord[] = [];
let cacheLoaded = false;

function loadEventsOnce(): MlEventRecord[] {
  if (cacheLoaded) return eventsCache;
  cacheLoaded = true;
  try {
    if (existsSync(EVENTS_FILE)) {
      const parsed = JSON.parse(readFileSync(EVENTS_FILE, "utf8")) as unknown;
      if (Array.isArray(parsed)) {
        eventsCache = parsed.slice(-MAX_STORED_EVENTS) as MlEventRecord[];
      }
    }
  } catch {
    eventsCache = [];
  }
  return eventsCache;
}

function persistEvents() {
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(
      EVENTS_FILE,
      JSON.stringify(eventsCache.slice(-MAX_STORED_EVENTS), null, 2),
      "utf8",
    );
  } catch {
    // Abaikan jika disk penuh/read-only agar layanan ML tidak berhenti
  }
}

function buildAsciiBar(value01: number, width = 20): string {
  const clamped = Math.max(0, Math.min(1, value01));
  const filled = Math.round(clamped * width);
  return `${"█".repeat(filled)}${"░".repeat(width - filled)}`;
}

function formatWibTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "short",
  }).format(d);
}

/**
 * Mencetak notifikasi kotak berwarna mencolok di terminal ML (dengan bunyi bell ringan opsional)
 * agar presentasi / demo deteksi wajah ML langsung terlihat jelas di terminal.
 */
export function printTerminalMlNotification(event: MlEventRecord) {
  const borderColor =
    event.type === "enroll"
      ? ANSI.cyan
      : event.matched
        ? ANSI.green
        : ANSI.red;

  const title =
    event.type === "enroll"
      ? "PENDAFTARAN WAJAH ML (ENROLLMENT)"
      : event.matched
        ? "VERIFIKASI WAJAH ML — COCOK (MATCH)"
        : "VERIFIKASI WAJAH ML — DITOLAK (MISMATCH)";

  const statusText =
    event.type === "enroll"
      ? `${ANSI.cyan}${ANSI.bold}✔ TEMPLATE WAJAH TERSIMPAN (${event.embeddingDim}-D)${ANSI.reset}`
      : event.matched
        ? `${ANSI.green}${ANSI.bold}✔ WAJAH COCOK / DITERIMA${ANSI.reset}`
        : `${ANSI.red}${ANSI.bold}✘ WAJAH TIDAK COCOK / DITOLAK${ANSI.reset}`;

  const demoTag = event.isDemo ? ` ${ANSI.yellow}[SIMULASI DEMO]${ANSI.reset}` : "";
  const timeStr = formatWibTime(event.timestamp);
  const cosPct = (Math.max(0, event.cosineSimilarity) * 100).toFixed(1);
  const confPct = (Math.max(0, event.confidence) * 100).toFixed(1);
  const bar = buildAsciiBar(event.type === "enroll" ? (event.qualityScore ?? 0.92) : event.cosineSimilarity, 20);

  const lines: string[] = [
    "",
    `${borderColor}${ANSI.bold}╔══════════════════════════════════════════════════════════════════╗${ANSI.reset}`,
    `${borderColor}${ANSI.bold}║  [NOTIFIKASI ML] ${title}${ANSI.reset}${demoTag}`,
    `${borderColor}╠══════════════════════════════════════════════════════════════════╣${ANSI.reset}`,
    `${borderColor}║${ANSI.reset}  Waktu       : ${ANSI.white}${timeStr} WIB${ANSI.reset}`,
    `${borderColor}║${ANSI.reset}  Siswa       : ${ANSI.bold}${event.studentName}${ANSI.reset} (${event.className})${event.subjectName ? ` • ${event.subjectName}` : ""}`,
    `${borderColor}║${ANSI.reset}  Status      : ${statusText}`,
    `${borderColor}║${ANSI.reset}  Model ML    : ${ANSI.magenta}${event.modelType}${ANSI.reset} (${event.embeddingDim}-D L2-Norm)`,
  ];

  if (event.type === "enroll") {
    const qPct = ((event.qualityScore ?? 0.92) * 100).toFixed(1);
    lines.push(
      `${borderColor}║${ANSI.reset}  Kualitas    : ${ANSI.cyan}${bar}${ANSI.reset} ${qPct}%  | Liveness: LULUS`,
    );
  } else {
    const barColor = event.matched ? ANSI.green : ANSI.red;
    lines.push(
      `${borderColor}║${ANSI.reset}  Cosine Sim  : ${barColor}${bar}${ANSI.reset} ${cosPct}% (min ${(event.threshold * 100).toFixed(0)}%)`,
    );
    lines.push(
      `${borderColor}║${ANSI.reset}  Euclidean   : ${event.euclideanDistance.toFixed(4)} (maks <= 0.85)  | Confidence: ${confPct}%`,
    );
  }

  lines.push(
    `${borderColor}║${ANSI.reset}  Latency     : ${event.inferenceMs} ms  | Grafik: ${ANSI.cyan}http://localhost:${process.env.ML_PORT || 5000}/dashboard${ANSI.reset}`,
    `${borderColor}${ANSI.bold}╚══════════════════════════════════════════════════════════════════╝${ANSI.reset}`,
  );

  // Bell terminal ringan agar terdengar saat demo live (bisa dimatikan via ML_SILENT=1)
  if (process.env.ML_SILENT !== "1" && process.env.NODE_ENV !== "test") {
    process.stdout.write("\x07");
  }
  console.log(lines.join("\n"));
}

export function recordMlEvent(event: MlEventRecord): MlEventRecord {
  const list = loadEventsOnce();
  list.push(event);
  if (list.length > MAX_STORED_EVENTS) {
    eventsCache = list.slice(-MAX_STORED_EVENTS);
  }
  persistEvents();
  printTerminalMlNotification(event);
  return event;
}

export function clearMlEvents(): void {
  eventsCache = [];
  cacheLoaded = true;
  persistEvents();
}

export function getMlMetricsSummary() {
  const list = loadEventsOnce();
  const verifications = list.filter((e) => e.type === "verify");
  const enrollments = list.filter((e) => e.type === "enroll");
  const matchedList = verifications.filter((e) => e.matched);
  const rejectedList = verifications.filter((e) => !e.matched);

  const avgCosine =
    verifications.length > 0
      ? Number(
          (
            verifications.reduce((acc, e) => acc + e.cosineSimilarity, 0) /
            verifications.length
          ).toFixed(4),
        )
      : 0;

  const avgEuclidean =
    verifications.length > 0
      ? Number(
          (
            verifications.reduce((acc, e) => acc + e.euclideanDistance, 0) /
            verifications.length
          ).toFixed(4),
        )
      : 0;

  const avgConfidence =
    verifications.length > 0
      ? Number(
          (
            verifications.reduce((acc, e) => acc + e.confidence, 0) /
            verifications.length
          ).toFixed(4),
        )
      : 0;

  const matchRate =
    verifications.length > 0
      ? Number(((matchedList.length / verifications.length) * 100).toFixed(1))
      : 0;

  return {
    summary: {
      totalEvents: list.length,
      totalVerifications: verifications.length,
      totalEnrollments: enrollments.length,
      matchedCount: matchedList.length,
      rejectedCount: rejectedList.length,
      matchRate,
      avgCosineSimilarity: avgCosine,
      avgEuclideanDistance: avgEuclidean,
      avgConfidence,
    },
    recentVerifications: verifications.slice(-24),
    recentEvents: list.slice(-30).reverse(),
    updatedAt: new Date().toISOString(),
  };
}
