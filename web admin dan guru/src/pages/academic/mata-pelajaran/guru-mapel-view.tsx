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
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  DocIcon,
  DownloadIcon,
  EyeIcon,
  SearchIcon,
} from "@/icons";
import { fetchGuruSubjects } from "@/services/guru-api";
import type { DataSourceMode, GuruSubjectItem } from "@/types/guru";
import {
  cn,
  downloadCsvFile,
  formatIndonesianNumber,
  formatIndonesianPercent,
  getLocalIsoDate,
} from "@/utils";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";

type CategoryFilter = "ALL" | "Wajib" | "Peminatan" | "Muatan Lokal";

interface FetchState {
  loading: boolean;
  error: string | null;
  items: GuruSubjectItem[];
  source: DataSourceMode;
}

export function GuruMapelView() {
  const { toast } = useToast();
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubject, setSelectedSubject] =
    useState<GuruSubjectItem | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [state, setState] = useState<FetchState>({
    loading: true,
    error: null,
    items: [],
    source: "dev-sample",
  });

  useEffect(() => {
    const controller = new AbortController();
    fetchGuruSubjects(controller.signal)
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
              : "Gagal memuat daftar mata pelajaran.",
        }));
      });
    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.items.filter((item) => {
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const classes = item.classes.map((c) => c.name).join(" ");
        const hay =
          `${item.code} ${item.name} ${item.category} ${item.description} ${classes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.items, categoryFilter, searchQuery]);

  const totalWeeklyHours = state.items.reduce(
    (sum, m) => sum + m.hoursPerWeek,
    0,
  );
  const avgAttendance =
    state.items.length > 0
      ? state.items.reduce((sum, m) => sum + m.averageAttendanceRate, 0) /
        state.items.length
      : 0;

  const handleExportCsv = () => {
    if (filteredSubjects.length === 0) {
      toast({
        title: "Tidak ada mata pelajaran untuk diekspor",
        variant: "warning",
      });
      return;
    }

    downloadCsvFile(
      `mata-pelajaran-guru-${getLocalIsoDate()}.csv`,
      [
        "Kode",
        "Nama Mata Pelajaran",
        "Kategori",
        "JP / Minggu",
        "KKM",
        "Semester",
        "Kelas Diampu",
        "Total Siswa",
        "Rata-rata Kehadiran (%)",
      ],
      filteredSubjects.map((m) => [
        m.code,
        m.name,
        m.category,
        m.hoursPerWeek,
        m.kkm,
        m.semester,
        m.classes.map((c) => c.name).join("; "),
        m.totalStudents,
        m.averageAttendanceRate,
      ]),
    );

    toast({
      title: "Daftar mata pelajaran berhasil diekspor",
      description: `${filteredSubjects.length} mata pelajaran disimpan sebagai berkas CSV.`,
      variant: "success",
    });
  };

  return (
    <>
      <PageMeta
        title="Mata Pelajaran | SIPSI Absensi"
        description="Daftar mata pelajaran yang diampu guru beserta alokasi jam pelajaran, KKM, dan rombel terkait."
      />
      <PageBreadcrumb pageTitle="Mata Pelajaran" />

      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div>
            <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
              Daftar Mata Pelajaran Diampu
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Katalog mata pelajaran yang menjadi penugasan Anda pada semester berjalan.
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

        <DevDataNotice source={state.source} moduleName="Mata Pelajaran" />

        {/* 3 KPI Ringkas */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Total Mata Pelajaran
              </span>
              <DocIcon className="size-5 text-royal-600 dark:text-brand-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(state.items.length)} Mapel
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Status penugasan aktif
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Total Alokasi Jam
              </span>
              <ClockIcon className="size-5 text-sky-600 dark:text-sky-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(totalWeeklyHours)} JP / Minggu
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Sesuai jadwal mengajar mingguan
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
              {formatIndonesianPercent(avgAttendance)}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Akumulasi kehadiran lintas kelas
            </p>
          </div>
        </div>

        {/* Filter */}
        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                ["ALL", "Wajib", "Peminatan", "Muatan Lokal"] as CategoryFilter[]
              ).map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <Button
                    key={cat}
                    type="button"
                    size="xs"
                    variant={active ? "default" : "outline"}
                    onClick={() => setCategoryFilter(cat)}
                    className={cn(
                      active && "bg-royal-600 text-white hover:bg-royal-700",
                    )}
                  >
                    {cat === "ALL" ? "Semua Kategori" : cat}
                  </Button>
                );
              })}
            </div>

            <div className="relative w-full sm:max-w-xs">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode atau nama mapel..."
                className="h-9.5 ps-10 text-sm"
              />
            </div>
          </CardContent>
        </Card>

        {/* Daftar Mata Pelajaran */}
        {state.loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
        ) : state.error ? (
          <ErrorStateCard
            title="Gagal memuat mata pelajaran"
            description={state.error}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : filteredSubjects.length === 0 ? (
          <EmptyStateCard
            title="Mata pelajaran tidak ditemukan"
            description="Coba ubah kategori atau kata kunci pencarian Anda."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setCategoryFilter("ALL");
                  setSearchQuery("");
                }}
              >
                Reset Filter
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {filteredSubjects.map((subject) => (
              <Card
                key={subject.id}
                className="card-interactive rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="solid" color="primary" size="sm">
                          {subject.code}
                        </Badge>
                        <Badge variant="light" color="info" size="sm">
                          {subject.category}
                        </Badge>
                        <Badge variant="light" color="success" size="sm">
                          KKM {subject.kkm}
                        </Badge>
                      </div>
                      <CardTitle className="mt-2.5 text-lg font-semibold text-navy-900 dark:text-white/95">
                        {subject.name}
                      </CardTitle>
                      <CardDescription className="mt-1">
                        {subject.semester} &middot; {subject.hoursPerWeek} JP /
                        minggu &middot; {subject.totalStudents} siswa
                      </CardDescription>
                    </div>
                    <div className="text-end">
                      <span className="text-lg font-bold text-royal-600 tabular-nums dark:text-brand-400">
                        {formatIndonesianPercent(subject.averageAttendanceRate)}
                      </span>
                      <span className="block text-[11px] text-gray-500">
                        Rata hadir
                      </span>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                    {subject.description}
                  </p>

                  <div>
                    <p className="mb-2 text-xs font-semibold text-gray-500 uppercase dark:text-gray-400">
                      Kelas Terkait ({subject.classes.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {subject.classes.map((cls) => (
                        <Link
                          key={cls.id}
                          to={`/data-siswa?kelas=${encodeURIComponent(cls.id)}`}
                        >
                          <Badge variant="light" color="gray" size="sm">
                            {cls.name}
                          </Badge>
                        </Link>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => setSelectedSubject(subject)}
                      className="gap-1.5"
                    >
                      <EyeIcon className="size-3.5" />
                      <span>Detail</span>
                    </Button>
                    <Button
                      size="xs"
                      nativeButton={false}
                      render={
                        <Link
                          to={`/jadwal?mapel=${encodeURIComponent(subject.id)}`}
                        />
                      }
                      className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
                    >
                      <CalendarIcon className="size-3.5" />
                      <span>Lihat Jadwal</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Dialog Detail Mata Pelajaran */}
      <Dialog
        open={Boolean(selectedSubject)}
        onOpenChange={(open) => {
          if (!open) setSelectedSubject(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {selectedSubject && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {selectedSubject.code} · {selectedSubject.name}
                </DialogTitle>
                <DialogDescription>
                  Rincian kurikulum dan distribusi rombel untuk mata pelajaran ini.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-sm">
                <p className="leading-relaxed text-gray-600 dark:text-gray-300">
                  {selectedSubject.description}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Kategori</span>
                    <p className="mt-0.5 font-semibold text-navy-900 dark:text-white">
                      {selectedSubject.category}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">KKM / Beban</span>
                    <p className="mt-0.5 font-semibold text-navy-900 dark:text-white">
                      {selectedSubject.kkm} · {selectedSubject.hoursPerWeek} JP
                    </p>
                  </div>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                  <span className="text-xs text-gray-500">Daftar Kelas</span>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {selectedSubject.classes.map((cls) => (
                      <Badge key={cls.id} variant="light" color="primary" size="sm">
                        {cls.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={
                    <Link
                      to={`/laporan?mapel=${encodeURIComponent(selectedSubject.id)}`}
                    />
                  }
                >
                  Laporan Mapel
                </Button>
                <Button
                  nativeButton={false}
                  render={
                    <Link
                      to={`/jadwal?mapel=${encodeURIComponent(selectedSubject.id)}`}
                    />
                  }
                  className="bg-royal-600 text-white hover:bg-royal-700"
                >
                  Lihat Jadwal
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
