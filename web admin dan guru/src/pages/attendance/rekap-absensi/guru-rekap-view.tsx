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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  DownloadIcon,
  EyeIcon,
  FilePdfIcon,
  InfoCircleIcon,
  OctagonAlertIcon,
  SearchIcon,
} from "@/icons";
import { fetchGuruAttendanceRecap } from "@/services/guru-api";
import type {
  AttendanceStatus,
  DataSourceMode,
  GuruAttendanceRecord,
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
import { Link, useSearchParams } from "react-router";
import { LeaveRequestsPanel } from "./leave-requests-panel";
import { ParentNotificationsPanel } from "./parent-notifications-panel";
import { AnnouncementsPanel } from "./announcements-panel";

const PAGE_SIZE = 10;

const STATUS_BADGE_MAP: Record<
  AttendanceStatus,
  { label: string; color: "success" | "warning" | "info" | "error" }
> = {
  hadir: { label: "Hadir", color: "success" },
  terlambat: { label: "Terlambat", color: "warning" },
  izin: { label: "Izin", color: "info" },
  sakit: { label: "Sakit", color: "info" },
  tidak_hadir: { label: "Tidak Hadir", color: "error" },
};

const METHOD_LABEL: Record<GuruAttendanceRecord["verificationMethod"], string> =
  {
    gps_wajah: "GPS + Wajah",
    manual_guru: "Manual Guru",
    belum_absen: "Belum Absen",
  };

function getInitialDateRange() {
  const todayIso = getLocalIsoDate();
  return {
    start: addLocalDays(todayIso, -13),
    end: todayIso,
  };
}

interface FetchState {
  loading: boolean;
  error: string | null;
  items: GuruAttendanceRecord[];
  source: DataSourceMode;
}

export function GuruRekapView() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [defaultRange] = useState(getInitialDateRange);

  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [selectedClass, setSelectedClass] = useState(
    searchParams.get("kelas") ?? "ALL",
  );
  const [selectedSubject, setSelectedSubject] = useState("ALL");
  const [selectedStatus, setSelectedStatus] = useState<"ALL" | AttendanceStatus>(
    "ALL",
  );
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [page, setPage] = useState(0);
  const [detailRecord, setDetailRecord] = useState<GuruAttendanceRecord | null>(
    null,
  );
  const [reloadNonce, setReloadNonce] = useState(0);

  const [state, setState] = useState<FetchState>({
    loading: true,
    error: null,
    items: [],
    source: "dev-sample",
  });

  useEffect(() => {
    const controller = new AbortController();
    fetchGuruAttendanceRecap(controller.signal)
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
              : "Gagal mengambil data rekap absensi.",
        }));
      });
    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of state.items) {
      map.set(r.classId, r.className);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [state.items]);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of state.items) {
      map.set(r.subjectId, `${r.subjectCode} - ${r.subjectName}`);
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [state.items]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.items
      .filter((record) => {
        if (startDate && record.date < startDate) return false;
        if (endDate && record.date > endDate) return false;
        if (selectedClass !== "ALL" && record.classId !== selectedClass)
          return false;
        if (selectedSubject !== "ALL" && record.subjectId !== selectedSubject)
          return false;
        if (selectedStatus !== "ALL" && record.status !== selectedStatus)
          return false;
        if (q) {
          const hay =
            `${record.studentName} ${record.nis} ${record.className} ${record.subjectName} ${record.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.sessionTime.localeCompare(a.sessionTime),
      );
  }, [
    state.items,
    startDate,
    endDate,
    selectedClass,
    selectedSubject,
    selectedStatus,
    searchQuery,
  ]);

  const summary = useMemo(() => {
    const counts = {
      hadir: 0,
      terlambat: 0,
      izinSakit: 0,
      tidakHadir: 0,
    };
    for (const rec of filteredRecords) {
      if (rec.status === "hadir") counts.hadir += 1;
      else if (rec.status === "terlambat") counts.terlambat += 1;
      else if (rec.status === "izin" || rec.status === "sakit")
        counts.izinSakit += 1;
      else counts.tidakHadir += 1;
    }
    return counts;
  }, [filteredRecords]);

  const totalFiltered = filteredRecords.length;
  const pct = (n: number) =>
    totalFiltered > 0 ? formatIndonesianPercent((n / totalFiltered) * 100) : "0%";

  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedRecords = useMemo(() => {
    const start = safePage * PAGE_SIZE;
    return filteredRecords.slice(start, start + PAGE_SIZE);
  }, [filteredRecords, safePage]);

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
    if (filteredRecords.length === 0) {
      toast({
        title: "Tidak ada data rekap untuk diekspor",
        variant: "warning",
      });
      return;
    }

    downloadCsvFile(
      `rekap-absensi-guru-${startDate}-sd-${endDate}.csv`,
      [
        "Tanggal",
        "Jam Sesi",
        "NIS",
        "Nama Siswa",
        "Kelas",
        "Mata Pelajaran",
        "Status",
        "Waktu Check-in",
        "Metode Verifikasi",
        "Jarak GPS (m)",
        "Catatan",
      ],
      filteredRecords.map((r) => [
        r.date,
        r.sessionTime,
        r.nis,
        r.studentName,
        r.className,
        r.subjectName,
        STATUS_BADGE_MAP[r.status].label,
        r.checkInTime ?? "-",
        METHOD_LABEL[r.verificationMethod],
        r.gpsDistanceMeters !== null ? r.gpsDistanceMeters : "-",
        r.notes,
      ]),
    );

    toast({
      title: "Rekap absensi berhasil diekspor",
      description: `${filteredRecords.length} catatan kehadiran disimpan sebagai berkas CSV.`,
      variant: "success",
    });
  };

  return (
    <>
      <PageMeta
        title="Rekap Absensi | SIPSI Absensi"
        description="Penelusuran riwayat presensi siswa pada kelas yang diampu guru dengan filter lengkap dan ekspor CSV."
      />
      <PageBreadcrumb pageTitle="Rekap Absensi" />

      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div>
            <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
              Rekap Kehadiran Siswa
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Riwayat presensi per tanggal, kelas, mata pelajaran, dan status kehadiran.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              className="gap-2"
            >
              <DownloadIcon className="size-4" />
              <span>Ekspor CSV</span>
            </Button>
            <Button
              size="sm"
              nativeButton={false}
              render={<Link to="/laporan" />}
              className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
            >
              <FilePdfIcon className="size-4" />
              <span>Buka Laporan</span>
            </Button>
          </div>
        </div>

        <DevDataNotice source={state.source} moduleName="Rekap Absensi" />

        {/* Panel Persetujuan Izin / Sakit dari HP Siswa */}
        <LeaveRequestsPanel
          mode="guru"
          onReviewed={() => setReloadNonce((n) => n + 1)}
        />

        {/* Notifikasi Orang Tua Kelas yang Diampu Guru */}
        <ParentNotificationsPanel mode="guru" />

        {/* Pengumuman Sekolah & Broadcast WA Orang Tua */}
        <AnnouncementsPanel mode="guru" />

        {/* 4 Kartu Ringkasan */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Hadir
              </span>
              <CheckCircleIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(summary.hadir)}
              </span>
              <Badge variant="light" color="success" size="sm">
                {pct(summary.hadir)}
              </Badge>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Terlambat
              </span>
              <ClockIcon className="size-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(summary.terlambat)}
              </span>
              <Badge variant="light" color="warning" size="sm">
                {pct(summary.terlambat)}
              </Badge>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Izin / Sakit
              </span>
              <InfoCircleIcon className="size-5 text-sky-600 dark:text-sky-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(summary.izinSakit)}
              </span>
              <Badge variant="light" color="info" size="sm">
                {pct(summary.izinSakit)}
              </Badge>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Tidak Hadir
              </span>
              <OctagonAlertIcon className="size-5 text-red-600 dark:text-red-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(summary.tidakHadir)}
              </span>
              <Badge variant="light" color="error" size="sm">
                {pct(summary.tidakHadir)}
              </Badge>
            </div>
          </div>
        </div>

        {/* Panel Filter */}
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
                  placeholder="Cari nama siswa, NIS, atau catatan..."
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
                  aria-label="Filter status kehadiran"
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(
                      e.target.value as "ALL" | AttendanceStatus,
                    );
                    setPage(0);
                  }}
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="hadir">Hadir</option>
                  <option value="terlambat">Terlambat</option>
                  <option value="izin">Izin</option>
                  <option value="sakit">Sakit</option>
                  <option value="tidak_hadir">Tidak Hadir</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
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
                      {m.label}
                    </option>
                  ))}
                </select>

                <span className="text-xs text-gray-500 dark:text-gray-400">
                  Ditemukan{" "}
                  <strong className="text-navy-900 dark:text-white">
                    {formatIndonesianNumber(totalFiltered)}
                  </strong>{" "}
                  catatan presensi
                </span>
              </div>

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

        {/* Tabel Rekap */}
        {state.loading ? (
          <TableSkeleton rows={8} columns={6} />
        ) : state.error ? (
          <ErrorStateCard
            title="Gagal memuat rekap absensi"
            description={state.error}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : pagedRecords.length === 0 ? (
          <EmptyStateCard
            title="Tidak ada catatan presensi yang sesuai"
            description="Sesuaikan rentang tanggal, kelas, atau status kehadiran untuk melihat riwayat presensi."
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
                      Tanggal &amp; Sesi
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Siswa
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
                      Verifikasi &amp; Waktu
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
                  {pagedRecords.map((record) => {
                    const badge = STATUS_BADGE_MAP[record.status];
                    return (
                      <TableRow
                        key={record.id}
                        className="transition-colors hover:bg-gray-50/80 dark:hover:bg-white/2"
                      >
                        <TableCell className="px-4 py-3.5 text-sm">
                          <span className="font-medium text-navy-900 dark:text-white">
                            {formatIndonesianDate(record.date)}
                          </span>
                          <span className="block text-xs text-gray-500 tabular-nums dark:text-gray-400">
                            {record.sessionTime} WIB
                          </span>
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-sm">
                          <span className="font-semibold text-navy-900 dark:text-white/95">
                            {record.studentName}
                          </span>
                          <span className="block text-xs text-gray-500 tabular-nums dark:text-gray-400">
                            NIS {record.nis}
                          </span>
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-sm">
                          <span className="font-medium text-navy-900 dark:text-white">
                            {record.className}
                          </span>
                          <span className="block text-xs text-gray-500 dark:text-gray-400">
                            {record.subjectName}
                          </span>
                        </TableCell>

                        <TableCell className="px-4 py-3.5">
                          <Badge variant="light" color={badge.color} size="sm">
                            {badge.label}
                          </Badge>
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-xs text-gray-600 dark:text-gray-300">
                          <span className="font-medium">
                            {METHOD_LABEL[record.verificationMethod]}
                          </span>
                          <span className="block text-gray-500 tabular-nums dark:text-gray-400">
                            {record.checkInTime
                              ? `Check-in ${record.checkInTime} WIB`
                              : "Tidak ada check-in"}
                            {record.gpsDistanceMeters !== null
                              ? ` · ${record.gpsDistanceMeters} m`
                              : ""}
                          </span>
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-end">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => setDetailRecord(record)}
                            className="gap-1.5"
                          >
                            <EyeIcon className="size-3.5" />
                            <span>Detail</span>
                          </Button>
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
                {Math.min((safePage + 1) * PAGE_SIZE, totalFiltered)} dari{" "}
                {totalFiltered} catatan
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

      {/* Dialog Detail Catatan Presensi */}
      <Dialog
        open={Boolean(detailRecord)}
        onOpenChange={(open) => {
          if (!open) setDetailRecord(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {detailRecord && (
            <>
              <DialogHeader>
                <DialogTitle>Detail Catatan Kehadiran</DialogTitle>
                <DialogDescription>
                  {detailRecord.studentName} · NIS {detailRecord.nis}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                  <span className="text-xs text-gray-500">Status Kehadiran</span>
                  <Badge
                    variant="light"
                    color={STATUS_BADGE_MAP[detailRecord.status].color}
                    size="default"
                  >
                    {STATUS_BADGE_MAP[detailRecord.status].label}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Tanggal</span>
                    <p className="mt-0.5 font-medium text-navy-900 dark:text-white">
                      {formatIndonesianDate(detailRecord.date)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Jam Sesi</span>
                    <p className="mt-0.5 font-medium text-navy-900 tabular-nums dark:text-white">
                      {detailRecord.sessionTime} WIB
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Kelas &amp; Mapel</span>
                    <p className="mt-0.5 font-medium text-navy-900 dark:text-white">
                      {detailRecord.className} · {detailRecord.subjectCode}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Check-in &amp; GPS</span>
                    <p className="mt-0.5 font-medium text-navy-900 tabular-nums dark:text-white">
                      {detailRecord.checkInTime ?? "-"}
                      {detailRecord.gpsDistanceMeters !== null
                        ? ` (${detailRecord.gpsDistanceMeters} m)`
                        : ""}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                  <span className="text-xs text-gray-500">Catatan</span>
                  <p className="mt-0.5 text-gray-700 dark:text-gray-300">
                    {detailRecord.notes || "-"}
                  </p>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDetailRecord(null)}
                >
                  Tutup
                </Button>
                {detailRecord.sessionId && (
                  <Button
                    nativeButton={false}
                    render={
                      <Link
                        to={`/sesi-absensi/${encodeURIComponent(detailRecord.sessionId)}`}
                      />
                    }
                    className="bg-royal-600 text-white hover:bg-royal-700"
                  >
                    Lihat Detail Sesi
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
