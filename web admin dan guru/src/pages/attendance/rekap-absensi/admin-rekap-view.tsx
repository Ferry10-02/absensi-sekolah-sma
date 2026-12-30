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
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  DownloadIcon,
  InfoCircleIcon,
  OctagonAlertIcon,
  RegenerateIcon,
  SearchIcon,
} from "@/icons";
import {
  fetchAdminAttendanceRecap,
  type AdminAttendanceRecord,
} from "@/services/admin-attendance-api";
import {
  addLocalDays,
  downloadCsvFile,
  formatIndonesianDate,
  formatIndonesianNumber,
  getLocalIsoDate,
} from "@/utils";
import { useCallback, useEffect, useMemo, useState } from "react";
import { WhatsAppConnectionCard } from "@/pages/settings/whatsapp-connection-card";
import { LeaveRequestsPanel } from "./leave-requests-panel";
import { ParentNotificationsPanel } from "./parent-notifications-panel";
import { AnnouncementsPanel } from "./announcements-panel";

const PAGE_SIZE = 12;

const STATUS_BADGE_MAP: Record<
  AdminAttendanceRecord["status"],
  { label: string; color: "success" | "warning" | "info" | "error" }
> = {
  hadir: { label: "Hadir", color: "success" },
  terlambat: { label: "Terlambat", color: "warning" },
  izin: { label: "Izin", color: "info" },
  sakit: { label: "Sakit", color: "info" },
  tidak_hadir: { label: "Alpa", color: "error" },
};

const METHOD_LABEL: Record<AdminAttendanceRecord["verificationMethod"], string> =
  {
    gps_wajah: "GPS + Wajah",
    manual_guru: "Manual Guru",
    belum_absen: "Belum Absen",
  };

