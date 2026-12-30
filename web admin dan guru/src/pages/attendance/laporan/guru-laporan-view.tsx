import { DevDataNotice } from "@/components/shared/dev-data-notice";
import {
  EmptyStateCard,
  ErrorStateCard,
  InlineLoadingBar,
  TableSkeleton,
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
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth, useToast } from "@/contexts";
import {
  CalendarIcon,
  CheckCircleIcon,
  DownloadIcon,
  FilePdfIcon,
  OctagonAlertIcon,
  TableIcon,
} from "@/icons";
import {
  fetchGuruClasses,
  fetchGuruReport,
  fetchGuruSubjects,
} from "@/services/guru-api";
import { fetchSchoolSettings } from "@/services/admin-attendance-api";
import { printOfficialSchoolReport } from "@/utils/print-school-report";
import type {
  DataSourceMode,
  GuruClassItem,
  GuruReportPayload,
  GuruSubjectItem,
  ReportPeriodPreset,
} from "@/types/guru";
import {
  addLocalDays,
  cn,
  downloadCsvFile,
  formatIndonesianDate,
  formatIndonesianNumber,
  formatIndonesianPercent,
  getLocalIsoDate,
} from "@/utils";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";

const PERIOD_OPTIONS: { value: ReportPeriodPreset; label: string }[] = [
  { value: "harian", label: "Harian" },
  { value: "mingguan", label: "Mingguan" },
  { value: "bulanan", label: "Bulanan" },
  { value: "semester", label: "Semester" },
  { value: "kustom", label: "Rentang Kustom" },
];

function computeDatesForPeriod(period: ReportPeriodPreset): {
  start: string;
  end: string;
} {
  const todayIso = getLocalIsoDate();
  if (period === "harian") return { start: todayIso, end: todayIso };
  if (period === "mingguan")
    return { start: addLocalDays(todayIso, -6), end: todayIso };
  if (period === "bulanan")
    return { start: addLocalDays(todayIso, -29), end: todayIso };
  if (period === "semester")
    return { start: addLocalDays(todayIso, -120), end: todayIso };
  return { start: addLocalDays(todayIso, -13), end: todayIso };
}

interface ReportState {
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  report: GuruReportPayload | null;
  source: DataSourceMode;
}

