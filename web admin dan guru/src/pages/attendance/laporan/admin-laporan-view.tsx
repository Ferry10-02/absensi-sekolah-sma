import {
  EmptyStateCard,
  ErrorStateCard,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth, useToast } from "@/contexts";
import {
  CheckCircleIcon,
  DownloadIcon,
  FilePdfIcon,
  OctagonAlertIcon,
  TableIcon,
} from "@/icons";
import {
  fetchAdminReport,
  fetchSchoolSettings,
  type AdminReportPayload,
  type SchoolSettingsItem,
} from "@/services/admin-attendance-api";
import {
  addLocalDays,
  downloadCsvFile,
  formatIndonesianDate,
  formatIndonesianNumber,
  formatIndonesianPercent,
  getLocalIsoDate,
} from "@/utils";
import { printOfficialSchoolReport } from "@/utils/print-school-report";
import { useCallback, useEffect, useState } from "react";

type PeriodPreset = "harian" | "mingguan" | "bulanan" | "semester" | "kustom";

const PERIOD_OPTIONS: { value: PeriodPreset; label: string }[] = [
  { value: "harian", label: "Harian" },
  { value: "mingguan", label: "Mingguan" },
  { value: "bulanan", label: "Bulanan" },
  { value: "semester", label: "Semester" },
  { value: "kustom", label: "Rentang Kustom" },
];

function computeDates(period: PeriodPreset) {
  const today = getLocalIsoDate();
  if (period === "harian") return { start: today, end: today };
  if (period === "mingguan") return { start: addLocalDays(today, -6), end: today };
  if (period === "semester") return { start: addLocalDays(today, -120), end: today };
  return { start: addLocalDays(today, -29), end: today };
}

