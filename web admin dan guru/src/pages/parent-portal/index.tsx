import { PageMeta } from "@/components/shared/page-meta";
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
import {
  BellIcon,
  CallIcon,
  CheckCircleIcon,
  ClockIcon,
  OctagonAlertIcon,
  RegenerateIcon,
} from "@/icons";
import {
  fetchParentPortalFeed,
  type ParentPortalFeed,
} from "@/services/admin-attendance-api";
import { formatIndonesianDate } from "@/utils";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";

const STORAGE_PHONE_KEY = "sipsi_parent_portal_phone";

const STATUS_BADGE: Record<
  "hadir" | "terlambat" | "izin" | "sakit" | "tidak_hadir",
  { label: string; color: "success" | "warning" | "info" | "error" }
> = {
  hadir: { label: "Hadir", color: "success" },
  terlambat: { label: "Terlambat", color: "warning" },
  izin: { label: "Izin", color: "info" },
  sakit: { label: "Sakit", color: "info" },
  tidak_hadir: { label: "Alpa", color: "error" },
};

function playSoftNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.setValueAtTime(880, now + 0.12);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45);
  } catch {
    // Abaikan bila browser memblokir autoplay audio sebelum interaksi
  }
}

export default function ParentPortalPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialPhone =
    searchParams.get("hp") ||
    (typeof window !== "undefined"
      ? window.localStorage.getItem(STORAGE_PHONE_KEY) || ""
      : "");

  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [nisInput, setNisInput] = useState(searchParams.get("nis") || "");
  const [activePhone, setActivePhone] = useState(initialPhone);

  const [feed, setFeed] = useState<ParentPortalFeed | null>(null);
  const [loading, setLoading] = useState(Boolean(initialPhone));
  const [error, setError] = useState<string | null>(null);
  const [liveAlert, setLiveAlert] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [browserNotifPermission, setBrowserNotifPermission] = useState<string>(
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported",
  );

  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const firstLoadedRef = useRef(false);

  const loadFeed = useCallback(
    async (phone: string, nis: string, isPoll = false) => {
      if (!phone.trim()) return;
      if (!isPoll) {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await fetchParentPortalFeed({
          parentPhone: phone.trim(),
          nis: nis.trim() || undefined,
        });
        setFeed(data);
        setError(null);

        if (firstLoadedRef.current && isPoll) {
          const fresh = data.notifications.filter(
            (n) => !seenNotifIdsRef.current.has(n.id),
          );
          if (fresh.length > 0) {
            const latest = fresh[0];
            const statusText =
              STATUS_BADGE[latest.attendanceStatus]?.label ?? "Absensi";
            const alertTitle = `Notifikasi Absensi: ${latest.studentName} (${statusText})`;
            setLiveAlert({ title: alertTitle, message: latest.message });
            playSoftNotificationChime();

            if (
              "Notification" in window &&
              Notification.permission === "granted"
            ) {
              try {
                new Notification(alertTitle, {
                  body: latest.message,
                });
              } catch {
                // Abaikan pada browser tanpa constructor Notification langsung
              }
            }
          }
        }

        for (const n of data.notifications) {
          seenNotifIdsRef.current.add(n.id);
        }
        firstLoadedRef.current = true;
      } catch (err) {
        if (!isPoll) {
          setFeed(null);
          setError(
            err instanceof Error
              ? err.message
              : "Gagal membuka data pantau orang tua.",
          );
        }
      } finally {
        if (!isPoll) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!activePhone.trim()) return;
    seenNotifIdsRef.current = new Set();
    firstLoadedRef.current = false;
    void loadFeed(activePhone, nisInput, false);

    const timer = window.setInterval(() => {
      void loadFeed(activePhone, nisInput, true);
    }, 8_000);
    return () => window.clearInterval(timer);
  }, [activePhone, nisInput, loadFeed]);

  async function handleRequestBrowserNotif() {
    if (!("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setBrowserNotifPermission(perm);
    if (perm === "granted") {
      playSoftNotificationChime();
      new Notification("Notifikasi Orang Tua SIPSI Aktif", {
        body: "Anda akan langsung mendapat notifikasi saat putra/putri Anda melakukan presensi.",
      });
    }
  }

  function handleSubmitLookup(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = phoneInput.trim();
    if (!cleaned) return;
    window.localStorage.setItem(STORAGE_PHONE_KEY, cleaned);
    setSearchParams({ hp: cleaned });
    setActivePhone(cleaned);
  }

  function handleSwitchAccount() {
    window.localStorage.removeItem(STORAGE_PHONE_KEY);
    setSearchParams({});
    setActivePhone("");
    setFeed(null);
    setError(null);
    setLiveAlert(null);
  }

  return (
    <div className="min-h-svh bg-slate-50 dark:bg-gray-950">
      <PageMeta
        title="Portal Orang Tua & Notifikasi Absensi | SIPSI Absensi"
        description="Pantau kehadiran putra/putri Anda secara real-time berdasarkan nomor HP orang tua yang terdaftar oleh Admin sekolah."
      />

      {/* Hero Header */}
      <div className="bg-linear-to-br from-blue-900 via-blue-700 to-indigo-600 px-4 pt-6 pb-16 text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-lg font-black ring-1 ring-white/25">
              SA
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight sm:text-xl">
                Portal Orang Tua / Wali — SIPSI Absensi
              </h1>
              <p className="text-xs text-blue-100">
                {feed?.school.schoolName || "SMAN 1 Bojonegara"} · Notifikasi Kehadiran Real-Time
              </p>
            </div>
          </div>
          <Link
            to="/signin"
            className="rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/25 hover:bg-white/25"
          >
            Login Admin / Guru
          </Link>
        </div>
      </div>

      <div className="mx-auto -mt-10 max-w-4xl space-y-5 px-4 pb-16">
        {/* Banner Notifikasi Live saat Anak Baru Saja Absen */}
        {liveAlert && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-green-300 bg-green-50 p-4 shadow-md dark:border-green-500/30 dark:bg-green-950/60">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-600 text-white">
                <BellIcon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-green-900 dark:text-green-200">
                  {liveAlert.title}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-green-800 dark:text-green-300">
                  {liveAlert.message}
                </p>
              </div>
            </div>
            <Button
              size="xs"
              variant="outline"
              onClick={() => setLiveAlert(null)}
            >
              Tutup
            </Button>
          </div>
        )}

        {/* Form Masuk Orang Tua jika belum ada data */}
        {!feed && (
          <Card className="rounded-2xl shadow-lg">
            <CardHeader>
              <CardTitle className="text-lg font-bold">
                Pantau Kehadiran Putra / Putri Anda
              </CardTitle>
              <CardDescription>
                Masukkan <strong>Nomor HP / WhatsApp Orang Tua</strong> yang sudah dicantumkan oleh Admin sekolah pada Data Siswa.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitLookup} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      No. HP / WhatsApp Orang Tua{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <Input
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="Contoh: 081290011001"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      NIS Siswa (Opsional)
                    </label>
                    <Input
                      value={nisInput}
                      onChange={(e) => setNisInput(e.target.value)}
                      placeholder="24101001"
                    />
                  </div>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                    <OctagonAlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="default"
                  disabled={loading}
                  className="w-full sm:w-auto"
                >
                  {loading ? (
                    <span className="inline-flex items-center gap-2">
                      <Spinner className="h-4 w-4" /> Mencari data siswa...
                    </span>
                  ) : (
                    "Buka Notifikasi & Kehadiran Anak"
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Dashboard Pantau Orang Tua Live */}
        {feed && (
          <>
            {/* Status Orang Tua & Aktifkan Notifikasi HP/Browser */}
            <Card className="rounded-2xl shadow-md">
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge color="success" size="sm">
                      Pantau Live Aktif (otomatis tiap 8 detik)
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                      <CallIcon className="h-3.5 w-3.5" /> {feed.parentPhone}
                    </span>
                  </div>
                  <h2 className="text-lg font-extrabold text-gray-900 dark:text-white">
                    Selamat Datang, {feed.parentName}
                  </h2>
                  <p className="text-xs text-gray-500">
                    {feed.school.schoolName} · Semester {feed.school.semester}{" "}
                    {feed.school.academicYear}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {browserNotifPermission !== "granted" &&
                    browserNotifPermission !== "unsupported" && (
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => void handleRequestBrowserNotif()}
                      >
                        <BellIcon className="mr-1.5 h-4 w-4" />
                        Aktifkan Pop-Up Notifikasi
                      </Button>
                    )}
                  {browserNotifPermission === "granted" && (
                    <Badge color="info" size="sm">
                      <CheckCircleIcon className="mr-1 h-3.5 w-3.5" /> Pop-Up
                      Notifikasi Aktif
                    </Badge>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void loadFeed(activePhone, nisInput, false)}
                  >
                    <RegenerateIcon className="mr-1.5 h-4 w-4" />
                    Segarkan
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleSwitchAccount}
                  >
                    Ganti No. HP
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Kartu Putra/Putri */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {feed.children.map((child) => (
                <Card key={child.id} className="rounded-2xl">
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-extrabold text-gray-900 dark:text-white">
                          {child.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          Kelas {child.className} · NIS {child.nis}
                        </p>
                      </div>
                      <Badge
                        color={
                          child.summary.attendanceRate >= 90
                            ? "success"
                            : child.summary.attendanceRate >= 75
                              ? "warning"
                              : "error"
                        }
                        size="default"
                      >
                        {child.summary.attendanceRate.toFixed(0)}% Hadir
                      </Badge>
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-center text-xs">
                      <div className="rounded-xl bg-green-50 p-2 text-green-700 dark:bg-green-500/10 dark:text-green-300">
                        <div className="text-base font-extrabold">
                          {child.summary.hadir}
                        </div>
                        <div>Hadir</div>
                      </div>
                      <div className="rounded-xl bg-amber-50 p-2 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                        <div className="text-base font-extrabold">
                          {child.summary.terlambat}
                        </div>
                        <div>Telat</div>
                      </div>
                      <div className="rounded-xl bg-blue-50 p-2 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300">
                        <div className="text-base font-extrabold">
                          {child.summary.izin + child.summary.sakit}
                        </div>
                        <div>Izin/Sakit</div>
                      </div>
                      <div className="rounded-xl bg-red-50 p-2 text-red-700 dark:bg-red-500/10 dark:text-red-300">
                        <div className="text-base font-extrabold">
                          {child.summary.alpa}
                        </div>
                        <div>Alpa</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Pengumuman Resmi Sekolah */}
            {feed.announcements && feed.announcements.length > 0 && (
              <Card className="rounded-2xl border-royal-200/80 dark:border-royal-500/20">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base font-bold">
                    <BellIcon className="h-4 w-4 text-royal-600" />
                    Pengumuman Resmi Sekolah ({feed.announcements.length})
                  </CardTitle>
                  <CardDescription>
                    Informasi penting dari sekolah dan wali kelas putra/putri Anda.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {feed.announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-gray-900/50"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          color={ann.priority === "penting" ? "error" : "info"}
                          size="sm"
                        >
                          {ann.priority === "penting" ? "PENTING" : "Pengumuman"}
                        </Badge>
                        <Badge color="gray" size="sm">
                          {ann.targetClassName}
                        </Badge>
                        <span className="text-[11px] text-gray-500">
                          {ann.authorName}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-bold text-gray-900 dark:text-white">
                        {ann.title}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-gray-700 dark:text-gray-300">
                        {ann.content}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Feed Notifikasi Absensi Real-Time */}
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base font-bold">
                  <BellIcon className="h-4 w-4 text-brand-600" />
                  Notifikasi Absensi Masuk ({feed.notifications.length})
                </CardTitle>
                <CardDescription>
                  Muncul otomatis setiap kali putra/putri Anda melakukan presensi, terlambat, izin/sakit disetujui, atau alpa.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {feed.notifications.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-200 p-6 text-center text-xs text-gray-500 dark:border-gray-800">
                    Belum ada notifikasi baru. Biarkan halaman ini terbuka — begitu anak Anda check-in presensi di HP, notifikasi langsung muncul otomatis!
                  </div>
                ) : (
                  <div className="space-y-3">
                    {feed.notifications.map((n, idx) => {
                      const st = STATUS_BADGE[n.attendanceStatus];
                      return (
                        <div
                          key={n.id}
                          className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900/60"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Badge color={st.color} size="sm">
                                {st.label}
                              </Badge>
                              {idx === 0 && (
                                <Badge color="primary" size="sm">
                                  Terbaru
                                </Badge>
                              )}
                              <span className="text-xs font-bold text-gray-900 dark:text-white">
                                {n.studentName} · {n.subjectName}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                              <ClockIcon className="h-3.5 w-3.5" />
                              {formatIndonesianDate(n.date)} · {n.timeLabel} WIB
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-gray-700 dark:text-gray-300">
                            {n.message}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Riwayat Kehadiran Terakhir */}
            {feed.recentAttendance.length > 0 && (
              <Card className="rounded-2xl">
                <CardHeader>
                  <CardTitle className="text-base font-bold">
                    Riwayat Presensi Terakhir
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {feed.recentAttendance.map((rec) => {
                    const st = STATUS_BADGE[rec.status];
                    return (
                      <div
                        key={rec.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-100 bg-gray-50/70 px-3.5 py-2.5 text-xs dark:border-gray-800 dark:bg-gray-900/50"
                      >
                        <div>
                          <p className="font-bold text-gray-900 dark:text-white">
                            {rec.subjectName} — {rec.studentName}
                          </p>
                          <p className="text-gray-500">
                            {formatIndonesianDate(rec.date)}
                            {rec.checkInTime
                              ? ` · Check-in ${rec.checkInTime} WIB`
                              : ""}
                          </p>
                        </div>
                        <Badge color={st.color} size="sm">
                          {st.label}
                        </Badge>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}
