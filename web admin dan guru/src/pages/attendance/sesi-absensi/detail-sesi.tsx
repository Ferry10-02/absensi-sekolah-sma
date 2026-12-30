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
import { Spinner } from "@/components/ui/spinner";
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
  DownloadIcon,
  ListIcon,
  PlayIcon,
  SearchIcon,
  UsersIcon,
} from "@/icons";
import {
  fetchGuruSessionDetail,
  finishGuruSession,
  startGuruSession,
} from "@/services/guru-session-api";
import type {
  AttendanceStatus,
  DataSourceMode,
  GuruAttendanceSession,
} from "@/types/guru";
import {
  cn,
  downloadCsvFile,
  formatIndonesianDateWithDay,
  formatIndonesianNumber,
  formatIndonesianPercent,
} from "@/utils";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  formatIsoTimeWib,
  SESSION_STATUS_META,
  STUDENT_STATUS_META,
  STUDENT_STATUS_ORDER,
} from "./session-ui-meta";

interface DetailState {
  loading: boolean;
  error: string | null;
  session: GuruAttendanceSession | null;
  source: DataSourceMode;
}

export default function DetailSesiPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [reloadNonce, setReloadNonce] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | AttendanceStatus>(
    "ALL",
  );
  const [confirmStartOpen, setConfirmStartOpen] = useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const [state, setState] = useState<DetailState>({
    loading: true,
    error: null,
    session: null,
    source: "dev-sample",
  });

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    fetchGuruSessionDetail(id, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          error: null,
          session: res.data,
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
              : "Gagal mengambil detail sesi absensi.",
        }));
      });
    return () => {
      controller.abort();
    };
  }, [id, reloadNonce]);

  const session = state.session;

  const filteredStudents = useMemo(() => {
    if (!session) return [];
    const q = searchQuery.trim().toLowerCase();
    return session.students.filter((st) => {
      if (statusFilter !== "ALL" && st.status !== statusFilter) return false;
      if (q) {
        const hay = `${st.studentName} ${st.nis} ${st.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [session, searchQuery, statusFilter]);

  const handleExportCsv = () => {
    if (!session) return;
    downloadCsvFile(
      `detail-sesi-${session.classId}-${session.date}.csv`,
      [
        "Tanggal",
        "Kelas",
        "Mata Pelajaran",
        "Guru",
        "NIS",
        "Nama Siswa",
        "Status",
        "Waktu Check-in",
        "Jarak GPS (m)",
        "Catatan",
      ],
      session.students.map((st) => [
        session.date,
        session.className,
        session.subjectName,
        session.teacherName,
        st.nis,
        st.studentName,
        STUDENT_STATUS_META[st.status].label,
        st.checkInTime ?? "-",
        st.gpsDistanceMeters !== null ? st.gpsDistanceMeters : "-",
        st.notes,
      ]),
    );
    toast({
      title: "Detail sesi berhasil diekspor",
      description: `${session.students.length} baris kehadiran disimpan ke CSV.`,
      variant: "success",
    });
  };

  const handleStartSession = async () => {
    if (!session || actionLoading) return;
    setActionLoading(true);
    try {
      const res = await startGuruSession(session.id);
      setConfirmStartOpen(false);
      toast({
        title: "Sesi absensi dimulai",
        description: `Membuka halaman Presensi Siswa untuk ${res.data.className}.`,
        variant: "success",
      });
      void navigate(`/sesi-absensi/${encodeURIComponent(res.data.id)}/presensi`);
    } catch (err) {
      toast({
        title: "Gagal memulai sesi",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleFinishSession = async () => {
    if (!session || actionLoading) return;
    setActionLoading(true);
    try {
      await finishGuruSession(session.id);
      setConfirmFinishOpen(false);
      setReloadNonce((n) => n + 1);
      toast({
        title: "Sesi telah diakhiri & dikunci",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Gagal mengakhiri sesi",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <>
      <PageMeta
        title={
          session
            ? `Detail Sesi ${session.className} | SIPSI Absensi`
            : "Detail Sesi Absensi | SIPSI Absensi"
        }
        description="Informasi lengkap sesi absensi guru beserta statistik kehadiran dan rincian siswa."
      />
      <PageBreadcrumb pageTitle="Detail Sesi Absensi" />

      <div className="space-y-6">
        {state.loading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : state.error || !session ? (
          <ErrorStateCard
            title="Detail sesi tidak ditemukan"
            description={state.error ?? "Data sesi tidak tersedia."}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : (
          <>
            {/* Header */}
            <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft lg:flex-row lg:items-center lg:justify-between dark:border-gray-800 dark:bg-white/3">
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
                    {session.className} · {session.subjectName}
                  </h1>
                  <Badge
                    variant={session.status === "berlangsung" ? "solid" : "light"}
                    color={SESSION_STATUS_META[session.status].color}
                    size="sm"
                  >
                    {SESSION_STATUS_META[session.status].label}
                  </Badge>
                </div>
                <p className="text-xs text-gray-500 sm:text-sm dark:text-gray-400">
                  {formatIndonesianDateWithDay(session.date)} ·{" "}
                  {session.startTime} – {session.endTime} WIB · {session.room}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={<Link to="/sesi-absensi/riwayat" />}
                  className="gap-1.5"
                >
                  <ListIcon className="size-4" />
                  <span>Riwayat Sesi</span>
                </Button>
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

                {session.status === "belum_dimulai" && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setConfirmStartOpen(true)}
                    className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
                  >
                    <PlayIcon className="size-4" />
                    <span>Mulai Sesi</span>
                  </Button>
                )}

                {session.status === "berlangsung" && (
                  <>
                    <Button
                      size="sm"
                      nativeButton={false}
                      render={
                        <Link
                          to={`/sesi-absensi/${encodeURIComponent(session.id)}/presensi`}
                        />
                      }
                      className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
                    >
                      <UsersIcon className="size-4" />
                      <span>Kelola Presensi</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => setConfirmFinishOpen(true)}
                    >
                      Akhiri Sesi
                    </Button>
                  </>
                )}
              </div>
            </div>

            <DevDataNotice source={state.source} moduleName="Detail Sesi" />

            {/* Metadata Lengkap Sesi */}
            <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold text-navy-900 dark:text-white/95">
                  Informasi Sesi Absensi
                </CardTitle>
                <CardDescription>
                  Ringkasan identitas pengajar, jadwal, parameter sesi, dan status akhir.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/2">
                  <p className="text-xs text-gray-500">Nama Guru</p>
                  <p className="mt-1 text-sm font-semibold text-navy-900 dark:text-white">
                    {session.teacherName}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    NIP {session.teacherNip}
                  </p>
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/2">
                  <p className="text-xs text-gray-500">Kelas &amp; Ruang</p>
                  <p className="mt-1 text-sm font-semibold text-navy-900 dark:text-white">
                    {session.className}
                  </p>
                  <p className="text-[11px] text-gray-500">{session.room}</p>
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/2">
                  <p className="text-xs text-gray-500">Mata Pelajaran</p>
                  <p className="mt-1 text-sm font-semibold text-navy-900 dark:text-white">
                    {session.subjectName}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Kode {session.subjectCode}
                  </p>
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/2">
                  <p className="text-xs text-gray-500">Tanggal</p>
                  <p className="mt-1 text-sm font-semibold text-navy-900 dark:text-white">
                    {formatIndonesianDateWithDay(session.date)}
                  </p>
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/2">
                  <p className="text-xs text-gray-500">Jam Mulai</p>
                  <p className="mt-1 text-sm font-semibold text-navy-900 tabular-nums dark:text-white">
                    {session.startTime} WIB
                  </p>
                  <p className="text-[11px] text-gray-400">
                    Aktual dimulai: {formatIsoTimeWib(session.startedAt)}
                  </p>
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/2">
                  <p className="text-xs text-gray-500">Jam Selesai</p>
                  <p className="mt-1 text-sm font-semibold text-navy-900 tabular-nums dark:text-white">
                    {session.endTime} WIB
                  </p>
                  <p className="text-[11px] text-gray-400">
                    Aktual selesai: {formatIsoTimeWib(session.finishedAt)}
                  </p>
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/2">
                  <p className="text-xs text-gray-500">Durasi &amp; Radius GPS</p>
                  <p className="mt-1 text-sm font-semibold text-navy-900 tabular-nums dark:text-white">
                    {session.durationMinutes} menit · {session.radiusMeters} m
                  </p>
                </div>

                <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/2">
                  <p className="text-xs text-gray-500">Catatan Materi</p>
                  <p className="mt-1 text-xs leading-relaxed text-gray-700 dark:text-gray-300">
                    {session.notes || "-"}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* 6 Kartu Statistik Kehadiran */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
                <p className="text-xs font-medium text-gray-500 uppercase">
                  Total Siswa
                </p>
                <p className="mt-1.5 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                  {formatIndonesianNumber(session.stats.totalStudents)}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-royal-600 tabular-nums dark:text-brand-400">
                  {formatIndonesianPercent(session.stats.attendanceRate)} hadir
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                <p className="text-xs font-semibold text-emerald-700 uppercase dark:text-emerald-400">
                  Total Hadir
                </p>
                <p className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                  {formatIndonesianNumber(session.stats.hadir)}
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-4 dark:border-amber-500/20 dark:bg-amber-500/10">
                <p className="text-xs font-semibold text-amber-700 uppercase dark:text-amber-400">
                  Total Terlambat
                </p>
                <p className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums dark:text-amber-300">
                  {formatIndonesianNumber(session.stats.terlambat)}
                </p>
              </div>

              <div className="rounded-2xl border border-sky-200/80 bg-sky-50/50 p-4 dark:border-sky-500/20 dark:bg-sky-500/10">
                <p className="text-xs font-semibold text-sky-700 uppercase dark:text-sky-400">
                  Total Izin
                </p>
                <p className="mt-1.5 text-2xl font-bold text-sky-700 tabular-nums dark:text-sky-300">
                  {formatIndonesianNumber(session.stats.izin)}
                </p>
              </div>

              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 dark:border-blue-500/20 dark:bg-blue-500/10">
                <p className="text-xs font-semibold text-blue-700 uppercase dark:text-blue-400">
                  Total Sakit
                </p>
                <p className="mt-1.5 text-2xl font-bold text-blue-700 tabular-nums dark:text-blue-300">
                  {formatIndonesianNumber(session.stats.sakit)}
                </p>
              </div>

              <div className="rounded-2xl border border-red-200/80 bg-red-50/50 p-4 dark:border-red-500/20 dark:bg-red-500/10">
                <p className="text-xs font-semibold text-red-700 uppercase dark:text-red-400">
                  Total Alpa
                </p>
                <p className="mt-1.5 text-2xl font-bold text-red-700 tabular-nums dark:text-red-300">
                  {formatIndonesianNumber(session.stats.alpa)}
                </p>
              </div>
            </div>

            {/* Rincian Siswa dalam Sesi */}
            <Card className="overflow-hidden rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base font-semibold text-navy-900 dark:text-white/95">
                    Daftar Kehadiran Siswa ({filteredStudents.length})
                  </CardTitle>
                  <CardDescription>
                    Status presensi, metode verifikasi, dan catatan setiap siswa pada sesi ini.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-52">
                    <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari siswa / NIS..."
                      className="h-8.5 ps-9 text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      type="button"
                      size="xs"
                      variant={statusFilter === "ALL" ? "default" : "outline"}
                      onClick={() => setStatusFilter("ALL")}
                      className={cn(
                        statusFilter === "ALL" &&
                          "bg-royal-600 text-white hover:bg-royal-700",
                      )}
                    >
                      Semua
                    </Button>
                    {STUDENT_STATUS_ORDER.map((statusKey) => (
                      <Button
                        key={statusKey}
                        type="button"
                        size="xs"
                        variant={
                          statusFilter === statusKey ? "default" : "outline"
                        }
                        onClick={() => setStatusFilter(statusKey)}
                        className={cn(
                          statusFilter === statusKey &&
                            "bg-royal-600 text-white hover:bg-royal-700",
                        )}
                      >
                        {STUDENT_STATUS_META[statusKey].label}
                      </Button>
                    ))}
                  </div>
                </div>
              </CardHeader>

              {filteredStudents.length === 0 ? (
                <CardContent>
                  <EmptyStateCard
                    title="Tidak ada siswa yang sesuai"
                    description="Ubah filter status atau kata kunci pencarian."
                  />
                </CardContent>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader className="border-y border-gray-100 bg-gray-50/80 dark:border-gray-800 dark:bg-white/3">
                      <TableRow>
                        <TableCell
                          isHeader
                          className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                        >
                          NIS &amp; Nama Siswa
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
                          Waktu &amp; Verifikasi
                        </TableCell>
                        <TableCell
                          isHeader
                          className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                        >
                          Catatan
                        </TableCell>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
                      {filteredStudents.map((st) => {
                        const meta = STUDENT_STATUS_META[st.status];
                        return (
                          <TableRow key={st.studentId}>
                            <TableCell className="px-4 py-3 text-sm">
                              <span className="font-semibold text-navy-900 dark:text-white">
                                {st.studentName}
                              </span>
                              <span className="block text-xs text-gray-500 tabular-nums">
                                NIS {st.nis}
                              </span>
                            </TableCell>
                            <TableCell className="px-4 py-3">
                              <Badge
                                variant="light"
                                color={meta.badgeColor}
                                size="sm"
                              >
                                {meta.label}
                              </Badge>
                            </TableCell>
                            <TableCell className="px-4 py-3 text-xs text-gray-600 tabular-nums dark:text-gray-300">
                              <span>
                                {st.checkInTime
                                  ? `${st.checkInTime} WIB`
                                  : "Belum check-in"}
                              </span>
                              <span className="block text-gray-400">
                                {st.verificationMethod === "gps_wajah"
                                  ? `GPS + Wajah${st.gpsDistanceMeters !== null ? ` (${st.gpsDistanceMeters} m)` : ""}`
                                  : st.verificationMethod === "manual_guru"
                                    ? "Dicatat Guru"
                                    : "-"}
                              </span>
                            </TableCell>
                            <TableCell className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">
                              {st.notes || "-"}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Card>
          </>
        )}
      </div>

      {/* Dialog Mulai Sesi */}
      <Dialog open={confirmStartOpen} onOpenChange={setConfirmStartOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mulai Sesi Absensi?</DialogTitle>
            <DialogDescription>
              Sesi akan berubah menjadi <strong>Berlangsung</strong> dan halaman
              Presensi Siswa akan dibuka.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={actionLoading}
              onClick={() => setConfirmStartOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={actionLoading}
              onClick={() => void handleStartSession()}
              className="bg-royal-600 text-white hover:bg-royal-700"
            >
              {actionLoading ? (
                <Spinner className="size-4 text-white" />
              ) : (
                "Ya, Mulai Sesi"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Akhiri Sesi */}
      <Dialog open={confirmFinishOpen} onOpenChange={setConfirmFinishOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Akhiri &amp; Kunci Sesi?</DialogTitle>
            <DialogDescription>
              Setelah diakhiri, status sesi menjadi <strong>Selesai</strong> dan
              presensi siswa tidak dapat diubah kembali.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={actionLoading}
              onClick={() => setConfirmFinishOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={actionLoading}
              onClick={() => void handleFinishSession()}
            >
              {actionLoading ? (
                <Spinner className="size-4 text-white" />
              ) : (
                "Ya, Akhiri Sesi"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