export function GuruLaporanView() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();

  const [period, setPeriod] = useState<ReportPeriodPreset>("bulanan");
  const [initialDates] = useState(() => computeDatesForPeriod("bulanan"));
  const [startDate, setStartDate] = useState(initialDates.start);
  const [endDate, setEndDate] = useState(initialDates.end);
  const [selectedClass, setSelectedClass] = useState("ALL");
  const [selectedSubject, setSelectedSubject] = useState(
    searchParams.get("mapel") ?? "ALL",
  );
  const [exportingCsv, setExportingCsv] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [classOptions, setClassOptions] = useState<GuruClassItem[]>([]);
  const [subjectOptions, setSubjectOptions] = useState<GuruSubjectItem[]>([]);

  const [state, setState] = useState<ReportState>({
    loading: true,
    refreshing: false,
    error: null,
    report: null,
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
        // Dropdown akan fallback jika gagal
      });
    return () => {
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchGuruReport(
      {
        period,
        startDate,
        endDate,
        classId: selectedClass,
        subjectId: selectedSubject,
      },
      controller.signal,
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          refreshing: false,
          error: null,
          report: res.data,
          source: res.source,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          refreshing: false,
          error:
            err instanceof Error
              ? err.message
              : "Gagal menyusun laporan absensi.",
        }));
      });

    return () => {
      controller.abort();
    };
  }, [period, startDate, endDate, selectedClass, selectedSubject, reloadNonce]);

  const handlePeriodChange = (nextPeriod: ReportPeriodPreset) => {
    if (nextPeriod === period) return;
    setState((prev) => ({ ...prev, refreshing: true }));
    setPeriod(nextPeriod);
    if (nextPeriod !== "kustom") {
      const nextDates = computeDatesForPeriod(nextPeriod);
      setStartDate(nextDates.start);
      setEndDate(nextDates.end);
    }
  };

  const handleExportCsv = () => {
    const report = state.report;
    if (!report || report.byClass.length === 0) {
      toast({
        title: "Tidak ada data laporan untuk diunduh",
        variant: "warning",
      });
      return;
    }

    setExportingCsv(true);
    window.setTimeout(() => {
      downloadCsvFile(
        `laporan-absensi-guru-${period}-${getLocalIsoDate()}.csv`,
        [
          "Kelas",
          "Mata Pelajaran",
          "Total Pertemuan",
          "Jumlah Siswa",
          "Hadir",
          "Terlambat",
          "Izin",
          "Sakit",
          "Tidak Hadir (Alpa)",
          "Persentase Kehadiran (%)",
        ],
        [
          ...report.byClass.map((row) => [
            row.className,
            row.subjectName,
            row.totalSessions,
            row.studentCount,
            row.hadir,
            row.terlambat,
            row.izin,
            row.sakit,
            row.tidakHadir,
            row.attendanceRate,
          ]),
          [
            "TOTAL KESELURUHAN",
            "-",
            report.totalSessions,
            report.byClass.reduce((s, r) => s + r.studentCount, 0),
            report.totals.hadir,
            report.totals.terlambat,
            report.totals.izin,
            report.totals.sakit,
            report.totals.tidakHadir,
            report.averageAttendanceRate,
          ],
        ],
      );

      setExportingCsv(false);
      toast({
        title: "Laporan CSV berhasil diunduh",
        description: `${report.periodLabel} telah diekspor.`,
        variant: "success",
      });
    }, 220);
  };

  const handlePrintPdf = () => {
    if (!state.report || state.report.byClass.length === 0) {
      toast({
        title: "Tidak ada data laporan untuk dicetak",
        variant: "warning",
      });
      return;
    }
    const currentReport = state.report;
    if (!currentReport) {
      window.print();
      return;
    }
    fetchSchoolSettings("guru")
      .catch(() => null)
      .then((settings) => {
        const opened = printOfficialSchoolReport({
          reportTitle: "Laporan Kehadiran Kelas (Guru Mata Pelajaran)",
          periodLabel: currentReport.periodLabel,
          startDate: currentReport.startDate,
          endDate: currentReport.endDate,
          printedByName: user?.name ?? "Guru Mata Pelajaran",
          printedByRole: "Guru Mata Pelajaran",
          totalSessions: currentReport.totalSessions,
          totalRecords: currentReport.totalRecords,
          averageAttendanceRate: currentReport.averageAttendanceRate,
          totals: currentReport.totals,
          rows: currentReport.byClass,
          settings,
        });
        if (!opened) {
          toast({
            title: "Membuka pratinjau cetak browser",
            description:
              "Pilih 'Save as PDF' pada dialog cetak browser untuk menyimpan dokumen.",
            variant: "info",
            durationMs: 3000,
          });
          window.print();
        }
      });
  };

  const report = state.report;

  return (
    <>
      <PageMeta
        title="Laporan Absensi | SIPSI Absensi"
        description="Penyusunan dan ekspor laporan kehadiran resmi per kelas, mata pelajaran, dan periode mengajar guru."
      />
      <PageBreadcrumb pageTitle="Laporan Absensi" />

      <div className="space-y-6">
        {/* Header khusus Cetak / PDF */}
        <div className="hidden border-b border-gray-300 pb-4 print:block">
          <h1 className="text-xl font-bold text-gray-900">
            LAPORAN KEHADIRAN SISWA — SIPSI ABSENSI
          </h1>
          <p className="mt-1 text-sm text-gray-700">
            Pengajar: {user?.name ?? "-"} {user?.nip ? `(NIP ${user.nip})` : ""}
          </p>
          <p className="text-xs text-gray-600">
            {report?.periodLabel} · Dicetak pada{" "}
            {formatIndonesianDate(getLocalIsoDate())}
          </p>
        </div>

        {/* Header Layar */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3 print:hidden">
          <div>
            <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
              Laporan Kehadiran Guru
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Rekapitulasi resmi kehadiran kelas yang Anda ampu, siap unduh CSV dan cetak PDF.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exportingCsv || state.loading}
              onClick={handleExportCsv}
              className="gap-2"
            >
              {exportingCsv ? (
                <Spinner className="size-4" />
              ) : (
                <DownloadIcon className="size-4" />
              )}
              <span>{exportingCsv ? "Menyiapkan CSV..." : "Unduh CSV"}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={state.loading}
              onClick={handlePrintPdf}
              className="gap-2 bg-royal-600 text-white hover:bg-royal-700"
            >
              <FilePdfIcon className="size-4" />
              <span>Cetak / Simpan PDF</span>
            </Button>
          </div>
        </div>

        <InlineLoadingBar active={state.refreshing} />

        <DevDataNotice source={state.source} moduleName="Laporan Absensi" />

        {/* Filter Periode & Kelas */}
        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800 print:hidden">
          <CardContent className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Pilih periode laporan"
                className="flex flex-wrap items-center gap-1.5"
              >
                {PERIOD_OPTIONS.map((opt) => {
                  const active = period === opt.value;
                  return (
                    <Button
                      key={opt.value}
                      type="button"
                      size="xs"
                      variant={active ? "default" : "outline"}
                      onClick={() => handlePeriodChange(opt.value)}
                      className={cn(
                        active && "bg-royal-600 text-white hover:bg-royal-700",
                      )}
                    >
                      {opt.label}
                    </Button>
                  );
                })}
              </div>

              {report && (
                <Badge variant="light" color="primary" size="sm">
                  {report.periodLabel}
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              {period === "kustom" && (
                <>
                  <div className="md:col-span-3">
                    <label
                      htmlFor="report-start"
                      className="mb-1 block text-xs font-medium text-gray-500"
                    >
                      Tanggal Mulai
                    </label>
                    <Input
                      id="report-start"
                      type="date"
                      value={startDate}
                      max={endDate || undefined}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="h-10 text-xs"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label
                      htmlFor="report-end"
                      className="mb-1 block text-xs font-medium text-gray-500"
                    >
                      Tanggal Akhir
                    </label>
                    <Input
                      id="report-end"
                      type="date"
                      value={endDate}
                      min={startDate || undefined}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="h-10 text-xs"
                    />
                  </div>
                </>
              )}

              <div
                className={
                  period === "kustom" ? "md:col-span-3" : "md:col-span-6"
                }
              >
                <label
                  htmlFor="report-class"
                  className="mb-1 block text-xs font-medium text-gray-500"
                >
                  Filter Kelas
                </label>
                <select
                  id="report-class"
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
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

              <div
                className={
                  period === "kustom" ? "md:col-span-3" : "md:col-span-6"
                }
              >
                <label
                  htmlFor="report-subject"
                  className="mb-1 block text-xs font-medium text-gray-500"
                >
                  Filter Mata Pelajaran
                </label>
                <select
                  id="report-subject"
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="ALL">Semua Mata Pelajaran</option>
                  {subjectOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} – {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Konten Laporan */}
        {state.loading ? (
          <TableSkeleton rows={6} columns={7} />
        ) : state.error || !report ? (
          <ErrorStateCard
            title="Gagal menyusun laporan"
            description={state.error ?? "Data laporan tidak tersedia."}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : report.byClass.length === 0 ? (
          <EmptyStateCard
            title="Belum ada data pada kombinasi filter ini"
            description="Pastikan kelas yang dipilih memiliki mata pelajaran yang Anda ampu."
            action={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectedClass("ALL");
                  setSelectedSubject("ALL");
                }}
              >
                Tampilkan Semua Kelas &amp; Mapel
              </Button>
            }
          />
        ) : (
          <>
            {/* 4 Ringkasan Eksekutif */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                    Total Pertemuan
                  </span>
                  <CalendarIcon className="size-5 text-royal-600 dark:text-brand-400" />
                </div>
                <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                  {formatIndonesianNumber(report.totalSessions)} Sesi
                </p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  {formatIndonesianNumber(report.totalRecords)} entri kehadiran
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                    Rata-rata Kehadiran
                  </span>
                  <CheckCircleIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <p className="mt-2 text-2xl font-bold text-royal-600 tabular-nums dark:text-brand-400">
                  {formatIndonesianPercent(report.averageAttendanceRate)}
                </p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Gabungan Hadir &amp; Terlambat
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                    Hadir / Terlambat
                  </span>
                  <TableIcon className="size-5 text-sky-600 dark:text-sky-400" />
                </div>
                <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                  {formatIndonesianNumber(report.totals.hadir)}
                </p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Terlambat: {formatIndonesianNumber(report.totals.terlambat)} entri
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                    Izin, Sakit &amp; Alpa
                  </span>
                  <OctagonAlertIcon className="size-5 text-red-600 dark:text-red-400" />
                </div>
                <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                  {formatIndonesianNumber(
                    report.totals.izin +
                      report.totals.sakit +
                      report.totals.tidakHadir,
                  )}
                </p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Izin: {report.totals.izin} · Sakit: {report.totals.sakit} · Alpa:{" "}
                  {report.totals.tidakHadir}
                </p>
              </div>
            </div>

            {/* Tabel Rekap Resmi per Kelas */}
            <Card className="overflow-hidden rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold text-navy-900 dark:text-white/95">
                  Rekapitulasi Kehadiran per Kelas
                </CardTitle>
                <CardDescription>
                  {report.periodLabel} · Sumber data:{" "}
                  {state.source === "api" ? "Live Server" : "Sampel DEV"}
                </CardDescription>
              </CardHeader>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="border-y border-gray-100 bg-gray-50/80 dark:border-gray-800 dark:bg-white/3">
                    <TableRow>
                      <TableCell
                        isHeader
                        className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                      >
                        Kelas &amp; Mapel
                      </TableCell>
                      <TableCell
                        isHeader
                        className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase"
                      >
                        Sesi
                      </TableCell>
                      <TableCell
                        isHeader
                        className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase"
                      >
                        Hadir
                      </TableCell>
                      <TableCell
                        isHeader
                        className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase"
                      >
                        Telat
                      </TableCell>
                      <TableCell
                        isHeader
                        className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase"
                      >
                        Izin
                      </TableCell>
                      <TableCell
                        isHeader
                        className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase"
                      >
                        Sakit
                      </TableCell>
                      <TableCell
                        isHeader
                        className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase"
                      >
                        Alpa
                      </TableCell>
                      <TableCell
                        isHeader
                        className="px-4 py-3 text-end text-xs font-semibold text-gray-500 uppercase"
                      >
                        Persentase
                      </TableCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {report.byClass.map((row) => (
                      <TableRow
                        key={row.classId}
                        className="transition-colors hover:bg-gray-50/70 dark:hover:bg-white/2"
                      >
                        <TableCell className="px-4 py-3.5 text-sm">
                          <span className="font-semibold text-navy-900 dark:text-white">
                            {row.className}
                          </span>
                          <span className="block text-xs text-gray-500 dark:text-gray-400">
                            {row.subjectName} · {row.studentCount} siswa
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-center text-sm tabular-nums">
                          {formatIndonesianNumber(row.totalSessions)}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-center text-sm font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                          {formatIndonesianNumber(row.hadir)}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-center text-sm font-medium text-amber-600 tabular-nums dark:text-amber-400">
                          {formatIndonesianNumber(row.terlambat)}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-center text-sm text-sky-600 tabular-nums dark:text-sky-400">
                          {formatIndonesianNumber(row.izin)}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-center text-sm text-blue-600 tabular-nums dark:text-blue-400">
                          {formatIndonesianNumber(row.sakit)}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-center text-sm font-medium text-red-600 tabular-nums dark:text-red-400">
                          {formatIndonesianNumber(row.tidakHadir)}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-end">
                          <Badge
                            variant="light"
                            color={
                              row.attendanceRate >= 93 ? "success" : "warning"
                            }
                            size="sm"
                          >
                            {formatIndonesianPercent(row.attendanceRate)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-royal-50/50 font-semibold dark:bg-brand-500/10">
                      <TableCell className="px-4 py-3.5 text-sm text-navy-900 dark:text-white">
                        TOTAL KESELURUHAN
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-center text-sm tabular-nums">
                        {formatIndonesianNumber(report.totalSessions)}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-center text-sm tabular-nums">
                        {formatIndonesianNumber(report.totals.hadir)}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-center text-sm tabular-nums">
                        {formatIndonesianNumber(report.totals.terlambat)}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-center text-sm tabular-nums">
                        {formatIndonesianNumber(report.totals.izin)}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-center text-sm tabular-nums">
                        {formatIndonesianNumber(report.totals.sakit)}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-center text-sm tabular-nums">
                        {formatIndonesianNumber(report.totals.tidakHadir)}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-end text-sm text-royal-600 tabular-nums dark:text-brand-400">
                        {formatIndonesianPercent(report.averageAttendanceRate)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </Card>

            {/* Daftar Siswa Perlu Perhatian */}
            <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base font-semibold text-navy-900 dark:text-white/95">
                    Siswa Perlu Perhatian Khusus (&lt; 90% Kehadiran)
                  </CardTitle>
                  <CardDescription>
                    Rekomendasi tindak lanjut komunikasi bersama wali kelas dan orang tua.
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="xs"
                  nativeButton={false}
                  render={<Link to="/data-siswa" />}
                  className="self-start sm:self-auto print:hidden"
                >
                  Lihat Semua Siswa
                </Button>
              </CardHeader>

              <CardContent>
                {report.attentionStudents.length === 0 ? (
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                    Seluruh siswa pada filter laporan ini memiliki tingkat kehadiran di atas 90%.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {report.attentionStudents.map((student) => (
                      <div
                        key={student.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/45 p-3.5 dark:border-amber-500/25 dark:bg-amber-500/8"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-navy-900 dark:text-white">
                            {student.name}
                          </p>
                          <p className="text-xs text-gray-600 dark:text-gray-300">
                            {student.className} · NIS {student.nis} · Alpa{" "}
                            {student.tidakHadirCount}, Telat{" "}
                            {student.terlambatCount}
                          </p>
                        </div>
                        <div className="text-end">
                          <Badge variant="light" color="warning" size="sm">
                            {formatIndonesianPercent(student.attendanceRate)}
                          </Badge>
                          <Link
                            to={`/rekap-absensi?kelas=${encodeURIComponent(student.classId)}&q=${encodeURIComponent(student.nis)}`}
                            className="mt-1 block text-[11px] font-medium text-royal-600 hover:underline dark:text-brand-400 print:hidden"
                          >
                            Cek Rekap
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
