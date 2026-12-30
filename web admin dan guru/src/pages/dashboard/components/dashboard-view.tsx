import {
  ErrorStateCard,
  InlineLoadingBar,
  StatCardSkeleton,
} from "@/components/shared/motion/loading-states";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth, type UserRole } from "@/contexts";
import {
  AlertIcon,
  CheckCircleIcon,
  ClockIcon,
  OctagonAlertIcon,
  RegenerateIcon,
  TableIcon,
  UserCircleIcon,
  UsersIcon,
} from "@/icons";
import type {
  DashboardPayload,
  TrendRangePreset,
} from "@/pages/dashboard/types";
import {
  fetchDashboardData,
  formatIndonesianDate,
} from "@/services/dashboard-api";
import { cn } from "@/utils";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { AttendanceCompositionChart } from "./attendance-composition-chart";
import { AttendanceTrendChart } from "./attendance-trend-chart";
import { ClassAttendanceChart } from "./class-attendance-chart";
import { StatCard, type StatCardProps } from "./stat-card";

interface DashboardViewProps {
  role: UserRole;
  title: string;
  subtitle: string;
}

function getDefaultDateWindow() {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - 13);
  return {
    todayIso: end.toISOString().slice(0, 10),
    startIso: start.toISOString().slice(0, 10),
    endIso: end.toISOString().slice(0, 10),
  };
}

interface FetchState {
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  data: DashboardPayload | null;
}