export function AdminLaporanView() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [period, setPeriod] = useState<PeriodPreset>("bulanan");
  const [startDate, setStartDate] = useState(() => computeDates("bulanan").start);
  const [endDate, setEndDate] = useState(() => computeDates("bulanan").end);
  const [report, setReport] = useState<AdminReportPayload | null>(null);
  const [settings, setSettings] = useState<SchoolSettingsItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchSchoolSettings("admin")
      .then(setSettings)
      .catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminReport({
        period,
        startDate,
        endDate,
      });
      setReport(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat laporan kehadiran sekolah.",
      );
    } finally {
      setLoading(false);
    }
  }, [period, startDate, endDate]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  function handlePeriodChange(next: PeriodPreset) {
    setPeriod(next);
    if (next !== "kustom") {
      const range = computeDates(next);
      setStartDate(range.start);
      setEndDate(range.end);
    }
  }

  function handleExportCsv() {
    if (!report || report.byClass.length === 0) {
      toast({
        variant: "info",
        title: "Tidak ada data",
        description: "Belum ada catatan kehadiran pada periode ini.",
      });
      return;
    }
    const headers = [
      "Kelas",
      "Tingkat",
      "Mata Pelajaran",
      "Guru Pengampu",
      "Jumlah Sesi",
      "Hadir",
      "Terlambat",
      "Izin",
      "Sakit",
      "Alpa",
      "Persentase (%)",
    ];
    const rows = report.byClass.map((c) => [
      c.className,
      c.grade,
      c.subjectName,
      c.teacherNames,
      String(c.totalSessions),
      String(c.hadir),
      String(c.terlambat),
      String(c.izin),
      String(c.sakit),
      String(c.tidakHadir),
      c.attendanceRate.toFixed(1),
    ]);
    downloadCsvFile(
      `laporan-resmi-sekolah-${report.startDate}-sd-${report.endDate}.csv`,
      headers,
      rows,
    );
    toast({
      variant: "success",
      title: "Laporan CSV Diunduh",
      description: `Rekap ${report.byClass.length} kelas berhasil diekspor.`,
    });
  }

  function handlePrintPdf() {
    if (!report) return;
    const opened = printOfficialSchoolReport({
      reportTitle: "Laporan Resmi Kehadiran Siswa",
      periodLabel: report.periodLabel,
      startDate: report.startDate,
      endDate: report.endDate,
      printedByName: user?.name || "Admin Tata Usaha",
      printedByRole: "Admin Tata Usaha",
      totalSessions: report.totalSessions,
      totalRecords: report.totalRecords,
      averageAttendanceRate: report.averageAttendanceRate,
      totals: report.totals,
      rows: report.byClass,
      settings,
    });
    if (!opened) {
      toast({
        variant: "error",
        title: "Pop-up Diblokir Browser",
        description:
          "Izinkan pop-up pada browser Anda untuk membuka pratinjau cetak PDF Kop Surat.",
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageMeta
        title="Laporan Kehadiran Sekolah | SIPSI Absensi"
        description="Laporan resmi kehadiran siswa per kelas dan periode dilengkapi ekspor CSV & Cetak PDF Kop Surat SMAN 1 Bojonegara."
      />
      <PageBreadcrumb pageTitle="Laporan" />

      {/* Filter Periode & Aksi Ekspor */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg font-bold">
              Laporan Resmi Kehadiran {settings?.schoolName || "SMAN 1 Bojonegara"}
            </CardTitle>
            <CardDescription>
              Pilih periode rekap kehadiran lintas kelas lalu unduh CSV atau cetak PDF ber-Kop Surat resmi sekolah.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleExportCsv}
              disabled={!report || loading}
            >
              <DownloadIcon className="mr-1.5 h-4 w-4" />
              Unduh CSV
            </Button>
            <Button
              size="sm"
              variant="default"
              onClick={handlePrintPdf}
              disabled={!report || loading}
            >
              <FilePdfIcon className="mr-1.5 h-4 w-4" />
              Cetak / PDF Kop Sekolah
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {PERIOD_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={period === opt.value ? "default" : "outline"}
                onClick={() => handlePeriodChange(opt.value)}
              >
                {opt.label}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-500">
                Dari Tanggal
              </label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setPeriod("kustom");
                  setStartDate(e.target.value);
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-500">
                Sampai Tanggal
              </label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setPeriod("kustom");
                  setEndDate(e.target.value);
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : error ? (
        <ErrorStateCard
          title="Gagal menyusun laporan"
          description={error}
          onRetry={() => void loadReport()}
        />
      ) : !report ? null : (
        <>
          {/* Ringkasan KPI Laporan */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase text-gray-500">
                  Rata-Rata Kehadiran
                </p>
                <p className="mt-1 text-2xl font-bold text-brand-600 dark:text-brand-400">
                  {formatIndonesianPercent(report.averageAttendanceRate)}
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {formatIndonesianDate(report.startDate)} –{" "}
                  {formatIndonesianDate(report.endDate)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-semibold uppercase text-gray-500">
                  Total Sesi Efektif
                </p>
                <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
                  {formatIndonesianNumber(report.totalSessions)} Sesi
                </p>
                <p className="mt-0.5 text-xs text-gray-500">
                  {formatIndonesianNumber(report.totalRecords)} catatan presensi
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-500">
                    Hadir + Terlambat
                  </p>
                  <p className="mt-1 text-2xl font-bold text-success-600">
                    {formatIndonesianNumber(
                      report.totals.hadir + report.totals.terlambat,
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    Hadir {report.totals.hadir} · Terlambat{" "}
                    {report.totals.terlambat}
                  </p>
                </div>
                <CheckCircleIcon className="h-6 w-6 text-success-500" />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-semibold uppercase text-gray-500">
                    Izin / Sakit / Alpa
                  </p>
                  <p className="mt-1 text-2xl font-bold text-error-600">
                    {report.totals.izin} / {report.totals.sakit} /{" "}
                    {report.totals.tidakHadir}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {report.attentionStudents.length} siswa perlu perhatian
                  </p>
                </div>
                <OctagonAlertIcon className="h-6 w-6 text-error-500" />
              </CardContent>
            </Card>
          </div>

          {/* Tabel Rekap per Kelas */}
          {report.byClass.length === 0 ? (
            <EmptyStateCard
              title="Belum ada data kehadiran pada periode ini"
              description="Ubah rentang tanggal untuk melihat ringkasan kehadiran tiap kelas."
            />
          ) : (
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <TableIcon className="h-4 w-4 text-brand-600" />
                  Rekapitulasi Kehadiran Per Kelas
                </CardTitle>
              </CardHeader>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-gray-50 dark:bg-gray-900/60">
                    <TableRow>
                      <TableCell isHeader>Kelas</TableCell>
                      <TableCell isHeader>Mata Pelajaran &amp; Guru</TableCell>
                      <TableCell isHeader>Sesi</TableCell>
                      <TableCell isHeader>Hadir</TableCell>
                      <TableCell isHeader>Terlambat</TableCell>
                      <TableCell isHeader>Izin / Sakit</TableCell>
                      <TableCell isHeader>Alpa</TableCell>
                      <TableCell isHeader>Persentase</TableCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.byClass.map((row) => (
                      <TableRow key={row.classId}>
                        <TableCell>
                          <p className="font-bold text-gray-900 dark:text-white">
                            {row.className}
                          </p>
                          <p className="text-xs text-gray-500">
                            Tingkat {row.grade}
                          </p>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                            {row.subjectName || "-"}
                          </p>
                          <p className="text-xs text-gray-500">
                            {row.teacherNames || "-"}
                          </p>
                        </TableCell>
                        <TableCell>{row.totalSessions}</TableCell>
                        <TableCell className="font-semibold text-success-600">
                          {row.hadir}
                        </TableCell>
                        <TableCell className="font-semibold text-warning-600">
                          {row.terlambat}
                        </TableCell>
                        <TableCell className="text-blue-600">
                          {row.izin} / {row.sakit}
                        </TableCell>
                        <TableCell className="font-semibold text-error-600">
                          {row.tidakHadir}
                        </TableCell>
                        <TableCell>
                          <Badge
                            color={
                              row.attendanceRate >= 90
                                ? "success"
                                : row.attendanceRate >= 75
                                  ? "warning"
                                  : "error"
                            }
                            size="sm"
                          >
                            {formatIndonesianPercent(row.attendanceRate)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}

          {/* Siswa Perlu Perhatian (< 90%) */}
          {report.attentionStudents.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base text-error-600 dark:text-error-400">
                  Daftar Siswa Perlu Perhatian (Kehadiran &lt; 90%)
                </CardTitle>
                <CardDescription>
                  Siswa dengan tingkat kehadiran di bawah ambang 90% pada periode laporan ini.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {report.attentionStudents.map((st) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between rounded-xl border border-error-200/70 bg-error-50/40 p-3.5 dark:border-error-500/20 dark:bg-error-500/5"
                    >
                      <div>
                        <p className="text-sm font-bold text-gray-900 dark:text-white">
                          {st.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {st.className} · NIS {st.nis}
                        </p>
                        <p className="mt-1 text-[11px] text-gray-600 dark:text-gray-400">
                          H:{st.hadirCount} · T:{st.terlambatCount} · I/S:
                          {st.izinCount + st.sakitCount} · A:{st.tidakHadirCount}
                        </p>
                      </div>
                      <Badge color="error" size="sm">
                        {formatIndonesianPercent(st.attendanceRate)}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
