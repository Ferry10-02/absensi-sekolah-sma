import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/contexts";
import {
  CallIcon,
  CheckCircleIcon,
  LogOutIcon,
  OctagonAlertIcon,
  RegenerateIcon,
  SendIcon,
} from "@/icons";
import {
  connectWhatsAppApi,
  disconnectWhatsAppApi,
  fetchWhatsAppStatus,
  sendWhatsAppTestApi,
  type WhatsAppBotStatus,
} from "@/services/admin-attendance-api";
import { useCallback, useEffect, useState } from "react";

export function WhatsAppConnectionCard() {
  const { toast } = useToast();
  const [status, setStatus] = useState<WhatsAppBotStatus>({
    state: "disconnected",
    qrDataUrl: null,
    connectedNumber: null,
    connectedName: null,
    lastError: null,
    updatedAt: "",
  });
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);

  const [testPhone, setTestPhone] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  const loadStatus = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await fetchWhatsAppStatus();
      setStatus(data);
    } catch {
      // Abaikan bila gagal polling sementara
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus(false);
  }, [loadStatus]);

  // Polling cepat setiap 2.5 detik saat sedang menghubungkan / menunggu scan QR
  useEffect(() => {
    const intervalMs =
      status.state === "connecting" || status.state === "qr" ? 2500 : 15000;
    const timer = window.setInterval(() => {
      void loadStatus(true);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [status.state, loadStatus]);

  async function handleConnect() {
    setActionBusy(true);
    try {
      const next = await connectWhatsAppApi();
      setStatus(next);
      toast({
        variant: "info",
        title: "Menyiapkan QR WhatsApp...",
        description:
          "Tunggu beberapa detik hingga kode QR tampil, lalu pindai lewat WhatsApp → Perangkat Tertaut.",
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal Memulai Koneksi WhatsApp",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan server.",
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDisconnect() {
    setActionBusy(true);
    try {
      const next = await disconnectWhatsAppApi();
      setStatus(next);
      toast({
        variant: "info",
        title: "WhatsApp Sekolah Diputuskan",
        description: "Sesi WhatsApp telah keluar dan dibersihkan dari server.",
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal Memutus Koneksi",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan server.",
      });
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSendTest(e: React.FormEvent) {
    e.preventDefault();
    if (!testPhone.trim()) return;
    setSendingTest(true);
    try {
      const res = await sendWhatsAppTestApi({ phone: testPhone.trim() });
      toast({
        variant: "success",
        title: "Pesan WA Uji Terkirim!",
        description: res.detail,
      });
      setTestPhone("");
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal Mengirim Pesan Uji WA",
        description:
          err instanceof Error ? err.message : "Periksa nomor WhatsApp tujuan.",
      });
    } finally {
      setSendingTest(false);
    }
  }

  const badgeMeta =
    status.state === "connected"
      ? { label: "Terhubung", color: "success" as const }
      : status.state === "qr"
        ? { label: "Scan QR Sekarang", color: "warning" as const }
        : status.state === "connecting"
          ? { label: "Menyambungkan...", color: "info" as const }
          : { label: "Belum Terhubung", color: "gray" as const };

  return (
    <Card className="border-green-200/80 dark:border-green-500/25">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <CallIcon className="h-4.5 w-4.5 text-green-600" />
            WhatsApp Sekolah Otomatis
          </CardTitle>
          <Badge color={badgeMeta.color} size="sm">
            {badgeMeta.label}
          </Badge>
        </div>
        <CardDescription>
          Scan QR 1x seperti WhatsApp Web (100% gratis). Setelah terhubung, setiap anak absen langsung terkirim chat WA otomatis ke orang tua!
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-xs text-gray-500">
            <Spinner className="h-4 w-4" /> Memeriksa status WhatsApp Sekolah...
          </div>
        ) : status.state === "connected" ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50/70 p-3.5 dark:border-green-500/30 dark:bg-green-500/10">
              <CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-bold text-green-900 dark:text-green-200">
                  {status.connectedName || "WhatsApp Sekolah"} Aktif
                </p>
                <p className="mt-0.5 text-green-800 dark:text-green-300">
                  Nomor Pengirim:{" "}
                  <strong>
                    {status.connectedNumber
                      ? `+${status.connectedNumber}`
                      : "Terhubung"}
                  </strong>
                </p>
                <p className="mt-1 text-[11px] text-green-700 dark:text-green-400">
                  Setiap siswa check-in, terlambat, izin disetujui, atau alpa, pesan WhatsApp langsung terkirim otomatis ke No. WA Orang Tua di Data Siswa.
                </p>
              </div>
            </div>

            {/* Form Uji Kirim Chat WhatsApp Langsung */}
            <form onSubmit={(e) => void handleSendTest(e)} className="space-y-2">
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                Uji Kirim Pesan WA ke Nomor Orang Tua / HP Anda
              </label>
              <div className="flex gap-2">
                <Input
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  disabled={sendingTest}
                  required
                />
                <Button
                  type="submit"
                  size="default"
                  disabled={sendingTest}
                  className="bg-green-600 text-white hover:bg-green-700"
                >
                  {sendingTest ? (
                    <Spinner className="h-4 w-4" />
                  ) : (
                    <>
                      <SendIcon className="mr-1.5 h-4 w-4" /> Tes WA
                    </>
                  )}
                </Button>
              </div>
            </form>

            <div className="flex justify-end border-t border-gray-100 pt-3 dark:border-gray-800">
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={actionBusy}
                onClick={() => void handleDisconnect()}
                className="border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400"
              >
                <LogOutIcon className="mr-1.5 h-3.5 w-3.5" />
                Putuskan WhatsApp
              </Button>
            </div>
          </div>
        ) : status.state === "qr" && status.qrDataUrl ? (
          <div className="space-y-3 text-center">
            <div className="mx-auto inline-block rounded-2xl border-2 border-green-300 bg-white p-3 shadow-sm">
              <img
                src={status.qrDataUrl}
                alt="QR Code WhatsApp Sekolah"
                className="h-56 w-56 object-contain"
              />
            </div>
            <div className="rounded-xl bg-gray-50 p-3 text-left text-xs text-gray-600 dark:bg-gray-900/60 dark:text-gray-300">
              <p className="font-bold text-gray-900 dark:text-white">
                Cara scan QR (sekali saja):
              </p>
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>Buka <strong>WhatsApp</strong> di HP Anda</li>
                <li>Ketuk menu <strong>⋮ → Perangkat Tertaut → Tautkan Perangkat</strong></li>
                <li>Arahkan kamera ke kode QR di atas</li>
              </ol>
            </div>
            <div className="flex justify-center gap-2">
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => void loadStatus(false)}
              >
                <RegenerateIcon className="mr-1 h-3.5 w-3.5" /> Muat Ulang QR
              </Button>
              <Button
                type="button"
                size="xs"
                variant="ghost"
                disabled={actionBusy}
                onClick={() => void handleDisconnect()}
              >
                Batal
              </Button>
            </div>
          </div>
        ) : status.state === "connecting" ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-xs text-gray-500">
            <Spinner className="h-6 w-6 text-green-600" />
            <p className="font-semibold text-gray-700 dark:text-gray-200">
              Menghubungkan ke server WhatsApp &amp; membuat kode QR...
            </p>
            <p>Biasanya membutuhkan 2–5 detik.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {status.lastError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                <OctagonAlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{status.lastError}</span>
              </div>
            )}

            <Button
              type="button"
              variant="default"
              disabled={actionBusy}
              onClick={() => void handleConnect()}
              className="w-full bg-green-600 text-white hover:bg-green-700"
            >
              {actionBusy ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner className="h-4 w-4" /> Memulai...
                </span>
              ) : (
                <span className="inline-flex items-center gap-2">
                  <CallIcon className="h-4 w-4" /> Hubungkan WhatsApp Sekolah
                  (Scan QR)
                </span>
              )}
            </Button>
            <p className="text-[11px] leading-relaxed text-gray-500">
              Gunakan nomor WhatsApp Admin/Sekolah sebagai pengirim otomatis. Tidak perlu daftar layanan berbayar.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
