import { DevDataNotice } from "@/components/shared/dev-data-notice";
import {
  EmptyStateCard,
  ErrorStateCard,
  TableSkeleton,
} from "@/components/shared/motion/loading-states";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
  DownloadIcon,
  EyeIcon,
  SearchIcon,
  UsersIcon,
} from "@/icons";
import { fetchGuruStudents } from "@/services/guru-api";
import type { DataSourceMode, GuruStudentItem } from "@/types/guru";
import {
  cn,
  downloadCsvFile,
  formatIndonesianNumber,
  formatIndonesianPercent,
  getInitials,
  getLocalIsoDate,
} from "@/utils";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

const PAGE_SIZE = 8;

interface FetchState {
  loading: boolean;
  error: string | null;
  items: GuruStudentItem[];
  source: DataSourceMode;
}

export function GuruSiswaView() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedClassParam = searchParams.get("kelas") ?? "ALL";

  const [selectedClass, setSelectedClass] = useState(selectedClassParam);
  const [mobileFilter, setMobileFilter] = useState<
    "ALL" | "aktif" | "belum_aktivasi"
  >("ALL");
  const [attendanceFilter, setAttendanceFilter] = useState<
    "ALL" | "baik" | "perhatian"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(0);
  const [detailStudent, setDetailStudent] = useState<GuruStudentItem | null>(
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
    fetchGuruStudents(controller.signal)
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
              : "Gagal mengambil data siswa per kelas.",
        }));
      });
    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of state.items) {
      map.set(item.classId, item.className);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [state.items]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.items.filter((student) => {
      if (selectedClass !== "ALL" && student.classId !== selectedClass) {
        return false;
      }
      if (
        mobileFilter !== "ALL" &&
        student.mobileAccountStatus !== mobileFilter
      ) {
        return false;
      }
      if (attendanceFilter === "baik" && student.attendanceRate < 90) {
        return false;
      }
      if (attendanceFilter === "perhatian" && student.attendanceRate >= 90) {
        return false;
      }
      if (q) {
        const hay =
          `${student.name} ${student.nis} ${student.nisn} ${student.className} ${student.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.items, selectedClass, mobileFilter, attendanceFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedStudents = useMemo(() => {
    const start = safePage * PAGE_SIZE;
    return filteredStudents.slice(start, start + PAGE_SIZE);
  }, [filteredStudents, safePage]);

  const mobileActiveCount = filteredStudents.filter(
    (s) => s.mobileAccountStatus === "aktif",
  ).length;
  const faceRegisteredCount = filteredStudents.filter(
    (s) => s.faceEnrollmentStatus === "terdaftar",
  ).length;
  const avgRate =
    filteredStudents.length > 0
      ? filteredStudents.reduce((sum, s) => sum + s.attendanceRate, 0) /
        filteredStudents.length
      : 0;

  const hasFilters =
    selectedClass !== "ALL" ||
    mobileFilter !== "ALL" ||
    attendanceFilter !== "ALL" ||
    searchQuery.trim().length > 0;

  const handleClassChange = (value: string) => {
    setSelectedClass(value);
    setPage(0);
    if (value === "ALL") {
      searchParams.delete("kelas");
      setSearchParams(searchParams, { replace: true });
    } else {
      setSearchParams({ kelas: value }, { replace: true });
    }
  };

  const handleResetFilters = () => {
    setSelectedClass("ALL");
    setMobileFilter("ALL");
    setAttendanceFilter("ALL");
    setSearchQuery("");
    setPage(0);
    setSearchParams({}, { replace: true });
  };

  const handleExportCsv = () => {
    if (filteredStudents.length === 0) {
      toast({
        title: "Tidak ada data siswa untuk diekspor",
        variant: "warning",
      });
      return;
    }

    downloadCsvFile(
      `daftar-siswa-guru-${getLocalIsoDate()}.csv`,
      [
        "NIS",
        "NISN",
        "Nama Siswa",
        "L/P",
        "Kelas",
        "Status Akun Mobile",
        "Status Wajah",
        "Hadir",
        "Terlambat",
        "Izin",
        "Sakit",
        "Alpa",
        "Kehadiran (%)",
      ],
      filteredStudents.map((s) => [
        s.nis,
        s.nisn,
        s.name,
        s.gender,
        s.className,
        s.mobileAccountStatus === "aktif" ? "Aktif" : "Belum Aktivasi",
        s.faceEnrollmentStatus === "terdaftar" ? "Terdaftar" : "Belum Daftar",
        s.hadirCount,
        s.terlambatCount,
        s.izinCount,
        s.sakitCount,
        s.tidakHadirCount,
        s.attendanceRate,
      ]),
    );

    toast({
      title: "Data siswa berhasil diekspor",
      description: `${filteredStudents.length} siswa disimpan sebagai berkas CSV.`,
      variant: "success",
    });
  };

  return (
    <>
      <PageMeta
        title="Informasi Siswa per Kelas | SIPSI Absensi"
        description="Daftar siswa pada kelas yang diampu guru lengkap dengan status akun mobile, biometrik wajah, dan ringkasan kehadiran."
      />
      <PageBreadcrumb pageTitle="Data Siswa" />

      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div>
            <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
              Informasi Siswa per Kelas
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Menampilkan siswa yang terdaftar pada rombongan belajar tanggung jawab Anda.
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

        <DevDataNotice source={state.source} moduleName="Data Siswa" />

        {/* 4 Ringkasan */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Siswa Ditampilkan
              </span>
              <UsersIcon className="size-5 text-royal-600 dark:text-brand-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(filteredStudents.length)}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Dari {state.items.length} sampel siswa kelas Anda
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Akun Mobile Aktif
              </span>
              <CheckCircleIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(mobileActiveCount)}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Siap presensi lewat aplikasi Flutter
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Wajah Terdaftar
              </span>
              <Badge variant="light" color="info" size="sm">
                Verifikasi
              </Badge>
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(faceRegisteredCount)}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {filteredStudents.length - faceRegisteredCount} siswa belum daftar wajah
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Rata-rata Kehadiran
              </span>
              <Badge
                variant="light"
                color={avgRate >= 90 ? "success" : "warning"}
                size="sm"
              >
                {avgRate >= 90 ? "Baik" : "Perhatian"}
              </Badge>
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianPercent(avgRate)}
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Berdasarkan filter kelas aktif
            </p>
          </div>
        </div>

        {/* Panel Filter */}
        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(0);
                }}
                placeholder="Cari nama siswa, NIS, atau NISN..."
                className="h-10 ps-10"
              />
            </div>

            <div className="md:col-span-3">
              <select
                aria-label="Filter berdasarkan kelas"
                value={selectedClass}
                onChange={(e) => handleClassChange(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="ALL">Semua Kelas Diampu</option>
                {classOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter status akun mobile"
                value={mobileFilter}
                onChange={(e) => {
                  setMobileFilter(
                    e.target.value as "ALL" | "aktif" | "belum_aktivasi",
                  );
                  setPage(0);
                }}
                className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="ALL">Semua Akun Mobile</option>
                <option value="aktif">Mobile Aktif</option>
                <option value="belum_aktivasi">Belum Aktivasi</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter kondisi kehadiran"
                value={attendanceFilter}
                onChange={(e) => {
                  setAttendanceFilter(
                    e.target.value as "ALL" | "baik" | "perhatian",
                  );
                  setPage(0);
                }}
                className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="ALL">Semua Kehadiran</option>
                <option value="baik">Baik (≥ 90%)</option>
                <option value="perhatian">Perlu Perhatian (&lt; 90%)</option>
              </select>
            </div>

            <div className="flex items-center md:col-span-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!hasFilters}
                onClick={handleResetFilters}
                className="h-10 w-full"
              >
                Reset
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Tabel Siswa */}
        {state.loading ? (
          <TableSkeleton rows={7} columns={6} />
        ) : state.error ? (
          <ErrorStateCard
            title="Gagal memuat data siswa"
            description={state.error}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : pagedStudents.length === 0 ? (
          <EmptyStateCard
            title="Tidak ada siswa yang sesuai"
            description="Ubah kata kunci pencarian atau filter kelas untuk melihat daftar siswa."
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
                      Siswa
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Kelas
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Status Mobile &amp; Wajah
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Kehadiran
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Aktivitas Terakhir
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
                  {pagedStudents.map((student) => {
                    const lowAttendance = student.attendanceRate < 90;
                    return (
                      <TableRow
                        key={student.id}
                        className="transition-colors hover:bg-gray-50/80 dark:hover:bg-white/2"
                      >
                        <TableCell className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <Avatar size="default">
                              <AvatarFallback className="bg-royal-50 text-xs font-semibold text-royal-600 dark:bg-brand-500/20 dark:text-brand-300">
                                {getInitials(student.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="text-sm font-semibold text-navy-900 dark:text-white/95">
                                {student.name}
                              </p>
                              <p className="text-xs text-gray-500 tabular-nums dark:text-gray-400">
                                NIS {student.nis} · {student.gender}
                              </p>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="px-4 py-3.5">
                          <Badge variant="light" color="primary" size="sm">
                            {student.className}
                          </Badge>
                        </TableCell>

                        <TableCell className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            <Badge
                              variant="light"
                              color={
                                student.mobileAccountStatus === "aktif"
                                  ? "success"
                                  : "warning"
                              }
                              size="sm"
                            >
                              {student.mobileAccountStatus === "aktif"
                                ? "Mobile Aktif"
                                : "Belum Aktivasi"}
                            </Badge>
                            <Badge
                              variant="light"
                              color={
                                student.faceEnrollmentStatus === "terdaftar"
                                  ? "info"
                                  : "gray"
                              }
                              size="sm"
                            >
                              {student.faceEnrollmentStatus === "terdaftar"
                                ? "Wajah OK"
                                : "Wajah Belum"}
                            </Badge>
                          </div>
                        </TableCell>

                        <TableCell className="px-4 py-3.5">
                          <div className="w-32 space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span
                                className={cn(
                                  "font-semibold tabular-nums",
                                  lowAttendance
                                    ? "text-amber-600 dark:text-amber-400"
                                    : "text-emerald-600 dark:text-emerald-400",
                                )}
                              >
                                {formatIndonesianPercent(student.attendanceRate)}
                              </span>
                              <span className="text-[11px] text-gray-400 tabular-nums">
                                Alpa: {student.tidakHadirCount}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                              <div
                                className={cn(
                                  "h-full rounded-full",
                                  lowAttendance
                                    ? "bg-amber-500"
                                    : "bg-royal-500",
                                )}
                                style={{
                                  width: `${Math.min(100, student.attendanceRate)}%`,
                                }}
                              />
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-xs text-gray-600 dark:text-gray-300">
                          {student.lastCheckInLabel}
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-end">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => setDetailStudent(student)}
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
                {Math.min((safePage + 1) * PAGE_SIZE, filteredStudents.length)}{" "}
                dari {filteredStudents.length} siswa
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

      {/* Dialog Detail Siswa */}
      <Dialog
        open={Boolean(detailStudent)}
        onOpenChange={(open) => {
          if (!open) setDetailStudent(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {detailStudent && (
            <>
              <DialogHeader>
                <DialogTitle>{detailStudent.name}</DialogTitle>
                <DialogDescription>
                  {detailStudent.className} · NIS {detailStudent.nis} · NISN{" "}
                  {detailStudent.nisn}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-5 gap-2 text-center">
                  <div className="rounded-xl bg-emerald-50 p-2.5 dark:bg-emerald-500/10">
                    <p className="text-base font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {detailStudent.hadirCount}
                    </p>
                    <p className="text-[11px] text-gray-600 dark:text-gray-400">
                      Hadir
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-2.5 dark:bg-amber-500/10">
                    <p className="text-base font-bold text-amber-700 tabular-nums dark:text-amber-400">
                      {detailStudent.terlambatCount}
                    </p>
                    <p className="text-[11px] text-gray-600 dark:text-gray-400">
                      Telat
                    </p>
                  </div>
                  <div className="rounded-xl bg-sky-50 p-2.5 dark:bg-sky-500/10">
                    <p className="text-base font-bold text-sky-700 tabular-nums dark:text-sky-400">
                      {detailStudent.izinCount}
                    </p>
                    <p className="text-[11px] text-gray-600 dark:text-gray-400">
                      Izin
                    </p>
                  </div>
                  <div className="rounded-xl bg-blue-50 p-2.5 dark:bg-blue-500/10">
                    <p className="text-base font-bold text-blue-700 tabular-nums dark:text-blue-400">
                      {detailStudent.sakitCount}
                    </p>
                    <p className="text-[11px] text-gray-600 dark:text-gray-400">
                      Sakit
                    </p>
                  </div>
                  <div className="rounded-xl bg-red-50 p-2.5 dark:bg-red-500/10">
                    <p className="text-base font-bold text-red-700 tabular-nums dark:text-red-400">
                      {detailStudent.tidakHadirCount}
                    </p>
                    <p className="text-[11px] text-gray-600 dark:text-gray-400">
                      Alpa
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Email Siswa</span>
                    <p className="mt-0.5 truncate font-medium text-navy-900 dark:text-white">
                      {detailStudent.email}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Telepon Siswa</span>
                    <p className="mt-0.5 font-medium text-navy-900 dark:text-white">
                      {detailStudent.phone}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Orang Tua / Wali</span>
                    <p className="mt-0.5 font-medium text-navy-900 dark:text-white">
                      {detailStudent.parentName}
                    </p>
                  </div>
                  <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                    <span className="text-xs text-gray-500">Kontak Orang Tua</span>
                    <p className="mt-0.5 font-medium text-navy-900 dark:text-white">
                      {detailStudent.parentPhone}
                    </p>
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setDetailStudent(null)}
                >
                  Tutup
                </Button>
                <Button
                  nativeButton={false}
                  render={
                    <Link
                      to={`/rekap-absensi?kelas=${encodeURIComponent(detailStudent.classId)}&q=${encodeURIComponent(detailStudent.nis)}`}
                    />
                  }
                  className="bg-royal-600 text-white hover:bg-royal-700"
                >
                  Lihat Riwayat Presensi
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
