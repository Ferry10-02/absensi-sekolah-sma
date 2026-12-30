import { useToast, type ToastVariant } from "@/contexts";
import {
  AlertIcon,
  CheckCircleIcon,
  InfoCircleIcon,
  OctagonAlertIcon,
  XIcon,
} from "@/icons";
import { cn } from "@/utils";
import type { ReactNode } from "react";

const VARIANT_STYLES: Record<
  ToastVariant,
  { container: string; iconWrap: string; icon: ReactNode }
> = {
  info: {
    container:
      "border-royal-200/90 bg-white/95 text-navy-900 dark:border-brand-500/30 dark:bg-[#162033]/95 dark:text-white",
    iconWrap:
      "bg-royal-50 text-royal-600 dark:bg-brand-500/20 dark:text-brand-300",
    icon: <InfoCircleIcon className="size-4.5" />,
  },
  success: {
    container:
      "border-emerald-200/90 bg-white/95 text-navy-900 dark:border-emerald-500/30 dark:bg-[#162033]/95 dark:text-white",
    iconWrap:
      "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400",
    icon: <CheckCircleIcon className="size-4.5" />,
  },
  warning: {
    container:
      "border-amber-200/90 bg-white/95 text-navy-900 dark:border-amber-500/30 dark:bg-[#162033]/95 dark:text-white",
    iconWrap:
      "bg-amber-50 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400",
    icon: <AlertIcon className="size-4.5" />,
  },
  error: {
    container:
      "border-red-200/90 bg-white/95 text-navy-900 dark:border-red-500/30 dark:bg-[#162033]/95 dark:text-white",
    iconWrap: "bg-red-50 text-red-600 dark:bg-red-500/20 dark:text-red-400",
    icon: <OctagonAlertIcon className="size-4.5" />,
  },
};

export function ToastViewport() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifikasi sistem"
      className="pointer-events-none fixed inset-e-4 bottom-4 z-9999 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5 sm:inset-e-6 sm:bottom-6 print:hidden"
    >
      {toasts.map((item) => {
        const style = VARIANT_STYLES[item.variant];
        return (
          <div
            key={item.id}
            role={item.variant === "error" ? "alert" : "status"}
            className={cn(
              "motion-fade-up pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-theme-lg backdrop-blur-md",
              style.container,
            )}
          >
            <div
              className={cn(
                "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl",
                style.iconWrap,
              )}
            >
              {style.icon}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{item.title}</p>
              {item.description && (
                <p className="mt-0.5 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                  {item.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              aria-label="Tutup notifikasi"
              className="rounded-lg p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <XIcon className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
