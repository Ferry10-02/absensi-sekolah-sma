import {
  EmptyStateCard,
  ErrorStateCard,
} from "@/components/shared/motion/loading-states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useTheme } from "@/contexts";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { ChevronLeftIcon, ChevronRightIcon } from "@/icons";
import type { ClassAttendanceItem } from "@/pages/dashboard/types";
import { formatIndonesianNumber } from "@/services/dashboard-api";
import { cn } from "@/utils";
import type { ApexOptions } from "apexcharts";
import { useMemo, useState } from "react";
import Chart from "react-apexcharts";

interface ClassAttendanceChartProps {
  data: ClassAttendanceItem[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

type GradeFilter = "ALL" | "X" | "XI" | "XII";

const GRADE_FILTERS: { value: GradeFilter; label: string }[] = [
  { value: "ALL", label: "Semua" },
  { value: "X", label: "Kelas X" },
  { value: "XI", label: "Kelas XI" },
  { value: "XII", label: "Kelas XII" },
];

const PAGE_SIZE = 6;

export function ClassAttendanceChart({
  data,
  loading,
  error,
  onRetry,
}: ClassAttendanceChartProps) {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const isDark = theme === "dark";

  const [gradeFilter, setGradeFilter] = useState<GradeFilter>("ALL");
  const [page, setPage] = useState(0);

  const filteredData = useMemo(() => {
    if (gradeFilter === "ALL") return data;
    return data.filter((item) => item.grade === gradeFilter);
  }, [data, gradeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);

  const pagedData = useMemo(() => {
    const start = safePage * PAGE_SIZE;
    return filteredData.slice(start, start + PAGE_SIZE);
  }, [filteredData, safePage]);

  const handleGradeChange = (nextGrade: GradeFilter) => {
    setGradeFilter(nextGrade);
    setPage(0);
  };

  const series = useMemo(
    () => [
      {
        name: "Tingkat Kehadiran",
        data: pagedData.map((item) => Number(item.attendanceRate.toFixed(1))),
      },
    ],
    [pagedData],
  );

  const options = useMemo<ApexOptions>(() => {
    const labelColor = isDark ? "#98A2B3" : "#667085";
    const gridColor = isDark ? "rgba(255,255,255,0.06)" : "#F2F4F7";

    return {
      chart: {
        type: "bar",
        fontFamily: "Outfit, sans-serif",
        toolbar: { show: false },
        animations: {
          enabled: !reducedMotion,
          speed: 780,
          animateGradually: {
            enabled: !reducedMotion,
            delay: 75,
          },
          dynamicAnimation: {
            enabled: !reducedMotion,
            speed: 320,
          },
        },
      },
      colors: ["#2554e8"],
      fill: {
        type: "gradient",
        gradient: {
          shade: "light",
          type: "vertical",
          shadeIntensity: 0.25,
          gradientToColors: ["#465fff"],
          inverseColors: false,
          opacityFrom: 1,
          opacityTo: 0.88,
          stops: [0, 100],
        },
      },
      plotOptions: {
        bar: {
          horizontal: false,
          columnWidth: "46%",
          borderRadius: 8,
          borderRadiusApplication: "end",
          dataLabels: {
            position: "top",
          },
        },
      },
      dataLabels: {
        enabled: true,
        offsetY: -22,
        style: {
          fontSize: "12px",
          fontWeight: 600,
          colors: [isDark ? "#E4E7EC" : "#162a52"],
        },
        formatter: (val: number) => `${val.toFixed(1).replace(".", ",")}%`,
      },
      grid: {
        borderColor: gridColor,
        strokeDashArray: 4,
        xaxis: { lines: { show: false } },
        yaxis: { lines: { show: true } },
      },
      xaxis: {
        categories: pagedData.map((item) => item.className),
        axisBorder: { show: false },
        axisTicks: { show: false },
        labels: {
          style: {
            colors: labelColor,
            fontSize: "12px",
            fontWeight: 500,
          },
        },
      },
      yaxis: {
        min: 0,
        max: 100,
        tickAmount: 5,
        labels: {
          style: {
            colors: labelColor,
            fontSize: "12px",
          },
          formatter: (val: number) => `${Math.round(val)}%`,
        },
      },
      tooltip: {
        y: {
          formatter: (val: number) => `${val.toFixed(1).replace(".", ",")}%`,
        },
        custom: ({ dataPointIndex }) => {
          const item = pagedData[dataPointIndex];
          if (!item) return "";
          const rateText = item.attendanceRate.toFixed(1).replace(".", ",");

          return `
            <div class="min-w-44 space-y-1.5 text-xs">
              <div class="flex items-center justify-between gap-3 border-b border-gray-100 pb-1.5 dark:border-gray-800">
                <span class="font-semibold text-navy-900 dark:text-white">${item.className}</span>
                <span class="rounded-md bg-royal-50 px-1.5 py-0.5 text-[11px] font-semibold text-royal-600 dark:bg-brand-500/20 dark:text-brand-300">${rateText}%</span>
              </div>
              <div class="flex items-center justify-between gap-4">
                <span class="text-gray-600 dark:text-gray-300">Hadir</span>
                <span class="font-semibold text-gray-900 dark:text-white">${formatIndonesianNumber(item.hadir)} / ${formatIndonesianNumber(item.totalSiswa)}</span>
              </div>
              <div class="flex items-center justify-between gap-4">
                <span class="text-gray-600 dark:text-gray-300">Terlambat</span>
                <span class="font-semibold text-amber-600 dark:text-amber-400">${formatIndonesianNumber(item.terlambat)}</span>
              </div>
              <div class="flex items-center justify-between gap-4">
                <span class="text-gray-600 dark:text-gray-300">Izin / Sakit</span>
                <span class="font-semibold text-sky-600 dark:text-sky-400">${formatIndonesianNumber(item.izinSakit)}</span>
              </div>
              <div class="flex items-center justify-between gap-4">
                <span class="text-gray-600 dark:text-gray-300">Tidak Hadir</span>
                <span class="font-semibold text-red-600 dark:text-red-400">${formatIndonesianNumber(item.tidakHadir)}</span>
              </div>
            </div>
          `;
        },
      },
    };
  }, [pagedData, isDark, reducedMotion]);

  const chartKey = `bar-${gradeFilter}-${safePage}-${isDark ? "d" : "l"}-${reducedMotion ? "rm" : "m"}`;

  return (
    <Card
      className={cn(
        "rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800",
        !reducedMotion && "motion-fade-up",
      )}
      style={reducedMotion ? undefined : { animationDelay: "230ms" }}
    >
      <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
            Tingkat Kehadiran per Kelas
          </CardTitle>
          <CardDescription>
            Perbandingan persentase kehadiran siswa antar kelas hari ini.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filter tingkat kelas"
            className="inline-flex items-center gap-1 rounded-xl border border-gray-200/90 bg-gray-50 p-1 dark:border-gray-800 dark:bg-gray-900/80"
          >
            {GRADE_FILTERS.map((option) => {
              const active = gradeFilter === option.value;
              return (
                <Button
                  key={option.value}
                  type="button"
                  variant={active ? "default" : "ghost"}
                  size="xs"
                  onClick={() => handleGradeChange(option.value)}
                  aria-pressed={active}
                  className={cn(
                    "h-8 rounded-lg px-2.5 text-xs font-medium transition-[background-color,color,box-shadow] duration-150",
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
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="space-y-3 pt-2" aria-busy="true">
            <Skeleton className="h-72 w-full rounded-xl" />
          </div>
        ) : error ? (
          <ErrorStateCard
            title="Gagal memuat grafik per kelas"
            description={error}
            onRetry={onRetry}
          />
        ) : pagedData.length === 0 ? (
          <EmptyStateCard
            title="Belum ada data kehadiran kelas"
            description="Tidak ditemukan data presensi pada filter tingkat kelas yang dipilih."
          />
        ) : (
          <>
            <div className="-mx-2 overflow-x-auto">
              <div className="min-w-115">
                <Chart
                  key={chartKey}
                  options={options}
                  series={series}
                  type="bar"
                  height={295}
                />
              </div>
            </div>

            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3.5 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <span>
                  Menampilkan {safePage * PAGE_SIZE + 1}–
                  {Math.min((safePage + 1) * PAGE_SIZE, filteredData.length)} dari{" "}
                  {filteredData.length} kelas
                </span>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-xs"
                    disabled={safePage === 0}
                    onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                    aria-label="Halaman kelas sebelumnya"
                  >
                    <ChevronLeftIcon className="size-4" />
                  </Button>
                  <span className="px-2 font-medium text-gray-700 tabular-nums dark:text-gray-300">
                    {safePage + 1} / {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-xs"
                    disabled={safePage >= totalPages - 1}
                    onClick={() =>
                      setPage((prev) => Math.min(totalPages - 1, prev + 1))
                    }
                    aria-label="Halaman kelas berikutnya"
                  >
                    <ChevronRightIcon className="size-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
