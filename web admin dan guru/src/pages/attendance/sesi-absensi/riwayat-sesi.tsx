import { DevDataNotice } from "@/components/shared/dev-data-notice";
import {
  EmptyStateCard,
  ErrorStateCard,
  TableSkeleton,
} from "@/components/shared/motion/loading-states";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/contexts";
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  DownloadIcon,
  EyeIcon,
  SearchIcon,
  UsersIcon,
} from "@/icons";
import { fetchGuruClasses, fetchGuruSubjects } from "@/services/guru-api";
import { fetchGuruSessions } from "@/services/guru-session-api";
import type {
  AttendanceSessionStatus,
  DataSourceMode,
  GuruAttendanceSession,
  GuruClassItem,
  GuruSubjectItem,
} from "@/types/guru";
import {
  addLocalDays,
  downloadCsvFile,
  formatIndonesianDate,
  formatIndonesianNumber,
  formatIndonesianPercent,
  getLocalIsoDate,
} from "@/utils";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { SESSION_STATUS_META } from "./session-ui-meta";

const PAGE_SIZE = 8;

function getDefaultRange() {
  const todayIso = getLocalIsoDate();
  return {
    start: addLocalDays(todayIso, -29),
    end: todayIso,
  };
}

interface HistoryState {
  loading: boolean;
  error: string | null;
  items: GuruAttendanceSession[];
  source: DataSourceMode;
}