export function DashboardView({ role, title, subtitle }: DashboardViewProps) {
  const { user } = useAuth();
  const [dateWindow] = useState(getDefaultDateWindow);
  const [range, setRange] = useState<TrendRangePreset>("7d");
  const [startDate, setStartDate] = useState(dateWindow.startIso);
  const [endDate, setEndDate] = useState(dateWindow.endIso);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [state, setState] = useState<FetchState>({
    loading: true,
    refreshing: false,
    error: null,
    data: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    fetchDashboardData(
      role,
      {
        range,
        startDate: range === "custom" ? startDate : undefined,
        endDate: range === "custom" ? endDate : undefined,
      },
      controller.signal,
    )
      .then((payload) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          refreshing: false,
          error: null,
          data: payload,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          loading: false,
          refreshing: false,
          error:
            err instanceof Error
              ? err.message
              : "Gagal mengambil statistik presensi dari server.",
          data: prev.data,
        }));
      });

    return () => {
      controller.abort();
    };
  }, [role, range, startDate, endDate, reloadNonce]);

  const handleRangeChange = (nextRange: TrendRangePreset) => {
    if (nextRange === range) return;
    setState((prev) => ({ ...prev, refreshing: true, error: null }));
    setRange(nextRange);
  };

  const handleStartDateChange = (value: string) => {
    setState((prev) => ({ ...prev, refreshing: true, error: null }));
    setStartDate(value);
  };

  const handleEndDateChange = (value: string) => {
    setState((prev) => ({ ...prev, refreshing: true, error: null }));
    setEndDate(value);
  };

  const handleRefresh = () => {
    setState((prev) => ({
      ...prev,
      loading: prev.data === null,
      refreshing: prev.data !== null,
      error: null,
    }));
    setReloadNonce((n) => n + 1);
  };

  const summary = state.data?.summary;
  const totalBase = summary && summary.totalSiswa > 0 ? summary.totalSiswa : 0;

  const toPct = (val: number) =>
    totalBase > 0 ? Math.round((val / totalBase) * 1000) / 10 : 0;

  const formatPctBadge = (val: number) =>
    totalBase > 0
      ? `${((val / totalBase) * 100).toFixed(1).replace(".", ",")}%`
      : "0%";

  const statCards: Omit<StatCardProps, "index">[] = summary
    ? role === "guru"
      ? [
          {
            label: "Total Siswa",
            value: summary.totalSiswa,
            subtitle: "Siswa pada kelas yang diampu",
            badgeText: "Aktif",
            badgeColor: "primary",
            tone: "royal",
            icon: <UsersIcon className="size-5.5" />,
          },
          {
            label: "Total Guru",
            value: summary.totalGuru,
            subtitle: "Pengajar aktif sesi ini",
            badgeText: "Guru",
            badgeColor: "info",
            tone: "navy",
            icon: <UserCircleIcon className="size-5.5" />,
          },
          {
            label: "Total Kelas",
            value: summary.totalKelas,
            subtitle: "Rombel jadwal mengajar",
            badgeText: `${summary.sesiAktifHariIni ?? 0} sesi`,
            badgeColor: "gray",
            tone: "sky",
            icon: <TableIcon className="size-5.5" />,
          },
          {
            label: "Hadir Hari Ini",
            value: summary.hadirHariIni,
            subtitle: "Tercatat hadir tepat waktu",
            badgeText: formatPctBadge(summary.hadirHariIni),
            badgeColor: "success",
            progressPercent: toPct(summary.hadirHariIni),
            tone: "emerald",
            icon: <CheckCircleIcon className="size-5.5" />,
          },
          {
            label: "Terlambat",
            value: summary.terlambatHariIni,
            subtitle: "Melewati batas jam masuk",
            badgeText: formatPctBadge(summary.terlambatHariIni),
            badgeColor: "warning",
            progressPercent: toPct(summary.terlambatHariIni),
            tone: "amber",
            icon: <ClockIcon className="size-5.5" />,
          },
          {
            label: "Tidak Hadir",
            value: summary.tidakHadirHariIni,
            subtitle: "Alpa / belum tercatat hadir",
            badgeText: formatPctBadge(summary.tidakHadirHariIni),
            badgeColor: "error",
            progressPercent: toPct(summary.tidakHadirHariIni),
            tone: "rose",
            icon: <OctagonAlertIcon className="size-5.5" />,
          },
        ]
      : [
          {
            label: "Total Siswa",
            value: summary.totalSiswa,
            subtitle: "Siswa terdaftar tahun ajaran aktif",
            badgeText: "Terdaftar",
            badgeColor: "primary",
            tone: "royal",
            icon: <UsersIcon className="size-5.5" />,
          },
          {
            label: "Total Guru",
            value: summary.totalGuru,
            subtitle: "Pendidik & wali kelas aktif",
            badgeText: "Aktif",
            badgeColor: "info",
            tone: "navy",
            icon: <UserCircleIcon className="size-5.5" />,
          },
          {
            label: "Total Kelas",
            value: summary.totalKelas,
            subtitle: "Rombongan belajar X–XII",
            badgeText: `${summary.sesiAktifHariIni ?? 0} sesi`,
            badgeColor: "gray",
            tone: "sky",
            icon: <TableIcon className="size-5.5" />,
          },
          {
            label: "Hadir Hari Ini",
            value: summary.hadirHariIni,
            subtitle: "Presensi terkonfirmasi hari ini",
            badgeText: formatPctBadge(summary.hadirHariIni),
            badgeColor: "success",
            progressPercent: toPct(summary.hadirHariIni),
            tone: "emerald",
            icon: <CheckCircleIcon className="size-5.5" />,
          },
          {
            label: "Terlambat",
            value: summary.terlambatHariIni,
            subtitle: "Presensi melewati batas toleransi",
            badgeText: formatPctBadge(summary.terlambatHariIni),
            badgeColor: "warning",
            progressPercent: toPct(summary.terlambatHariIni),
            tone: "amber",
            icon: <ClockIcon className="size-5.5" />,
          },
          {
            label: "Tidak Hadir",
            value: summary.tidakHadirHariIni,
            subtitle: `Izin/Sakit: ${summary.izinSakitHariIni} · Tanpa ket: ${summary.tidakHadirHariIni}`,
            badgeText: formatPctBadge(summary.tidakHadirHariIni),
            badgeColor: "error",
            progressPercent: toPct(summary.tidakHadirHariIni),
            tone: "rose",
            icon: <OctagonAlertIcon className="size-5.5" />,
          },
        ]
    : [];

  return (
    <>
      <PageMeta title={`${title} | SIPSI Absensi`} description={subtitle} />

      <PageBreadcrumb pageTitle={title} />

      <div className="space-y-6">
        {/* Header Bar Dashboard */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Selamat datang, {user?.name ?? "Pengguna SIPSI"}
              </h1>
              {state.data?.source === "dev-sample" && (
                <Badge variant="light" color="warning" size="sm">
                  Data Sampel DEV
                </Badge>
              )}
              {state.data?.source === "api" && (
                <Badge variant="light" color="success" size="sm">
                  Data Live API
                </Badge>
              )}
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {subtitle} &middot; {formatIndonesianDate(dateWindow.todayIso)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={state.loading || state.refreshing}
              className="gap-2"
            >
              <RegenerateIcon
                className={cn(
                  "size-4",
                  (state.loading || state.refreshing) &&
                    "animate-spin motion-reduce:animate-none",
                )}
              />
              <span>
                {state.refreshing ? "Memperbarui..." : "Perbarui Data"}
              </span>
            </Button>

            <Button
              size="sm"
              nativeButton={false}
              render={<Link to="/sesi-absensi" />}
              className="bg-royal-600 text-white hover:bg-royal-700 dark:bg-royal-500 dark:hover:bg-royal-600"
            >
              Buka Sesi Absensi
            </Button>
          </div>
        </div>

        <InlineLoadingBar active={state.refreshing} />

        {/* Banner Informasi Sumber Data Development (Honest Dev-Only Notice) */}
        {state.data?.source === "dev-sample" && (
          <div className="flex items-start gap-2.5 rounded-xl border border-royal-100 bg-royal-50/70 px-4 py-3 text-xs text-navy-800 dark:border-brand-500/20 dark:bg-brand-500/10 dark:text-brand-200">
            <AlertIcon className="mt-0.5 size-4 shrink-0 text-royal-600 dark:text-brand-400" />
            <p className="leading-relaxed">
              <strong>Mode Pengembangan:</strong> Menampilkan data sampel
              deterministik karena{" "}
              <code className="font-mono">VITE_API_BASE_URL</code> belum
              dikonfigurasi. Pada build produksi, angka hanya bersumber dari API
              backend sekolah.
            </p>
          </div>
        )}

        {/* 1. Kartu Statistik Animatif (6 KPI Cards) */}
        <section aria-label="Ringkasan statistik kehadiran">
          {state.loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <StatCardSkeleton key={idx} />
              ))}
            </div>
          ) : state.error && !summary ? (
            <ErrorStateCard
              title="Gagal memuat statistik utama"
              description={state.error}
              onRetry={handleRefresh}
              retrying={state.refreshing}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {statCards.map((card, index) => (
                <StatCard key={card.label} index={index} {...card} />
              ))}
            </div>
          )}
        </section>

        {/* 2. Grafik Tren Kehadiran & Komposisi Donut */}
        <section
          aria-label="Grafik tren dan komposisi kehadiran"
          className="grid grid-cols-12 gap-5"
        >
          <div className="col-span-12 xl:col-span-8">
            <AttendanceTrendChart
              data={state.data?.trend ?? []}
              range={range}
              startDate={startDate}
              endDate={endDate}
              loading={state.loading}
              error={state.error && !state.data ? state.error : null}
              onRangeChange={handleRangeChange}
              onStartDateChange={handleStartDateChange}
              onEndDateChange={handleEndDateChange}
              onRetry={handleRefresh}
            />
          </div>

          <div className="col-span-12 xl:col-span-4">
            <AttendanceCompositionChart
              data={state.data?.composition ?? null}
              loading={state.loading}
              error={state.error && !state.data ? state.error : null}
              onRetry={handleRefresh}
            />
          </div>
        </section>

        {/* 3. Grafik Kehadiran per Kelas */}
        <section aria-label="Grafik kehadiran per kelas">
          <ClassAttendanceChart
            data={state.data?.byClass ?? []}
            loading={state.loading}
            error={state.error && !state.data ? state.error : null}
            onRetry={handleRefresh}
          />
        </section>
      </div>
    </>
  );
}
