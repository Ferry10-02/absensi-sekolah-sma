import { SipsiBrand } from "@/components/shared/motion/sipsi-brand";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { cn } from "@/utils";
import { Outlet } from "react-router";
import ThemeToggler from "./theme-toggler";

export default function AuthLayout() {
  const reducedMotion = useReducedMotion();

  return (
    <div className="relative min-h-svh w-full overflow-hidden bg-linear-to-br from-slate-50 via-royal-50/75 to-blue-100/50 dark:from-navy-950 dark:via-navy-900 dark:to-gray-950">
      {/* Maksimal 2 elemen dekoratif ringan berbasis transform & opacity */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -top-24 -left-24 size-96 rounded-full bg-royal-500/12 blur-3xl dark:bg-royal-500/20",
          !reducedMotion && "motion-orb-drift",
        )}
      />
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute -right-24 -bottom-24 size-104 rounded-full bg-sky-400/14 blur-3xl dark:bg-sky-500/12",
          !reducedMotion && "motion-orb-drift",
        )}
        style={reducedMotion ? undefined : { animationDelay: "-7s" }}
      />

      <div className="relative z-1 mx-auto flex min-h-svh w-full max-w-6xl flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div
          className={cn(
            "mb-7 flex flex-col items-center text-center",
            !reducedMotion && "motion-fade-up",
          )}
        >
          <SipsiBrand showSubtitle size="lg" />
        </div>

        <Outlet />

        <p className="mt-8 text-center text-xs text-gray-500 dark:text-gray-400">
          Portal Web khusus Admin &amp; Guru &middot; Presensi Siswa melalui
          aplikasi mobile SIPSI Flutter
        </p>
      </div>

      <div className="fixed inset-e-5 bottom-5 z-50">
        <ThemeToggler />
      </div>
    </div>
  );
}