export function AdminRekapView() {
  const { toast } = useToast();
  const [startDate, setStartDate] = useState(() =>
    addLocalDays(getLocalIsoDate(), -29),
  );
  const [endDate, setEndDate] = useState(() => getLocalIsoDate());
  const [classFilter, setClassFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(0);

  const [items, setItems] = useState<AdminAttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRecap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminAttendanceRecap({
        startDate,
        endDate,
        limit: 100,
      });
      setItems(data);
      setPage(0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat rekap absensi seluruh kelas.",
      );
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    void loadRecap();
  }, [loadRecap]);

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of items) map.set(r.classId, r.className);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [items]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((r) => {
      if (classFilter !== "ALL" && r.classId !== classFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.studentName} ${r.nis} ${r.className} ${r.subjectName} ${r.teacherName} ${r.notes}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, classFilter, statusFilter, searchQuery]);

  const totals = useMemo(() => {
    let hadir = 0;
    let terlambat = 0;
    let izinSakit = 0;
    let alpa = 0;
    for (const r of filtered) {
      if (r.status === "hadir") hadir += 1;
      else if (r.status === "terlambat") terlambat += 1;
      else if (r.status === "izin" || r.status === "sakit") izinSakit += 1;
      else alpa += 1;
    }
    return { hadir, terlambat, izinSakit, alpa };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filtered.slice(
    safePage * PAGE_SIZE,
    safePage * PAGE_SIZE + PAGE_SIZE,
  );

  function handleExportCsv() {
    if (filtered.length === 0) {
      toast({
        variant: "info",
        title: "Tidak ada data",
        description: "Tidak ada catatan kehadiran untuk diekspor.",
      });
      return;
    }
    const headers = [
      "Tanggal",
      "Jam Sesi",
      "Kelas",
      "Mata Pelajaran",
      "Guru",
      "NIS",
      "Nama Siswa",
      "Status",
      "Check-In",
      "Metode",
      "Catatan",
    ];
    const rows = filtered.map((r) => [
      r.date,
      r.sessionTime,
      r.className,
      r.subjectName,
      r.teacherName,
      r.nis,
      r.studentName,
      STATUS_BADGE_MAP[r.status].label,
      r.checkInTime ?? "-",
      METHOD_LABEL[r.verificationMethod],
      r.notes || "-",
    ]);
    downloadCsvFile(
      `rekap-absensi-sekolah-${startDate}-sd-${endDate}.csv`,
      headers,
      rows,
    );
    toast({
      variant: "success",
      title: "CSV Rekap Diunduh",
      description: `${filtered.length} baris rekap kehadiran berhasil diekspor.`,
    });
  }

  return (
    <div className="space-y-6">
      <PageMeta
        title="Rekap Absensi Sekolah | SIPSI Absensi"
        description="Penelusuran menyeluruh riwayat kehadiran siswa lintas kelas dan guru."
      />
      <PageBreadcrumb pageTitle="Rekap Absensi" />

      {/* Ringkasan */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold text-gray-500">Hadir</p>
              <p className="mt-1 text-2xl font-bold text-success-600">
                {formatIndonesianNumber(totals.hadir)}
              </p>
            </div>
            <CheckCircleIcon className="h-6 w-6 text-success-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold text-gray-500">Terlambat</p>
              <p className="mt-1 text-2xl font-bold text-warning-600">
                {formatIndonesianNumber(totals.terlambat)}
              </p>
            </div>
            <ClockIcon className="h-6 w-6 text-warning-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold text-gray-500">Izin / Sakit</p>
              <p className="mt-1 text-2xl font-bold text-blue-600">
                {formatIndonesianNumber(totals.izinSakit)}
              </p>
            </div>
            <InfoCircleIcon className="h-6 w-6 text-blue-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold text-gray-500">Alpa</p>
              <p className="mt-1 text-2xl font-bold text-error-600">
                {formatIndonesianNumber(totals.alpa)}
              </p>
            </div>
            <OctagonAlertIcon className="h-6 w-6 text-error-500" />
          </CardContent>
        </Card>
      </div>

      {/* Monitoring Pengajuan Izin / Sakit Siswa */}
      <LeaveRequestsPanel mode="admin" />

      {/* Koneksi WhatsApp Sekolah Otomatis (Scan QR 1x) */}
      <WhatsAppConnectionCard />

      {/* Notifikasi Orang Tua Saat Absensi (Bisa isi & kirim langsung oleh Admin) */}
      <ParentNotificationsPanel mode="admin" />

      {/* Pengumuman Sekolah & Broadcast WA Orang Tua */}
      <AnnouncementsPanel mode="admin" />

      {/* Filter Bar */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Cari siswa, NIS, guru, mapel..."
              className="pl-9"
            />
          </div>
          <div className="md:col-span-2">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(0);
              }}
              className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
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
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
            >
              <option value="ALL">Semua Status</option>
              <option value="hadir">Hadir</option>
              <option value="terlambat">Terlambat</option>
              <option value="izin">Izin</option>
              <option value="sakit">Sakit</option>
              <option value="tidak_hadir">Alpa</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-12">
            <p className="text-xs text-gray-500">
              Menampilkan <strong>{filtered.length}</strong> catatan presensi
            </p>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void loadRecap()}
                disabled={loading}
              >
                <RegenerateIcon className="mr-1.5 h-4 w-4" />
                Segarkan
              </Button>
              <Button size="sm" variant="default" onClick={handleExportCsv}>
                <DownloadIcon className="mr-1.5 h-4 w-4" />
                Ekspor CSV
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabel Rekap */}
      {loading ? (
        <TableSkeleton rows={6} />
      ) : error ? (
        <ErrorStateCard
          title="Gagal memuat rekap absensi"
          description={error}
          onRetry={() => void loadRecap()}
        />
      ) : filtered.length === 0 ? (
        <EmptyStateCard
          title="Belum ada data rekap pada rentang ini"
          description="Perluas rentang tanggal atau ubah filter untuk melihat catatan kehadiran siswa."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-gray-50 dark:bg-gray-900/60">
                <TableRow>
                  <TableCell isHeader>Tanggal</TableCell>
                  <TableCell isHeader>Siswa</TableCell>
                  <TableCell isHeader>Kelas &amp; Mapel</TableCell>
                  <TableCell isHeader>Guru</TableCell>
                  <TableCell isHeader>Status</TableCell>
                  <TableCell isHeader>Check-In &amp; Metode</TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageItems.map((r) => {
                  const st = STATUS_BADGE_MAP[r.status];
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {formatIndonesianDate(r.date)}
                        </p>
                        <p className="text-xs text-gray-500">{r.sessionTime}</p>
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {r.studentName}
                        </p>
                        <p className="text-xs text-gray-500">NIS {r.nis}</p>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-gray-900 dark:text-white">
                          {r.className}
                        </p>
                        <p className="text-xs text-gray-500">{r.subjectName}</p>
                      </TableCell>
                      <TableCell className="text-xs text-gray-600 dark:text-gray-300">
                        {r.teacherName}
                      </TableCell>
                      <TableCell>
                        <Badge color={st.color} size="sm">
                          {st.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-gray-600 dark:text-gray-300">
                        <div>{r.checkInTime ? `${r.checkInTime} WIB` : "-"}</div>
                        <div className="text-[11px] text-gray-400">
                          {METHOD_LABEL[r.verificationMethod]}
                          {r.gpsDistanceMeters !== null
                            ? ` · ${Math.round(r.gpsDistanceMeters)} m`
                            : ""}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-xs text-gray-500 dark:border-gray-800">
              <span>
                Halaman {safePage + 1} dari {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                >
                  <ChevronLeftIcon className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                >
                  <ChevronRightIcon className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