export default function RiwayatSesiPage() {
  const { toast } = useToast();
  const [defaultRange] = useState(getDefaultRange);

  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [selectedClass, setSelectedClass] = useState("ALL");
  const [selectedSubject, setSelectedSubject] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState<
    "ALL" | AttendanceSessionStatus
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [classOptions, setClassOptions] = useState<GuruClassItem[]>([]);
  const [subjectOptions, setSubjectOptions] = useState<GuruSubjectItem[]>([]);

  const [state, setState] = useState<HistoryState>({
    loading: true,
    error: null,
    items: [],
    source: "dev-sample",
  });

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchGuruClasses(controller.signal),
      fetchGuruSubjects(controller.signal),
    ])
      .then(([clsRes, subjRes]) => {
        if (controller.signal.aborted) return;
        setClassOptions(clsRes.data);
        setSubjectOptions(subjRes.data);
      })
      .catch(() => {
        // Fallback kosong
      });
    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchGuruSessions(
      {
        startDate,
        endDate,
        classId: selectedClass,
        subjectId: selectedSubject,
        status: selectedStatus,
        search: searchQuery,
      },
      controller.signal,
    )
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
              : "Gagal mengambil riwayat sesi absensi.",
        }));
      });
    return () => {
      controller.abort();
    };
  }, [
    startDate,
    endDate,
    selectedClass,
    selectedSubject,
    selectedStatus,
    searchQuery,
    reloadNonce,
  ]);

  const totalPages = Math.max(1, Math.ceil(state.items.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedItems = useMemo(() => {
    const start = safePage * PAGE_SIZE;
    return state.items.slice(start, start + PAGE_SIZE);
  }, [state.items, safePage]);

  const completedCount = state.items.filter(
    (s) => s.status === "selesai",
  ).length;
  const activeCount = state.items.filter(
    (s) => s.status === "berlangsung",
  ).length;
  const avgAttendanceRate = useMemo(() => {
    const effective = state.items.filter((s) => s.status !== "belum_dimulai");
    if (effective.length === 0) return 0;
    const sum = effective.reduce((acc, s) => acc + s.stats.attendanceRate, 0);
    return Number((sum / effective.length).toFixed(1));
  }, [state.items]);

  const hasFilters =
    startDate !== defaultRange.start ||
    endDate !== defaultRange.end ||
    selectedClass !== "ALL" ||
    selectedSubject !== "ALL" ||
    selectedStatus !== "ALL" ||
    searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setStartDate(defaultRange.start);
    setEndDate(defaultRange.end);
    setSelectedClass("ALL");
    setSelectedSubject("ALL");
    setSelectedStatus("ALL");
    setSearchQuery("");
    setPage(0);
  };

  const handleExportCsv = () => {
    if (state.items.length === 0) {
      toast({
        title: "Tidak ada riwayat sesi untuk diekspor",
        variant: "warning",
      });
      return;
    }

    downloadCsvFile(
      `riwayat-sesi-absensi-${startDate}-sd-${endDate}.csv`,
      [
        "Tanggal",
        "Jam Mulai",
        "Jam Selesai",
        "Kelas",
        "Kode Mapel",
        "Mata Pelajaran",
        "Ruang",
        "Status Sesi",
        "Total Siswa",
        "Hadir",
        "Terlambat",
        "Izin",
        "Sakit",
        "Alpa",
        "Persentase Hadir (%)",
      ],
      state.items.map((s) => [
        s.date,
        s.startTime,
        s.endTime,
        s.className,
        s.subjectCode,
        s.subjectName,
        s.room,
        SESSION_STATUS_META[s.status].label,
        s.stats.totalStudents,
        s.stats.hadir,
        s.stats.terlambat,
        s.stats.izin,
        s.stats.sakit,
        s.stats.alpa,
        s.stats.attendanceRate,
      ]),
    );

    toast({
      title: "Riwayat sesi berhasil diekspor",
      description: `${state.items.length} sesi disimpan sebagai berkas CSV.`,
      variant: "success",
    });
  };

  return (
    <>
      <PageMeta
        title="Riwayat Sesi Absensi | SIPSI Absensi"
        description="Penelusuran riwayat sesi absensi guru dengan filter tanggal, kelas, mata pelajaran, status sesi, dan ekspor CSV."
      />
      <PageBreadcrumb pageTitle="Riwayat Sesi Absensi" />

      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="icon-xs"
                nativeButton={false}
                render={<Link to="/sesi-absensi" />}
                aria-label="Kembali ke Sesi Absensi"
              >
                <ArrowLeftIcon className="size-4" />
              </Button>
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Riwayat Sesi Absensi
              </h1>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Seluruh sesi absensi yang pernah dibuat pada kelas dan mata pelajaran yang Anda ampu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              className="gap-1.5"
            >
              <DownloadIcon className="size-4" />
              <span>Ekspor CSV</span>
            </Button>
            <Button
              size="sm"
              nativeButton={false}
              render={<Link to="/sesi-absensi" />}
              className="bg-royal-600 text-white hover:bg-royal-700"
            >
              Sesi Hari Ini
            </Button>
          </div>
        </div>

        <DevDataNotice source={state.source} moduleName="Riwayat Sesi" />

        {/* 4 Kartu Ringkasan */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase">
                Total Sesi
              </span>
              <CalendarIcon className="size-4.5 text-royal-600 dark:text-brand-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(state.items.length)}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase">
                Selesai
              </span>
              <CheckCircleIcon className="size-4.5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(completedCount)}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase">
                Berlangsung
              </span>
              <ClockIcon className="size-4.5 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(activeCount)}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase">
                Rata Kehadiran
              </span>
              <Badge variant="light" color="primary" size="sm">
                Rata-rata
              </Badge>
            </div>
            <p className="mt-2 text-2xl font-bold text-royal-600 tabular-nums dark:text-brand-400">
              {formatIndonesianPercent(avgAttendanceRate)}
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardContent className="space-y-3 p-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Cari kelas, mapel, ruang, catatan..."
                  className="h-10 ps-10"
                />
              </div>

              <div className="md:col-span-2">
                <Input
                  type="date"
                  aria-label="Tanggal mulai"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(0);
                  }}
                  className="h-10 text-xs"
                />
              </div>

              <div className="md:col-span-2">
                <Input
                  type="date"
                  aria-label="Tanggal akhir"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(0);
                  }}
                  className="h-10 text-xs"
                />
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Filter kelas"
                  value={selectedClass}
                  onChange={(e) => {
                    setSelectedClass(e.target.value);
                    setPage(0);
                  }}
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="ALL">Semua Kelas</option>
                  {classOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  aria-label="Filter status sesi"
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(
                      e.target.value as "ALL" | AttendanceSessionStatus,
                    );
                    setPage(0);
                  }}
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="belum_dimulai">Belum Dimulai</option>
                  <option value="berlangsung">Berlangsung</option>
                  <option value="selesai">Selesai</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                aria-label="Filter mata pelajaran"
                value={selectedSubject}
                onChange={(e) => {
                  setSelectedSubject(e.target.value);
                  setPage(0);
                }}
                className="h-9 rounded-lg border border-gray-300 bg-white px-3 text-xs text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="ALL">Semua Mata Pelajaran</option>
                {subjectOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} – {m.name}
                  </option>
                ))}
              </select>

              {hasFilters && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={handleResetFilters}
                >
                  Reset Filter
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Tabel Riwayat */}
        {state.loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : state.error ? (
          <ErrorStateCard
            title="Gagal memuat riwayat sesi"
            description={state.error}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : pagedItems.length === 0 ? (
          <EmptyStateCard
            title="Tidak ada riwayat sesi pada filter ini"
            description="Sesuaikan rentang tanggal, kelas, mata pelajaran, atau status sesi."
            action={
              hasFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  Reset Filter
                </Button>
              ) : undefined
            }
          />
        ) : (
          <Card className="overflow-hidden rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="border-b border-gray-100 bg-gray-50/80 dark:border-gray-800 dark:bg-white/3">
                  <TableRow>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Tanggal &amp; Jam
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Kelas &amp; Mapel
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Status
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Statistik Kehadiran
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-end text-xs font-semibold text-gray-500 uppercase"
                    >
                      Aksi
                    </TableCell>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {pagedItems.map((session) => {
                    const meta = SESSION_STATUS_META[session.status];
                    return (
                      <TableRow
                        key={session.id}
                        className="transition-colors hover:bg-gray-50/75 dark:hover:bg-white/2"
                      >
                        <TableCell className="px-4 py-3.5 text-sm">
                          <span className="font-semibold text-navy-900 dark:text-white">
                            {formatIndonesianDate(session.date)}
                          </span>
                          <span className="block text-xs text-gray-500 tabular-nums dark:text-gray-400">
                            {session.startTime} – {session.endTime} WIB
                          </span>
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-sm">
                          <span className="font-semibold text-navy-900 dark:text-white">
                            {session.className}
                          </span>
                          <span className="block text-xs text-gray-500 dark:text-gray-400">
                            {session.subjectName} · {session.room}
                          </span>
                        </TableCell>

                        <TableCell className="px-4 py-3.5">
                          <Badge
                            variant={
                              session.status === "berlangsung"
                                ? "solid"
                                : "light"
                            }
                            color={meta.color}
                            size="sm"
                          >
                            {meta.label}
                          </Badge>
                        </TableCell>

                        <TableCell className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                            <span className="font-semibold text-royal-600 dark:text-brand-400">
                              {formatIndonesianPercent(
                                session.stats.attendanceRate,
                              )}
                            </span>
                            <span className="text-gray-400">·</span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              H:{session.stats.hadir}
                            </span>
                            <span className="text-amber-600 dark:text-amber-400">
                              T:{session.stats.terlambat}
                            </span>
                            <span className="text-sky-600 dark:text-sky-400">
                              I:{session.stats.izin}
                            </span>
                            <span className="text-blue-600 dark:text-blue-400">
                              S:{session.stats.sakit}
                            </span>
                            <span className="text-red-600 dark:text-red-400">
                              A:{session.stats.alpa}
                            </span>
                          </div>
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-end">
                          <div className="inline-flex items-center gap-1.5">
                            {session.status === "berlangsung" && (
                              <Button
                                size="xs"
                                nativeButton={false}
                                render={
                                  <Link
                                    to={`/sesi-absensi/${encodeURIComponent(session.id)}/presensi`}
                                  />
                                }
                                className="gap-1 bg-royal-600 text-white hover:bg-royal-700"
                              >
                                <UsersIcon className="size-3.5" />
                                <span>Presensi</span>
                              </Button>
                            )}
                            <Button
                              size="xs"
                              variant="outline"
                              nativeButton={false}
                              render={
                                <Link
                                  to={`/sesi-absensi/${encodeURIComponent(session.id)}`}
                                />
                              }
                              className="gap-1"
                            >
                              <EyeIcon className="size-3.5" />
                              <span>Detail</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 px-4 py-3.5 text-xs text-gray-500 sm:flex-row dark:border-gray-800 dark:text-gray-400">
              <span>
                Menampilkan {safePage * PAGE_SIZE + 1}–
                {Math.min((safePage + 1) * PAGE_SIZE, state.items.length)} dari{" "}
                {state.items.length} sesi
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  aria-label="Halaman sebelumnya"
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
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  aria-label="Halaman berikutnya"
                >
                  <ChevronRightIcon className="size-4" />
                </Button>
              </div>
            </div>
          </Card>
        )}
      </div>
    </>
  );
}
