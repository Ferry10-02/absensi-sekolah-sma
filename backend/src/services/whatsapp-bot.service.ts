import fs from "node:fs";
import path from "node:path";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from "@whiskeysockets/baileys";
import pino from "pino";
import QRCode from "qrcode";

export type WhatsAppConnectionState =
  | "disconnected"
  | "connecting"
  | "qr"
  | "connected";

export interface WhatsAppBotStatusDto {
  state: WhatsAppConnectionState;
  qrDataUrl: string | null;
  connectedNumber: string | null;
  connectedName: string | null;
  lastError: string | null;
  updatedAt: string;
}

const SESSION_DIR = path.resolve(process.cwd(), ".wa-session");

let activeSocket: WASocket | null = null;
let isStarting = false;
let manualDisconnect = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempts = 0;

let botStatus: WhatsAppBotStatusDto = {
  state: "disconnected",
  qrDataUrl: null,
  connectedNumber: null,
  connectedName: null,
  lastError: null,
  updatedAt: new Date().toISOString(),
};

function setStatus(patch: Partial<WhatsAppBotStatusDto>) {
  botStatus = {
    ...botStatus,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function hasSavedCredentials(): boolean {
  try {
    return fs.existsSync(path.join(SESSION_DIR, "creds.json"));
  } catch {
    return false;
  }
}

function wipeSessionDirectory() {
  try {
    if (fs.existsSync(SESSION_DIR)) {
      fs.rmSync(SESSION_DIR, { recursive: true, force: true });
    }
  } catch {
    // Abaikan jika folder sedang terkunci sementara
  }
}

function cleanupSocket() {
  if (!activeSocket) return;
  try {
    activeSocket.ev.removeAllListeners("connection.update");
    activeSocket.ev.removeAllListeners("creds.update");
    activeSocket.end(undefined);
  } catch {
    // Abaikan error penutupan socket
  }
  activeSocket = null;
}

export function getWhatsAppBotStatus(): WhatsAppBotStatusDto {
  return { ...botStatus };
}

export function isWhatsAppBotConnected(): boolean {
  return botStatus.state === "connected" && activeSocket !== null;
}

export function initWhatsAppBotIfSavedSession(): void {
  if (process.env.NODE_ENV === "test") return;
  if (!hasSavedCredentials()) return;
  console.info(
    "[SIPSI WhatsApp] Sesi tersimpan ditemukan, menyambungkan ulang WhatsApp Sekolah...",
  );
  void connectWhatsAppBot();
}

export async function connectWhatsAppBot(): Promise<WhatsAppBotStatusDto> {
  if (process.env.NODE_ENV === "test") {
    return getWhatsAppBotStatus();
  }
  if (isWhatsAppBotConnected()) {
    return getWhatsAppBotStatus();
  }
  if (isStarting) {
    return getWhatsAppBotStatus();
  }

  isStarting = true;
  manualDisconnect = false;
  clearReconnectTimer();
  cleanupSocket();

  setStatus({
    state: "connecting",
    qrDataUrl: null,
    lastError: null,
  });

  try {
    fs.mkdirSync(SESSION_DIR, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);

    let version: [number, number, number] | undefined;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch {
      // Gunakan versi bawaan Baileys jika fetch versi gagal
    }

    const sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: "silent" }),
      browser: Browsers.ubuntu("SIPSI Absensi Sekolah"),
      syncFullHistory: false,
      markOnlineOnConnect: false,
      connectTimeoutMs: 25_000,
    });

    activeSocket = sock;
    sock.ev.on("creds.update", () => {
      void saveCreds();
    });

    sock.ev.on("connection.update", (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        reconnectAttempts = 0;
        void QRCode.toDataURL(qr, { width: 280, margin: 2 })
          .then((dataUrl) => {
            setStatus({
              state: "qr",
              qrDataUrl: dataUrl,
              lastError: null,
            });
          })
          .catch(() => {
            setStatus({
              state: "qr",
              qrDataUrl: null,
              lastError: "Gagal membuat gambar QR WhatsApp.",
            });
          });
      }

      if (connection === "open") {
        reconnectAttempts = 0;
        const rawId = sock.user?.id ?? "";
        const phoneDigits = rawId.split(":")[0]?.split("@")[0] ?? "";
        const displayName = sock.user?.name || "WhatsApp Sekolah";
        console.info(
          `[SIPSI WhatsApp] Terhubung sebagai ${displayName} (+${phoneDigits})`,
        );
        setStatus({
          state: "connected",
          qrDataUrl: null,
          connectedNumber: phoneDigits || null,
          connectedName: displayName,
          lastError: null,
        });
      }

      if (connection === "close") {
        const statusCode = (
          lastDisconnect?.error as { output?: { statusCode?: number } } | undefined
        )?.output?.statusCode;

        cleanupSocket();

        if (manualDisconnect) {
          setStatus({
            state: "disconnected",
            qrDataUrl: null,
            connectedNumber: null,
            connectedName: null,
            lastError: null,
          });
          return;
        }

        if (statusCode === DisconnectReason.loggedOut) {
          wipeSessionDirectory();
          setStatus({
            state: "disconnected",
            qrDataUrl: null,
            connectedNumber: null,
            connectedName: null,
            lastError:
              "Perangkat WhatsApp terputus/keluar dari HP. Silakan hubungkan & scan QR kembali.",
          });
          return;
        }

        // Baileys biasanya mengirim restartRequired (515) tepat setelah scan QR -> langsung sambung ulang
        const shouldRetry =
          statusCode === DisconnectReason.restartRequired ||
          hasSavedCredentials() ||
          reconnectAttempts < 3;

        if (shouldRetry) {
          reconnectAttempts += 1;
          setStatus({
            state: "connecting",
            qrDataUrl: null,
            lastError: null,
          });
          clearReconnectTimer();
          reconnectTimer = setTimeout(() => {
            void connectWhatsAppBot();
          }, 1500);
        } else {
          setStatus({
            state: "disconnected",
            qrDataUrl: null,
            connectedNumber: null,
            connectedName: null,
            lastError:
              "Gagal terhubung ke server WhatsApp. Periksa koneksi internet laptop lalu coba lagi.",
          });
        }
      }
    });
  } catch (err) {
    cleanupSocket();
    setStatus({
      state: "disconnected",
      qrDataUrl: null,
      connectedNumber: null,
      connectedName: null,
      lastError:
        err instanceof Error
          ? err.message
          : "Gagal memulai layanan WhatsApp Sekolah.",
    });
  } finally {
    isStarting = false;
  }

  return getWhatsAppBotStatus();
}

