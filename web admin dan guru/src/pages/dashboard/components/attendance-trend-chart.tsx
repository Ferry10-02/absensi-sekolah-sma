import {
  EmptyStateCard,
  ErrorStateCard,
} from "@/components/shared/motion/loading-states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useTheme } from "@/contexts";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type {
  AttendanceTrendPoint,
  TrendRangePreset,
} from "@/pages/dashboard/types";
import {
  formatIndonesianDate,
  formatIndonesianNumber,
} from "@/services/dashboard-api";
import { cn } from "@/utils";
import type { ApexOptions } from "apexcharts";
import { useMemo } from "react";
import Chart from "react-apexcharts";

interface AttendanceTrendChartProps {
  data: AttendanceTrendPoint[];
  range: TrendRangePreset;
  startDate: string;
  endDate: string;
  loading: boolean;
  error: string | null;
  onRangeChange: (nextRange: TrendRangePreset) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onRetry: () => void;
}

const PRESET_OPTIONS: { value: TrendRangePreset; label: string }[] = [
  { value: "7d", label: "7 Hari" },
  { value: "30d", label: "30 Hari" },
  { value: "custom", label: "Rentang Tanggal" },
];

export function AttendanceTrendChart({
  data,
  range,
  startDate,
  endDate,
  loading,
  error,
  onRangeChange,
  onStartDateChange,
  onEndDateChange,
  onRetry,
}: AttendanceTrendChartProps) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const isDark = theme === "dark";

  const series = useMemo(
    () => [
      {
        name: "Hadir",
        data: data.map((point) => point.hadir),
      },
      {
        name: "Terlambat",
        data: data.map((point) => point.terlambat),
      },
      {
        name: "Tidak Hadir",
        data: data.map((point) => point.tidakHadir),
      },
    ],
    [data],
  );

  const options = useMemo<ApexOptions>(() => {
    const labelColor = isDark ? "#98A2B3" : "#667085";
    const gridColor = isDark ? "rgba(255,255,255,0.06)" : "#F2F4F7";

    return {
      chart: {
        type: "area",
        fontFamily: "Outfit, sans-serif",
        toolbar: { show: false },
        zoom: { enabled: false },
        animations: {
          enabled: !reducedMotion,
          speed: 850,
          animateGradually: {
            enabled: !reducedMotion,
            delay: 85,
          },
          dynamicAnimation: {
            enabled: !reducedMotion,
            speed: 360,
          },
        },
      },
      colors: ["#2554e8", "#f59e0b", "#ef4444"],
      stroke: {
        curve: "smooth",
        width: [3, 2.25, 2],
      },
      fill: {
        type: "gradient",
        gradient: {
          shadeIntensity: 1,
          opacityFrom: isDark ? 0.34 : 0.24,
          opacityTo: 0.02,
          stops: [0, 92, 100],
        },
      },
      dataLabels: { enabled: false },
      markers: {
        size: data.length <= 10 ? 4 : 0,
        strokeWidth: 2.5,
        strokeColors: isDark ? "#101828" : "#ffffff",
        hover: {
          size: 6,
          sizeOffset: 2,
        },
      },
      grid: {
        borderColor: gridColor,
        strokeDashArray: 4,
        padding: { top: 4, right: 8, left: 4, bottom: 0 },
        xaxis: { lines: { show: false } },
        yaxis: { lines: { show: true } },
      },
      xaxis: {
        categories: data.map((point) => point.label),
        axisBorder: { show: false },
        axisTicks: { show: false },
        tickAmount: data.length > 12 ? 8 : undefined,
        labels: {
          style: {
            colors: labelColor,
            fontSize: "12px",
          },
        },
        crosshairs: {
          stroke: {
            color: isDark ? "rgba(117,146,255,0.35)" : "rgba(37,84,232,0.28)",
            width: 1,
            dashArray: 3,
          },
        },
      },
      yaxis: {
        min: 0,
        labels: {
          style: {
            colors: labelColor,
            fontSize: "12px",
          },
          formatter: (val: number) => formatIndonesianNumber(Math.round(val)),
        },
      },
      legend: {
        show: true,
        position: "top",
        horizontalAlign: "left",
        fontSize: "13px",
        fontWeight: 500,
        markers: {
          size: 7,
          shape: "circle",
        },
        itemMargin: {
          horizontal: 12,
          vertical: 4,
        },
      },
      tooltip: {
        shared: true,
        intersect: false,
        custom: ({ dataPointIndex }) => {
          const point = data[dataPointIndex];
          if (!point) return "";
          const rate =
            point.totalTarget > 0
              ? ((point.hadir / point.totalTarget) * 100).toFixed(1).replace(".", ",")
              : "0,0";
          const formattedDate = formatIndonesianDate(point.date);

          return `
            <div class="min-w-44 space-y-1.5 text-xs">
              <div class="flex items-center justify-between gap-3 border-b border-gray-100 pb-1.5 dark:border-gray-800">
                <span class="font-semibold text-navy-900 dark:text-white">${formattedDate}</span>
                <span class="rounded-md bg-royal-50 px-1.5 py-0.5 text-[11px] font-semibold text-royal-600 dark:bg-brand-500/20 dark:text-brand-300">${rate}%</span>
              </div>
              <div class="flex items-center justify-between gap-4">
                <span class="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                  <span class="inline-block size-2 rounded-full" style="background:#2554e8"></span>Hadir
                </span>
                <span class="font-semibold text-gray-900 dark:text-white">${formatIndonesianNumber(point.hadir)}</span>
              </div>
              <div class="flex items-center justify-between gap-4">
                <span class="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                  <span class="inline-block size-2 rounded-full" style="background:#f59e0b"></span>Terlambat
                </span>
                <span class="font-semibold text-gray-900 dark:text-white">${formatIndonesianNumber(point.terlambat)}</span>
              </div>
              <div class="flex items-center justify-between gap-4">
                <span class="flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                  <span class="inline-block size-2 rounded-full" style="background:#ef4444"></span>Tidak Hadir
                </span>
                <span class="font-semibold text-gray-900 dark:text-white">${formatIndonesianNumber(point.tidakHadir)}</span>
              </div>
            </div>
          `;
        },
      },
    };
  }, [data, isDark, reducedMotion]);

  const chartKey = `trend-${range}-${startDate}-${endDate}-${isDark ? "d" : "l"}-${reducedMotion ? "rm" : "m"}`;

  return (
    <Card
      className={cn(
        "rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800",
        !reducedMotion && "motion-fade-up",
      )}
      style={reducedMotion ? undefined : { animationDelay: "140ms" }}
    >
      <CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
            Tren Kehadiran Harian
          </CardTitle>
          <CardDescription>
            Pergerakan jumlah siswa hadir, terlambat, dan tidak hadir per tanggal.
          </CardDescription>
        </div>

        <div
          role="group"
          aria-label="Filter rentang tren kehadiran"
          className="inline-flex w-fit items-center gap-1 rounded-xl border border-gray-200/90 bg-gray-50 p-1 dark:border-gray-800 dark:bg-gray-900/80"
        >
          {PRESET_OPTIONS.map((option) => {
            const active = range === option.value;
            return (
              <Button
                key={option.value}
                type="button"
                variant={active ? "default" : "ghost"}
                size="xs"
                onClick={() => onRangeChange(option.value)}
                aria-pressed={active}
                className={cn(
                  "h-8 rounded-lg px-3 text-xs font-medium transition-[background-color,color,box-shadow] duration-150",
                  active
                    ? "bg-royal-600 text-white shadow-theme-xs hover:bg-royal-700 dark:bg-royal-500 dark:hover:bg-royal-600"
                    : "text-gray-600 hover:bg-white hover:text-navy-900 dark:text-gray-400 dark:hover:bg-white/5 dark:hover:text-white",
                )}
              >
                {option.label}
              </Button>
            );
          })}
        </div>
      </CardHeader>

      {range === "custom" && (
        <div className="motion-fade-up flex flex-wrap items-end gap-3 rounded-xl border border-royal-100/80 bg-royal-50/50 p-3.5 dark:border-brand-500/20 dark:bg-brand-500/5">
          <div className="min-w-36 flex-1 sm:max-w-48">
            <label
              htmlFor="trend-start-date"
              className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300"
            >
              Tanggal Mulai
            </label>
            <Input
              id="trend-start-date"
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(e) => onStartDateChange(e.target.value)}
              className="h-9.5 text-xs"
            />
          </div>
          <div className="min-w-36 flex-1 sm:max-w-48">
            <label
              htmlFor="trend-end-date"
              className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300"
            >
              Tanggal Akhir
            </label>
            <Input
              id="trend-end-date"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => onEndDateChange(e.target.value)}
              className="h-9.5 text-xs"
            />
          </div>
        </div>
      )}

      <CardContent>
        {loading ? (
          <div className="space-y-3 pt-2" aria-busy="true">
            <div className="flex gap-4">
              <Skeleton className="h-4 w-20 rounded-md" />
              <Skeleton className="h-4 w-24 rounded-md" />
              <Skeleton className="h-4 w-24 rounded-md" />
            </div>
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        ) : error ? (
          <ErrorStateCard
            title="Gagal memuat grafik tren"
            description={error}
            onRetry={onRetry}
          />
        ) : data.length === 0 ? (
          <EmptyStateCard
            title="Belum ada data tren kehadiran"
            description="Data presensi pada rentang tanggal yang dipilih belum tersedia di sistem."
          />
        ) : (
          <div className="-mx-2 overflow-x-auto">
            <div className="min-w-120">
              <Chart
                key={chartKey}
                options={options}
                series={series}
                type="area"
                height={310}
              />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
