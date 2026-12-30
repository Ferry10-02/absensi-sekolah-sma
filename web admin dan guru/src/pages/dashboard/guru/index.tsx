import { DevDataNotice } from "@/components/shared/dev-data-notice";
import {
  EmptyStateCard,
  ErrorStateCard,
  InlineLoadingBar,
  StatCardSkeleton,
} from "@/components/shared/motion/loading-states";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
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
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth, useToast } from "@/contexts";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  OctagonAlertIcon,
  PlayIcon,
  RegenerateIcon,
  TableIcon,
  UsersIcon,
} from "@/icons";
import { AttendanceCompositionChart } from "@/pages/dashboard/components/attendance-composition-chart";
import { AttendanceTrendChart } from "@/pages/dashboard/components/attendance-trend-chart";
import { ClassAttendanceChart } from "@/pages/dashboard/components/class-attendance-chart";
import { StatCard, type StatCardProps } from "@/pages/dashboard/components/stat-card";
import type { TrendRangePreset } from "@/pages/dashboard/types";
import { fetchGuruDashboard } from "@/services/guru-api";
import type {
  AttendanceStatus,
  GuruDashboardPayload,
  ScheduleSessionState,
} from "@/types/guru";
import {
  addLocalDays,
  cn,
  formatIndonesianDateWithDay,
  formatIndonesianNumber,
  formatIndonesianPercent,
  getLocalIsoDate,
} from "@/utils";
import { useEffect, useState } from "react";
import { Link } from "react-router";

function getDefaultLocalDateWindow() {
  const todayIso = getLocalIsoDate();
  return {
    todayIso,
    startIso: addLocalDays(todayIso, -13),
    endIso: todayIso,
  };
}

const SESSION_BADGE_MAP: Record<
  ScheduleSessionState,
  { label: string; color: "primary" | "success" | "warning" | "gray" }
> = {
  belum_dimulai: { label: "Belum Dimulai", color: "warning" },
  berlangsung: { label: "Berlangsung", color: "primary" },
  selesai: { label: "Selesai", color: "success" },
  akan_datang: { label: "Belum Dibuat", color: "gray" },
  terjadwal: { label: "Terjadwal", color: "gray" },
};

const ATTENDANCE_STATUS_BADGE: Record<
  AttendanceStatus,
  { label: string; color: "success" | "warning" | "info" | "error" }
> = {
  hadir: { label: "Hadir", color: "success" },
  terlambat: { label: "Terlambat", color: "warning" },
  izin: { label: "Izin", color: "info" },
  sakit: { label: "Sakit", color: "info" },
  tidak_hadir: { label: "Tidak Hadir", color: "error" },
};

interface FetchState {
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  data: GuruDashboardPayload | null;
}

