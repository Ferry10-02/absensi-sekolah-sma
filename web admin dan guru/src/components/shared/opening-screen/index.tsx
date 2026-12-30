import { SipsiBrand } from "@/components/shared/motion/sipsi-brand";
import { Button } from "@/components/ui/button";
import type { AuthStatus } from "@/contexts";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { OctagonAlertIcon } from "@/icons";
import { getStaggerStyle, MOTION_DURATION } from "@/lib/motion";
import { cn } from "@/utils";
import { useEffect, useState } from "react";

interface OpeningScreenProps {
  authStatus: AuthStatus;
  authError: string | null;
  onRetryAuth: () => void;
  onDismiss: () => void;
}

const SUBTITLE_WORDS = ["Sistem", "Informasi", "Presensi", "Sekolah"] as const;

export function OpeningScreen({
  authStatus,
  authError,
  onRetryAuth,
  onDismiss,
}: OpeningScreenProps) {
  const reducedMotion = useReducedMotion();
  const [visualElapsed, setVisualElapsed] = useState(false);

  const isAuthError = authStatus === "error";
  const isAuthResolved =
    authStatus === "authenticated" || authStatus === "unauthenticated";

  const visualDone = reducedMotion || isAuthError || visualElapsed;
  const isExiting = !reducedMotion && visualDone && isAuthResolved;

  // Durasi visual opening sekitar ~1,15 detik (tanpa menunggu tambahan bila auth sudah siap,
  // dan langsung dilewati bila prefers-reduced-motion aktif atau terjadi error).
  useEffect(() => {
    if (visualDone) {
      return;
    }

    const timer = window.setTimeout(() => {
      setVisualElapsed(true);
    }, MOTION_DURATION.openingVisual);

    return () => {
      window.clearTimeout(timer);
    };
  }, [visualDone]);

  // Transisi keluar lembut begitu visual pembuka dan pemeriksaan autentikasi selesai.
  useEffect(() => {
    if (!visualDone || !isAuthResolved) {
      return;
    }

    const exitTimer = window.setTimeout(
      onDismiss,
      reducedMotion ? 0 : MOTION_DURATION.openingExit,
    );

    return () => {
      window.clearTimeout(exitTimer);
    };
  }, [visualDone, isAuthResolved, reducedMotion, onDismiss]);

  const statusText =
    authStatus === "checking"
      ? "Memeriksa sesi autentikasi..."
      : authStatus === "authenticated"
        ? "Memuat ruang kerja SIPSI..."
        : authStatus === "unauthenticated"
          ? "Mengarahkan ke halaman login..."
          : "Pemeriksaan sesi mengalami kendala";

  return (
    <div
      role={isAuthError ? "alertdialog" : "status"}
      aria-live="polite"
      aria-label="Pembukaan aplikasi SIPSI Absensi"
      className={cn(
        "fixed inset-0 z-999999 flex items-center justify-center overflow-hidden px-6",
        "bg-linear-to-br from-navy-950 via-navy-900 to-navy-800 text-white",
        "transition-[opacity,transform] duration-300 ease-out motion-reduce:transition-none",
        isExiting
          ? "pointer-events-none scale-[1.015] -translate-y-1.5 opacity-0"
          : "scale-100 translate-y-0 opacity-100",
      )}
    >
      {/* Aksen cahaya radial halus di belakang konten utama (GPU only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-1/4 size-96 rounded-full bg-royal-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 left-1/4 size-88 rounded-full bg-sky-400/10 blur-3xl"
      />

      <div className="relative z-1 flex w-full max-w-md flex-col items-center text-center">
        {/* 1. Wordmark SIPSI ABSENSI fade-in + scale-up */}
        <div className={cn(!reducedMotion && "motion-scale-in")}>
          <SipsiBrand tone="light" size="lg" />
        </div>

        {/* 2. Garis grafis melintas lembut */}
        <div
          aria-hidden="true"
          className={cn(
            "mt-5 h-0.5 w-44 rounded-full bg-linear-to-r from-transparent via-sky-300 to-transparent",
            !reducedMotion && "motion-line-sweep",
          )}
          style={reducedMotion ? undefined : { animationDelay: "140ms" }}
        />

        {/* 3. Teks "Sistem Informasi Presensi Sekolah" dengan stagger */}
        <p className="mt-4 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-sm font-medium tracking-wide text-blue-100/85 sm:text-base">
          {SUBTITLE_WORDS.map((word, index) => (
            <span
              key={word}
              className={cn(!reducedMotion && "motion-fade-up")}
              style={getStaggerStyle(index, {
                baseDelayMs: 220,
                stepMs: 65,
                reducedMotion,
              })}
            >
              {word}
            </span>
          ))}
        </p>

        {/* 4. Kondisi Error: Jangan menutupi error dengan splash screen */}
        {isAuthError ? (
          <div className="motion-error-enter mt-7 w-full rounded-2xl border border-red-400/30 bg-white/8 p-5 text-start backdrop-blur-md">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-300">
                <OctagonAlertIcon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">
                  Gagal memverifikasi sesi
                </p>
                <p className="mt-1 text-xs leading-relaxed text-blue-100/80">
                  {authError ??
                    "Server autentikasi tidak dapat dijangkau saat ini."}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={onDismiss}
                className="border-white/20 bg-white/10 text-white hover:bg-white/15 hover:text-white"
              >
                Ke Halaman Login
              </Button>
              <Button size="sm" onClick={onRetryAuth}>
                Coba Lagi
              </Button>
            </div>
          </div>
        ) : (
          /* 5. Indikator loading nyata */
          <div
            className={cn(
              "mt-8 w-full max-w-xs",
              !reducedMotion && "motion-fade-up",
            )}
            style={reducedMotion ? undefined : { animationDelay: "360ms" }}
          >
            <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              {authStatus === "checking" ? (
                <span className="motion-progress-indeterminate absolute inset-y-0 left-0 w-2/5 rounded-full bg-linear-to-r from-sky-300 via-royal-500 to-sky-300" />
              ) : (
                <span
                  className="block h-full rounded-full bg-linear-to-r from-sky-300 to-royal-500 transition-[width] duration-300 ease-out"
                  style={{ width: visualDone ? "100%" : "72%" }}
                />
              )}
            </div>
            <p className="mt-2.5 text-xs font-medium text-blue-200/75">
              {statusText}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