export async function disconnectWhatsAppBot(): Promise<WhatsAppBotStatusDto> {
  manualDisconnect = true;
  clearReconnectTimer();
  const current = activeSocket;
  if (current) {
    try {
      await current.logout();
    } catch {
      // Tetap lanjut hapus sesi lokal
    }
  }
  cleanupSocket();
  wipeSessionDirectory();
  setStatus({
    state: "disconnected",
    qrDataUrl: null,
    connectedNumber: null,
    connectedName: null,
    lastError: null,
  });
  return getWhatsAppBotStatus();
}

export async function sendWhatsAppBotMessage(
  normalizedPhone: string,
  message: string,
): Promise<{ ok: boolean; detail: string }> {
  if (!isWhatsAppBotConnected() || !activeSocket) {
    return {
      ok: false,
      detail: "WhatsApp Sekolah belum terhubung (scan QR di Pengaturan Admin).",
    };
  }

  const digits = normalizedPhone.replace(/[^\d]/g, "");
  if (digits.length < 9) {
    return { ok: false, detail: "Nomor WhatsApp orang tua tidak valid." };
  }

  try {
    let targetJid = `${digits}@s.whatsapp.net`;
    try {
      const check = await activeSocket.onWhatsApp(digits);
      const first = Array.isArray(check) ? check[0] : undefined;
      if (first && first.exists === false) {
        return {
          ok: false,
          detail: `Nomor +${digits} tidak terdaftar di WhatsApp.`,
        };
      }
      if (first?.jid) {
        targetJid = first.jid;
      }
    } catch {
      // Tetap lanjutkan pengiriman langsung ke targetJid standar
    }

    await activeSocket.sendMessage(targetJid, { text: message });
    return {
      ok: true,
      detail: `Terkirim otomatis ke WhatsApp (+${digits})`,
    };
  } catch (err) {
    return {
      ok: false,
      detail:
        err instanceof Error
          ? `Gagal kirim WA: ${err.message.slice(0, 120)}`
          : "Gagal mengirim pesan melalui WhatsApp Sekolah.",
    };
  }
}
