import {
  EmptyStateCard,
  ErrorStateCard,
} from "@/components/shared/motion/loading-states";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useTheme } from "@/contexts";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { AttendanceCompositionData } from "@/pages/dashboard/types";
import { formatIndonesianNumber } from "@/services/dashboard-api";
import { cn } from "@/utils";
import type { ApexOptions } from "apexcharts";
import { useMemo } from "react";
import Chart from "react-apexcharts";

interface AttendanceCompositionChartProps {
  data: AttendanceCompositionData | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const SEGMENTS: {
  key: keyof AttendanceCompositionData;
  label: string;
  color: string;
  dotClass: string;
}[] = [
  { key: "hadir", label: "Hadir", color: "#2554e8", dotClass: "bg-royal-500" },
  {
    key: "terlambat",
    label: "Terlambat",
    color: "#f59e0b",
    dotClass: "bg-amber-500",
  },
  {
    key: "izinSakit",
    label: "Izin / Sakit",
    color: "#0ea5e9",
    dotClass: "bg-sky-500",
  },
  {
    key: "tidakHadir",
    label: "Tidak Hadir",
    color: "#ef4444",
    dotClass: "bg-red-500",
  },
];

export function AttendanceCompositionChart({
  data,
  loading,
  error,
  onRetry,
}: AttendanceCompositionChartProps) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const isDark = theme === "dark";

  const series = useMemo(
    () =>
      data
        ? [data.hadir, data.terlambat, data.izinSakit, data.tidakHadir]
        : [0, 0, 0, 0],
    [data],
  );

  const total = series.reduce((sum, val) => sum + val, 0);
  const hadirPercent =
    total > 0 && data ? ((data.hadir / total) * 100).toFixed(1).replace(".", ",") : "0,0";

  const options = useMemo<ApexOptions>(() => {
    return {
      chart: {
        type: "donut",
        fontFamily: "Outfit, sans-serif",
        animations: {
          enabled: !reducedMotion,
          speed: 820,
          animateGradually: {
            enabled: !reducedMotion,
            delay: 110,
          },
          dynamicAnimation: {
            enabled: !reducedMotion,
            speed: 350,
          },
        },
      },
      labels: SEGMENTS.map((segment) => segment.label),
      colors: SEGMENTS.map((segment) => segment.color),
      stroke: {
        show: true,
        width: 3,
        colors: [isDark ? "#171f2e" : "#ffffff"],
      },
      dataLabels: { enabled: false },
      legend: { show: false },
      plotOptions: {
        pie: {
          expandOnClick: true,
          donut: {
            size: "72%",
            labels: {
              show: true,
              name: {
                show: true,
                fontSize: "12px",
                fontWeight: 500,
                color: isDark ? "#98A2B3" : "#667085",
                offsetY: -4,
              },
              value: {
                show: true,
                fontSize: "24px",
                fontWeight: 700,
                color: isDark ? "#F9FAFB" : "#0f1d3a",
                offsetY: 4,
                formatter: (val: string) =>
                  formatIndonesianNumber(Number(val) || 0),
              },
              total: {
                show: true,
                showAlways: true,
                label: "Tingkat Hadir",
                fontSize: "12px",
                fontWeight: 500,
                color: isDark ? "#98A2B3" : "#667085",
                formatter: () => `${hadirPercent}%`,
              },
            },
          },
        },
      },
      tooltip: {
        enabled: true,
        custom: ({ series: tooltipSeries, seriesIndex }) => {
          const segment = SEGMENTS[seriesIndex];
          const count = Number(tooltipSeries[seriesIndex] ?? 0);
          const pct =
            total > 0 ? ((count / total) * 100).toFixed(1).replace(".", ",") : "0,0";
          if (!segment) return "";

          return `
            <div class="min-w-36 space-y-1 text-xs">
              <div class="flex items-center gap-1.5 font-semibold text-navy-900 dark:text-white">
                <span class="inline-block size-2 rounded-full" style="background:${segment.color}"></span>
                <span>${segment.label}</span>
              </div>
              <div class="flex items-center justify-between gap-4 text-gray-600 dark:text-gray-300">
                <span>${formatIndonesianNumber(count)} siswa</span>
                <span class="font-semibold text-navy-900 dark:text-white">${pct}%</span>
              </div>
            </div>
          `;
        },
      },
    };
  }, [isDark, reducedMotion, total, hadirPercent]);

  const chartKey = `donut-${isDark ? "d" : "l"}-${reducedMotion ? "rm" : "m"}-${total}`;

  return (
    <Card
      className={cn(
        "flex h-full flex-col rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800",
        !reducedMotion && "motion-fade-up",
      )}
      style={reducedMotion ? undefined : { animationDelay: "190ms" }}
    >
      <CardHeader>
        <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
          Komposisi Kehadiran
        </CardTitle>
        <CardDescription>
          Proporsi status presensi siswa hari ini (jumlah &amp; persentase).
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-5">
        {loading ? (
          <div className="flex flex-col items-center gap-6 py-4" aria-busy="true">
            <Skeleton className="size-48 rounded-full" />
            <div className="grid w-full grid-cols-2 gap-3">
              <Skeleton className="h-14 rounded-xl" />
              <Skeleton className="h-14 rounded-xl" />
              <Skeleton className="h-14 rounded-xl" />
              <Skeleton className="h-14 rounded-xl" />
            </div>
          </div>
        ) : error ? (
          <ErrorStateCard
            title="Gagal memuat komposisi"
            description={error}
            onRetry={onRetry}
          />
        ) : !data || total === 0 ? (
          <EmptyStateCard
            title="Belum ada data presensi hari ini"
            description="Komposisi kehadiran akan muncul otomatis setelah presensi siswa tercatat."
          />
        ) : (
          <>
            <div className="mx-auto w-full max-w-64">
              <Chart
                key={chartKey}
                options={options}
                series={series}
                type="donut"
                height={235}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {SEGMENTS.map((segment) => {
                const count = data[segment.key];
                const pct =
                  total > 0
                    ? ((count / total) * 100).toFixed(1).replace(".", ",")
                    : "0,0";

                return (
                  <div
                    key={segment.key}
                    className="rounded-xl border border-gray-100 bg-gray-50/75 px-3 py-2.5 transition-colors duration-150 hover:border-gray-200 dark:border-gray-800 dark:bg-white/2 dark:hover:border-gray-700"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={cn("size-2.5 shrink-0 rounded-full", segment.dotClass)}
                      />
                      <span className="truncate text-xs font-medium text-gray-600 dark:text-gray-300">
                        {segment.label}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-base font-bold text-navy-900 tabular-nums dark:text-white/95">
                        {formatIndonesianNumber(count)}
                      </span>
                      <span className="text-xs font-medium text-gray-500 tabular-nums dark:text-gray-400">
                        {pct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
