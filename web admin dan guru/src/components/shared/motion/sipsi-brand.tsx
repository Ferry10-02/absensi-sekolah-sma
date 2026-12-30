import { cn } from "@/utils";

interface SipsiBrandProps {
  compact?: boolean;
  showSubtitle?: boolean;
  tone?: "auto" | "light";
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Wordmark SIPSI ABSENSI berbasis tipografi dan elemen CSS sederhana.
 * Tidak diklaim sebagai logo resmi instansi sekolah.
 */
export function SipsiBrand({
  compact = false,
  showSubtitle = false,
  tone = "auto",
  size = "md",
  className,
}: SipsiBrandProps) {
  const isLightOnDark = tone === "light";

  const markSizes = {
    sm: "size-8 rounded-lg text-xs",
    md: "size-9 rounded-xl text-sm",
    lg: "size-12 rounded-2xl text-base",
  }[size];

  const titleSizes = {
    sm: "text-sm",
    md: "text-base",
    lg: "text-2xl",
  }[size];

  return (
    <div className={cn("inline-flex items-center gap-3 select-none", className)}>
      <span
        aria-hidden="true"
        className={cn(
          "relative flex shrink-0 items-center justify-center font-bold tracking-tight text-white shadow-theme-sm transition-transform duration-200",
          "bg-linear-to-br from-royal-500 via-brand-600 to-navy-800 ring-1 ring-white/15",
          markSizes,
        )}
      >
        <span className="relative z-1">SA</span>
        <span className="absolute inset-x-1.5 bottom-1 h-0.5 rounded-full bg-sky-300/80" />
      </span>

      {!compact && (
        <div className="flex flex-col leading-tight">
          <span
            className={cn(
              "font-bold tracking-tight",
              titleSizes,
              isLightOnDark
                ? "text-white"
                : "text-navy-900 dark:text-white/95",
            )}
          >
            SIPSI{" "}
            <span
              className={cn(
                "font-semibold",
                isLightOnDark
                  ? "text-sky-300"
                  : "text-royal-600 dark:text-brand-400",
              )}
            >
              ABSENSI
            </span>
          </span>
          {showSubtitle && (
            <span
              className={cn(
                "text-[11px] font-medium tracking-wide",
                isLightOnDark
                  ? "text-blue-100/75"
                  : "text-gray-500 dark:text-gray-400",
              )}
            >
              Sistem Informasi Presensi Sekolah
            </span>
          )}
        </div>
      )}
    </div>
  );
}