export default function DashboardGuruPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const reducedMotion = useReducedMotion();

  const [dateWindow] = useState(getDefaultLocalDateWindow);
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

    fetchGuruDashboard(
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
              : "Gagal mengambil ringkasan dashboard guru dari server.",
          data: prev.data,
        }));
      });

    return () => {
      controller.abort();
    };
  }, [range, startDate, endDate, reloadNonce]);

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
    toast({
      title: "Data dashboard diperbarui",
      description: "Ringkasan jadwal, kelas, dan grafik kehadiran telah dimuat ulang.",
      variant: "info",
      durationMs: 2500,
    });
  };

  const summary = state.data?.summary;
  const totalBase =
    summary && summary.totalSiswaDiampu > 0 ? summary.totalSiswaDiampu : 0;

  const toPct = (val: number) =>
    totalBase > 0 ? Math.round((val / totalBase) * 1000) / 10 : 0;

  const formatPct = (val: number) =>
    totalBase > 0 ? formatIndonesianPercent((val / totalBase) * 100) : "0%";

  const absentCombined = summary
    ? summary.izinSakitHariIni + summary.tidakHadirHariIni
    : 0;

  const statCards: Omit<StatCardProps, "index">[] = summary
    ? [
        {
          label: "Siswa Diampu",
          value: summary.totalSiswaDiampu,
          subtitle: `Tersebar di ${summary.totalKelasDiampu} rombongan belajar`,
          badgeText: "Aktif",
          badgeColor: "primary",
          tone: "royal",
          icon: <UsersIcon className="size-5.5" />,
        },
        {
          label: "Kelas Diampu",
          value: summary.totalKelasDiampu,
          subtitle: `Mengampu ${summary.totalMapelDiampu} mata pelajaran`,
          badgeText: `${summary.totalMapelDiampu} Mapel`,
          badgeColor: "info",
          tone: "navy",
          icon: <TableIcon className="size-5.5" />,
        },
        {
          label: "Jadwal Hari Ini",
          value: summary.jadwalHariIniCount,
          subtitle:
            summary.sesiAktifCount > 0
              ? `${summary.sesiAktifCount} sesi sedang berlangsung`
              : "Belum ada sesi aktif saat ini",
          badgeText:
            summary.sesiAktifCount > 0
              ? `${summary.sesiAktifCount} Aktif`
              : "Terjadwal",
          badgeColor: summary.sesiAktifCount > 0 ? "primary" : "gray",
          tone: "sky",
          icon: <CalendarIcon className="size-5.5" />,
        },
        {
          label: "Hadir Hari Ini",
          value: summary.hadirHariIni,
          subtitle: "Siswa tercatat hadir tepat waktu",
          badgeText: formatPct(summary.hadirHariIni),
          badgeColor: "success",
          progressPercent: toPct(summary.hadirHariIni),
          tone: "emerald",
          icon: <CheckCircleIcon className="size-5.5" />,
        },
        {
          label: "Terlambat",
          value: summary.terlambatHariIni,
          subtitle: "Melewati batas toleransi jam masuk",
          badgeText: formatPct(summary.terlambatHariIni),
          badgeColor: "warning",
          progressPercent: toPct(summary.terlambatHariIni),
          tone: "amber",
          icon: <ClockIcon className="size-5.5" />,
        },
        {
          label: "Izin / Sakit & Alpa",
          value: absentCombined,
          subtitle: `Izin/Sakit: ${summary.izinSakitHariIni} · Alpa: ${summary.tidakHadirHariIni}`,
          badgeText: formatPct(absentCombined),
          badgeColor: summary.tidakHadirHariIni > 0 ? "error" : "info",
          progressPercent: toPct(absentCombined),
          tone: "rose",
          icon: <OctagonAlertIcon className="size-5.5" />,
        },
      ]
    : [];

  return (
    <>
      <PageMeta
        title="Dashboard Guru | SIPSI Absensi"
        description="Ringkasan jadwal mengajar, kelas yang diampu, statistik presensi, dan aktivitas kehadiran siswa."
      />

      <PageBreadcrumb pageTitle="Dashboard Guru" />

      <div className="space-y-6">
        {/* Header Bar Dashboard Guru */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Selamat datang, {user?.name ?? "Guru SIPSI"}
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
              {user?.title ?? "Portal Pengajar SIPSI"}
              {user?.nip ? ` · NIP ${user.nip}` : ""} &middot;{" "}
              {formatIndonesianDateWithDay(dateWindow.todayIso)}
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
              className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700 dark:bg-royal-500 dark:hover:bg-royal-600"
            >
              <PlayIcon className="size-4" />
              <span>Buka Sesi Absensi</span>
            </Button>
          </div>
        </div>

        <InlineLoadingBar active={state.refreshing} />

        {state.data && (
          <DevDataNotice source={state.data.source} moduleName="Dashboard Guru" />
        )}

        {/* 1. 6 KPI Cards Khusus Guru */}
        <section aria-label="Ringkasan statistik pengajar">
          {state.loading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <StatCardSkeleton key={idx} />
              ))}
            </div>
          ) : state.error && !summary ? (
            <ErrorStateCard
              title="Gagal memuat ringkasan dashboard guru"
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

        {/* 2. Jadwal Mengajar Hari Ini & Daftar Kelas Diampu */}
        <section
          aria-label="Jadwal hari ini dan kelas yang diampu"
          className="grid grid-cols-12 gap-5"
        >
          {/* Jadwal Hari Ini */}
          <Card
            className={cn(
              "col-span-12 rounded-2xl border-gray-200/90 shadow-card-soft xl:col-span-7 dark:border-gray-800",
              !reducedMotion && "motion-fade-up",
            )}
          >
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
                  Jadwal Mengajar ({state.data?.todayDayName ?? "Hari Ini"})
                </CardTitle>
                <CardDescription>
                  Daftar kelas yang dijadwalkan hari ini beserta status sesi presensi.
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="xs"
                nativeButton={false}
                render={<Link to="/jadwal" />}
                className="gap-1.5 self-start sm:self-auto"
              >
                <span>Semua Jadwal</span>
                <ArrowRightIcon className="size-3.5" />
              </Button>
            </CardHeader>

            <CardContent>
              {state.loading ? (
                <div className="space-y-3" aria-busy="true">
                  <Skeleton className="h-20 w-full rounded-xl" />
                  <Skeleton className="h-20 w-full rounded-xl" />
                  <Skeleton className="h-20 w-full rounded-xl" />
                </div>
              ) : !state.data?.todaySchedules.length ? (
                <EmptyStateCard
                  title="Tidak ada jadwal mengajar hari ini"
                  description="Anda dapat meninjau jadwal mingguan atau rekap kehadiran kelas pada menu terkait."
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      nativeButton={false}
                      render={<Link to="/jadwal" />}
                    >
                      Buka Jadwal Mingguan
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {state.data.todaySchedules.map((schedule) => {
                    const badge = SESSION_BADGE_MAP[schedule.sessionState];
                    const isActive = schedule.sessionState === "berlangsung";
                    return (
                      <div
                        key={schedule.id}
                        className={cn(
                          "flex flex-col gap-3 rounded-xl border p-4 transition-colors sm:flex-row sm:items-center sm:justify-between",
                          isActive
                            ? "border-royal-200 bg-royal-50/60 dark:border-brand-500/35 dark:bg-brand-500/10"
                            : "border-gray-200/80 bg-gray-50/50 hover:border-gray-300 dark:border-gray-800 dark:bg-white/2 dark:hover:border-gray-700",
                        )}
                      >
                        <div className="flex items-start gap-3.5">
                          <div
                            className={cn(
                              "flex min-w-22 flex-col items-center justify-center rounded-xl px-2.5 py-2 text-center",
                              isActive
                                ? "bg-royal-600 text-white shadow-theme-xs"
                                : "bg-white text-navy-900 ring-1 ring-gray-200 dark:bg-gray-900 dark:text-white dark:ring-gray-700",
                            )}
                          >
                            <span className="text-xs font-bold tabular-nums">
                              {schedule.startTime}
                            </span>
                            <span
                              className={cn(
                                "text-[11px] tabular-nums",
                                isActive
                                  ? "text-royal-100"
                                  : "text-gray-500 dark:text-gray-400",
                              )}
                            >
                              s/d {schedule.endTime}
                            </span>
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-navy-900 dark:text-white/95">
                                {schedule.className} · {schedule.subjectName}
                              </span>
                              <Badge
                                variant={isActive ? "solid" : "light"}
                                color={badge.color}
                                size="sm"
                              >
                                {badge.label}
                              </Badge>
                            </div>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              {schedule.room} &middot; {schedule.totalStudents}{" "}
                              siswa terdaftar
                              {schedule.hadirCount !== undefined && (
                                <>
                                  {" "}
                                  &middot;{" "}
                                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                    {schedule.hadirCount} hadir
                                  </span>
                                  {schedule.terlambatCount
                                    ? `, ${schedule.terlambatCount} terlambat`
                                    : ""}
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 self-end sm:self-center">
                          <Button
                            size="xs"
                            variant={isActive ? "default" : "outline"}
                            nativeButton={false}
                            render={
                              <Link
                                to={
                                  schedule.activeSessionId
                                    ? isActive
                                      ? `/sesi-absensi/${encodeURIComponent(schedule.activeSessionId)}/presensi`
                                      : `/sesi-absensi/${encodeURIComponent(schedule.activeSessionId)}`
                                    : `/sesi-absensi?jadwalId=${encodeURIComponent(schedule.id)}`
                                }
                              />
                            }
                            className={cn(
                              isActive &&
                                "bg-royal-600 text-white hover:bg-royal-700",
                            )}
                          >
                            {isActive
                              ? "Isi Presensi"
                              : schedule.sessionState === "selesai"
                                ? "Detail Sesi"
                                : schedule.sessionState === "belum_dimulai"
                                  ? "Mulai Sesi"
                                  : "Buat Sesi"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Kelas yang Diampu */}
          <Card
            className={cn(
              "col-span-12 rounded-2xl border-gray-200/90 shadow-card-soft xl:col-span-5 dark:border-gray-800",
              !reducedMotion && "motion-fade-up",
            )}
          >
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
                  Kelas yang Diampu
                </CardTitle>
                <CardDescription>
                  Ringkasan kehadiran hari ini pada rombel tanggung jawab Anda.
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="xs"
                nativeButton={false}
                render={<Link to="/data-kelas" />}
                className="gap-1.5 self-start sm:self-auto"
              >
                <span>Detail</span>
                <ArrowRightIcon className="size-3.5" />
              </Button>
            </CardHeader>

            <CardContent>
              {state.loading ? (
                <div className="space-y-3" aria-busy="true">
                  <Skeleton className="h-18 w-full rounded-xl" />
                  <Skeleton className="h-18 w-full rounded-xl" />
                  <Skeleton className="h-18 w-full rounded-xl" />
                  <Skeleton className="h-18 w-full rounded-xl" />
                </div>
              ) : !state.data?.assignedClasses.length ? (
                <EmptyStateCard
                  title="Belum ada kelas ditugaskan"
                  description="Penugasan kelas dari Admin akan tampil otomatis di sini."
                />
              ) : (
                <div className="space-y-3">
                  {state.data.assignedClasses.map((cls) => (
                    <div
                      key={cls.id}
                      className="rounded-xl border border-gray-200/80 bg-gray-50/50 p-3.5 transition-colors hover:border-royal-200 dark:border-gray-800 dark:bg-white/2 dark:hover:border-brand-500/30"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            to={`/data-siswa?kelas=${encodeURIComponent(cls.id)}`}
                            className="text-sm font-semibold text-navy-900 hover:text-royal-600 dark:text-white/95 dark:hover:text-brand-400"
                          >
                            {cls.name}
                          </Link>
                          <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                            {cls.subjectsTaught.map((m) => m.name).join(" · ")}
                          </p>
                        </div>
                        <div className="text-end">
                          <span className="text-sm font-bold text-royal-600 tabular-nums dark:text-brand-400">
                            {formatIndonesianPercent(cls.attendanceRateToday)}
                          </span>
                          <p className="text-[11px] text-gray-500 tabular-nums dark:text-gray-400">
                            {formatIndonesianNumber(cls.hadirHariIni)}/
                            {formatIndonesianNumber(cls.studentCount)} hadir
                          </p>
                        </div>
                      </div>

                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-gray-200/80 dark:bg-gray-800">
                        <div
                          className="h-full rounded-full bg-linear-to-r from-royal-500 to-brand-400"
                          style={{
                            width: `${Math.min(100, Math.max(0, cls.attendanceRateToday))}%`,
                          }}
                        />
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
                        <span>Wali: {cls.homeroomTeacher}</span>
                        <div className="flex items-center gap-3">
                          <Link
                            to={`/data-siswa?kelas=${encodeURIComponent(cls.id)}`}
                            className="font-medium text-royal-600 hover:underline dark:text-brand-400"
                          >
                            Siswa
                          </Link>
                          <Link
                            to={`/rekap-absensi?kelas=${encodeURIComponent(cls.id)}`}
                            className="font-medium text-royal-600 hover:underline dark:text-brand-400"
                          >
                            Rekap
                          </Link>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </section>

        {/* 3. Grafik Tren Kehadiran & Komposisi Donut */}
        <section
          aria-label="Grafik tren dan komposisi kehadiran kelas guru"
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

        {/* 4. Grafik Per Kelas & Aktivitas Presensi Terbaru */}
        <section
          aria-label="Grafik per kelas dan aktivitas presensi terbaru"
          className="grid grid-cols-12 gap-5"
        >
          <div className="col-span-12 xl:col-span-7">
            <ClassAttendanceChart
              data={state.data?.byClass ?? []}
              loading={state.loading}
              error={state.error && !state.data ? state.error : null}
              onRetry={handleRefresh}
            />
          </div>

          <Card
            className={cn(
              "col-span-12 flex flex-col rounded-2xl border-gray-200/90 shadow-card-soft xl:col-span-5 dark:border-gray-800",
              !reducedMotion && "motion-fade-up",
            )}
          >
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
                  Aktivitas Presensi Terbaru
                </CardTitle>
                <CardDescription>
                  Catatan kehadiran dan keterangan terbaru dari siswa Anda.
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="xs"
                nativeButton={false}
                render={<Link to="/rekap-absensi" />}
                className="gap-1.5 self-start sm:self-auto"
              >
                <span>Lihat Rekap</span>
                <ArrowRightIcon className="size-3.5" />
              </Button>
            </CardHeader>

            <CardContent className="flex-1">
              {state.loading ? (
                <div className="space-y-3" aria-busy="true">
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                  <Skeleton className="h-16 w-full rounded-xl" />
                </div>
              ) : !state.data?.recentActivities.length ? (
                <EmptyStateCard
                  title="Belum ada aktivitas terbaru"
                  description="Log kehadiran siswa akan tampil di sini saat sesi presensi berjalan."
                />
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {state.data.recentActivities.map((activity) => {
                    const statusMeta = ATTENDANCE_STATUS_BADGE[activity.status];
                    return (
                      <div
                        key={activity.id}
                        className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-semibold text-navy-900 dark:text-white/90">
                              {activity.studentName}
                            </span>
                            <Badge
                              variant="light"
                              color={statusMeta.color}
                              size="sm"
                            >
                              {statusMeta.label}
                            </Badge>
                          </div>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {activity.className} &middot; {activity.subjectName}
                          </p>
                          <p className="text-xs text-gray-600 dark:text-gray-300">
                            {activity.detail}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-medium text-gray-400 tabular-nums dark:text-gray-500">
                          {activity.timeLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
    </>
  );
}
