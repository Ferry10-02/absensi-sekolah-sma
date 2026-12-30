import { DevDataNotice } from "@/components/shared/dev-data-notice";
import {
  EmptyStateCard,
  ErrorStateCard,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/contexts";
import {
  CheckCircleIcon,
  DownloadIcon,
  EyeIcon,
  SearchIcon,
  TableIcon,
  UsersIcon,
} from "@/icons";
import { fetchGuruClasses } from "@/services/guru-api";
import type { DataSourceMode, GuruClassItem } from "@/types/guru";
import {
  cn,
  downloadCsvFile,
  formatIndonesianNumber,
  formatIndonesianPercent,
  getLocalIsoDate,
} from "@/utils";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";

type GradeFilter = "ALL" | "X" | "XI" | "XII";

interface FetchState {
  loading: boolean;
  error: string | null;
  items: GuruClassItem[];
  source: DataSourceMode;
}

export function GuruKelasView() {
  const { toast } = useToast();
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClass, setSelectedClass] = useState<GuruClassItem | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [state, setState] = useState<FetchState>({
    loading: true,
    error: null,
    items: [],
    source: "dev-sample",
  });

  useEffect(() => {
    const controller = new AbortController();
    fetchGuruClasses(controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          error: null,
          items: res.data,
          source: res.source,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error:
            err instanceof Error
              ? err.message
              : "Gagal mengambil daftar kelas yang diampu.",
        }));
      });
    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.items.filter((cls) => {
      if (gradeFilter !== "ALL" && cls.grade !== gradeFilter) return false;
      if (q) {
        const subjects = cls.subjectsTaught.map((m) => m.name).join(" ");
        const hay =
          `${cls.name} ${cls.homeroomTeacher} ${cls.room} ${subjects}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.items, gradeFilter, searchQuery]);

  const totalStudents = state.items.reduce((sum, c) => sum + c.studentCount, 0);
  const avgTodayRate =
    state.items.length > 0
      ? state.items.reduce((sum, c) => sum + c.attendanceRateToday, 0) /
        state.items.length
      : 0;
  const avgMonthRate =
    state.items.length > 0
      ? state.items.reduce((sum, c) => sum + c.attendanceRateMonth, 0) /
        state.items.length
      : 0;

  const handleExportCsv = () => {
    if (filteredClasses.length === 0) {
      toast({
        title: "Tidak ada data kelas untuk diekspor",
        variant: "warning",
      });
      return;
    }

    downloadCsvFile(
      `daftar-kelas-diampu-${getLocalIsoDate()}.csv`,
      [
        "Kelas",
        "Tingkat",
        "Jurusan",
        "Wali Kelas",
        "Ruang",
        "Jumlah Siswa",
        "Mata Pelajaran Diampu",
        "Hadir Hari Ini (%)",
        "Rata-rata Bulanan (%)",
      ],
      filteredClasses.map((c) => [
        c.name,
        c.grade,
        c.major,
        c.homeroomTeacher,
        c.room,
        c.studentCount,
        c.subjectsTaught.map((m) => m.name).join("; "),
        c.attendanceRateToday,
        c.attendanceRateMonth,
      ]),
    );

    toast({
      title: "Daftar kelas berhasil diekspor",
      description: `${filteredClasses.length} kelas disimpan sebagai berkas CSV.`,
      variant: "success",
    });
  };

  return (
    <>
      <PageMeta
        title="Kelas yang Diampu | SIPSI Absensi"
        description="Daftar rombongan belajar yang ditugaskan kepada guru beserta statistik kehadiran dan tautan siswa."
      />
      <PageBreadcrumb pageTitle="Kelas yang Diampu" />

      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div>
            <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
              Daftar Kelas yang Diampu
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Menampilkan khusus rombongan belajar yang menjadi tanggung jawab mengajar Anda.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            className="gap-2 self-start sm:self-auto"
          >
            <DownloadIcon className="size-4" />
            <span>Ekspor CSV</span>
          </Button>
        </div>

        <DevDataNotice source={state.source} moduleName="Data Kelas Diampu" />

        {/* KPI Ringkas */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Total Kelas
              </span>
              <TableIcon className="size-5 text-royal-600 dark:text-brand-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(state.items.length)} Kelas
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Tahun ajaran aktif 2026/2027
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Total Siswa Diampu
              </span>
              <UsersIcon className="size-5 text-sky-600 dark:text-sky-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(totalStudents)} Siswa
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Rata-rata{" "}
              {state.items.length > 0
                ? Math.round(totalStudents / state.items.length)
                : 0}{" "}
              siswa per kelas
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Rata-rata Kehadiran
              </span>
              <CheckCircleIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianPercent(avgTodayRate)}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Rata-rata bulanan: {formatIndonesianPercent(avgMonthRate)}
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["ALL", "X", "XI", "XII"] as GradeFilter[]).map((grade) => {
                const active = gradeFilter === grade;
                return (
                  <Button
                    key={grade}
                    type="button"
                    size="xs"
                    variant={active ? "default" : "outline"}
                    onClick={() => setGradeFilter(grade)}
                    className={cn(
                      active && "bg-royal-600 text-white hover:bg-royal-700",
                    )}
                  >
                    {grade === "ALL" ? "Semua Tingkat" : `Kelas ${grade}`}
                  </Button>
                );
              })}
            </div>

            <div className="relative w-full sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama kelas, wali kelas, ruang..."
                className="h-9.5 ps-10 text-sm"
              />
            </div>
          </CardContent>
        </Card>

        {/* Grid Kelas */}
        {state.loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
        ) : state.error ? (
          <ErrorStateCard
            title="Gagal memuat daftar kelas"
            description={state.error}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : filteredClasses.length === 0 ? (
          <EmptyStateCard
            title="Kelas tidak ditemukan"
            description="Tidak ada kelas yang cocok dengan filter atau kata kunci pencarian Anda."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setGradeFilter("ALL");
                  setSearchQuery("");
                }}
              >
                Reset Filter
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredClasses.map((cls) => (
              <Card
                key={cls.id}
                className="card-interactive rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="text-lg font-semibold text-navy-900 dark:text-white/95">
                          {cls.name}
                        </CardTitle>
                        <Badge variant="light" color="primary" size="sm">
                          {cls.major}
                        </Badge>
                        <Badge variant="light" color="gray" size="sm">
                          {cls.room}
                        </Badge>
                      </div>
                      <CardDescription className="mt-1">
                        Wali Kelas: {cls.homeroomTeacher} &middot;{" "}
                        {cls.studentCount} siswa
                      </CardDescription>
                    </div>
                    <div className="text-end">
                      <span className="text-lg font-bold text-royal-600 tabular-nums dark:text-brand-400">
                        {formatIndonesianPercent(cls.attendanceRateToday)}
                      </span>
                      <span className="block text-[11px] text-gray-500">
                        Hari ini
                      </span>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Mapel yang diajar */}
                  <div className="flex flex-wrap gap-1.5">
                    {cls.subjectsTaught.map((m) => (
                      <Badge key={m.id} variant="light" color="info" size="sm">
                        {m.code} · {m.name}
                      </Badge>
                    ))}
                  </div>

                  {/* Progress Kehadiran */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                      <span>Kehadiran hari ini</span>
                      <span className="tabular-nums">
                        Bulanan: {formatIndonesianPercent(cls.attendanceRateMonth)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                      <div
                        className="h-full rounded-full bg-linear-to-r from-royal-500 to-brand-400"
                        style={{
                          width: `${Math.min(100, Math.max(0, cls.attendanceRateToday))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* 4 angka mini */}
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-xl bg-emerald-50/75 p-2 dark:bg-emerald-500/10">
                      <p className="text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                        {cls.hadirHariIni}
                      </p>
                      <p className="text-[11px] text-gray-600 dark:text-gray-400">
                        Hadir
                      </p>
                    </div>
                    <div className="rounded-xl bg-amber-50/75 p-2 dark:bg-amber-500/10">
                      <p className="text-sm font-bold text-amber-700 tabular-nums dark:text-amber-400">
                        {cls.terlambatHariIni}
                      </p>
                      <p className="text-[11px] text-gray-600 dark:text-gray-400">
                        Telat
                      </p>
                    </div>
                    <div className="rounded-xl bg-sky-50/75 p-2 dark:bg-sky-500/10">
                      <p className="text-sm font-bold text-sky-700 tabular-nums dark:text-sky-400">
                        {cls.izinSakitHariIni}
                      </p>
                      <p className="text-[11px] text-gray-600 dark:text-gray-400">
                        Izin/Skt
                      </p>
                    </div>
                    <div className="rounded-xl bg-red-50/75 p-2 dark:bg-red-500/10">
                      <p className="text-sm font-bold text-red-700 tabular-nums dark:text-red-400">
                        {cls.tidakHadirHariIni}
                      </p>
                      <p className="text-[11px] text-gray-600 dark:text-gray-400">
                        Alpa
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Jadwal terdekat: <strong>{cls.nextScheduleLabel}</strong>
                  </p>

                  {/* Aksi */}
                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setSelectedClass(cls)}
                      className="gap-1.5"
                    >
                      <EyeIcon className="size-3.5" />
                      <span>Detail</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      nativeButton={false}
                      render={
                        <Link
                          to={`/rekap-absensi?kelas=${encodeURIComponent(cls.id)}`}
                        />
                      }
                    >
                      Rekap Absensi
                    </Button>
                    <Button
                      size="xs"
                      nativeButton={false}
                      render={
                        <Link
                          to={`/data-siswa?kelas=${encodeURIComponent(cls.id)}`}
                        />
                      }
                      className="bg-royal-600 text-white hover:bg-royal-700"
                    >
                      Daftar Siswa
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Dialog Detail Kelas */}
      <Dialog
        open={Boolean(selectedClass)}
        onOpenChange={(open) => {
          if (!open) setSelectedClass(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {selectedClass && (
            <>
              <DialogHeader>
                <DialogTitle>Detail Kelas {selectedClass.name}</DialogTitle>
                <DialogDescription>
                  Informasi rombongan belajar dan ringkasan kehadiran.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Wali Kelas</span>
                    <p className="mt-0.5 font-semibold text-navy-900 dark:text-white">
                      {selectedClass.homeroomTeacher}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Ruang &amp; Jurusan</span>
                    <p className="mt-0.5 font-semibold text-navy-900 dark:text-white">
                      {selectedClass.room} ({selectedClass.major})
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Hadir Hari Ini</span>
                    <p className="mt-0.5 font-semibold text-royal-600 tabular-nums dark:text-brand-400">
                      {formatIndonesianPercent(selectedClass.attendanceRateToday)} (
                      {selectedClass.hadirHariIni}/{selectedClass.studentCount})
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Rata-rata Bulanan</span>
                    <p className="mt-0.5 font-semibold text-navy-900 tabular-nums dark:text-white">
                      {formatIndonesianPercent(selectedClass.attendanceRateMonth)}
                    </p>
                  </div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                  <span className="text-xs text-gray-500">Jadwal Terdekat</span>
                  <p className="mt-0.5 font-medium text-navy-900 dark:text-white">
                    {selectedClass.nextScheduleLabel}
                  </p>
                </div>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={
                    <Link
                      to={`/jadwal?kelas=${encodeURIComponent(selectedClass.id)}`}
                    />
                  }
                >
                  Lihat Jadwal Kelas
                </Button>
                <Button
                  nativeButton={false}
                  render={
                    <Link
                      to={`/data-siswa?kelas=${encodeURIComponent(selectedClass.id)}`}
                    />
                  }
                  className="bg-royal-600 text-white hover:bg-royal-700"
                >
                  Buka Daftar Siswa
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
