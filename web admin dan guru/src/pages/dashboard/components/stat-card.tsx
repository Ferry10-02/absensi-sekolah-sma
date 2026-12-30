import { Badge } from "@/components/ui/badge";
import { useCountUp } from "@/hooks/use-count-up";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getStaggerStyle } from "@/lib/motion";
import { formatIndonesianNumber } from "@/services/dashboard-api";
import { cn } from "@/utils";
import { useEffect, useState, type ReactNode } from "react";

export type StatCardTone =
  | "royal"
  | "navy"
  | "emerald"
  | "amber"
  | "rose"
  | "sky";

export interface StatCardProps {
  index: number;
  label: string;
  value: number;
  subtitle: string;
  badgeText?: string;
  badgeColor?: "primary" | "success" | "warning" | "error" | "info" | "gray";
  progressPercent?: number;
  tone?: StatCardTone;
  icon: ReactNode;
  className?: string;
}

const TONE_STYLES: Record<
  StatCardTone,
  { iconBox: string; bar: string }
> = {
  royal: {
    iconBox:
      "bg-royal-50 text-royal-600 dark:bg-brand-500/15 dark:text-brand-400",
    bar: "from-royal-500 to-brand-400",
  },
  navy: {
    iconBox:
      "bg-slate-100 text-navy-800 dark:bg-white/8 dark:text-blue-200",
    bar: "from-navy-800 to-royal-500",
  },
  emerald: {
    iconBox:
      "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
    bar: "from-emerald-500 to-teal-400",
  },
  amber: {
    iconBox:
      "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400",
    bar: "from-amber-500 to-orange-400",
  },
  rose: {
    iconBox:
      "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400",
    bar: "from-rose-500 to-red-400",
  },
  sky: {
    iconBox: "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
    bar: "from-sky-500 to-royal-500",
  },
};

export function StatCard({
  index,
  label,
  value,
  subtitle,
  badgeText,
  badgeColor = "gray",
  progressPercent,
  tone = "royal",
  icon,
  className,
}: StatCardProps) {
  const reducedMotion = useReducedMotion();
  const animatedValue = useCountUp(value, { durationMs: 680 });
  const [barReady, setBarReady] = useState(reducedMotion);

  const clampedPercent =
    progressPercent === undefined
      ? undefined
      : Math.min(100, Math.max(0, progressPercent));

  useEffect(() => {
    if (reducedMotion || clampedPercent === undefined) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      setBarReady(true);
    });

    return () => {
      window.cancelAnimationFrame(frame);
    };
  }, [reducedMotion, clampedPercent]);

  const toneStyle = TONE_STYLES[tone];

  return (
    <div
      className={cn(
        "group/stat card-interactive relative overflow-hidden rounded-2xl border border-gray-200/90 bg-white p-5 dark:border-gray-800 dark:bg-white/3",
        !reducedMotion && "motion-fade-up",
        className,
      )}
      style={getStaggerStyle(index, {
        baseDelayMs: 30,
        stepMs: 55,
        reducedMotion,
      })}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 ease-out group-hover/stat:scale-105 group-hover/stat:-rotate-2 motion-reduce:transform-none",
            toneStyle.iconBox,
          )}
        >
          {icon}
        </div>

        {badgeText && (
          <Badge variant="light" color={badgeColor} size="sm">
            {badgeText}
          </Badge>
        )}
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400">
          {label}
        </p>
        <p className="mt-1.5 text-2xl font-bold tracking-tight text-navy-900 tabular-nums sm:text-[28px] dark:text-white/95">
          {formatIndonesianNumber(animatedValue)}
        </p>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {subtitle}
        </p>
      </div>

      {clampedPercent !== undefined && (
        <div className="mt-4">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
            <div
              role="progressbar"
              aria-label={`Proporsi ${label}`}
              aria-valuenow={Math.round(clampedPercent)}
              aria-valuemin={0}
              aria-valuemax={100}
              className={cn(
                "h-full rounded-full bg-linear-to-r transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                toneStyle.bar,
              )}
              style={{
                width: `${barReady || reducedMotion ? clampedPercent : 0}%`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
