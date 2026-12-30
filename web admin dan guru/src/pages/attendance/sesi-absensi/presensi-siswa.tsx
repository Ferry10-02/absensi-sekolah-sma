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
  CheckCircleIcon,
  EyeIcon,
  FloppyDiscIcon,
  LockIcon,
  PlayIcon,
  RegenerateIcon,
  SearchIcon,
} from "@/icons";
import {
  fetchGuruSessionDetail,
  fetchGuruSessionStudents,
  finishGuruSession,
  saveGuruSessionAttendance,
  startGuruSession,
} from "@/services/guru-session-api";
import {
  computeSessionStats,
  VALID_ATTENDANCE_STATUSES,
} from "@/services/guru-session-store";
import type {
  AttendanceStatus,
  DataSourceMode,
  GuruAttendanceSession,
  GuruSessionStudentRecord,
} from "@/types/guru";
import {
  cn,
  formatIndonesianDateWithDay,
  formatIndonesianNumber,
  formatIndonesianPercent,
  getInitials,
} from "@/utils";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  SESSION_STATUS_META,
  STUDENT_STATUS_META,
  STUDENT_STATUS_ORDER,
} from "./session-ui-meta";

interface DraftEntry {
  status: AttendanceStatus;
  notes: string;
}

interface PageState {
  loading: boolean;
  error: string | null;
  session: GuruAttendanceSession | null;
  students: GuruSessionStudentRecord[];
  source: DataSourceMode;
}

export default function PresensiSiswaPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [reloadNonce, setReloadNonce] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | AttendanceStatus>(
    "ALL",
  );

  const [state, setState] = useState<PageState>({
    loading: true,
    error: null,
    session: null,
    students: [],
    source: "dev-sample",
  });

  // Draft lokal untuk status & catatan per siswa + pelacakan siswa yang diubah manual oleh guru
  const [drafts, setDrafts] = useState<Record<string, DraftEntry>>({});
  const [dirtyStudentIds, setDirtyStudentIds] = useState<string[]>([]);
  const dirtyIdsRef = useRef<Set<string>>(new Set());
  const [syncingMobile, setSyncingMobile] = useState(false);

  const markDirty = (studentIds: string[]) => {
    setDirtyStudentIds((prev) => {
      const nextSet = new Set(prev);
      for (const sid of studentIds) nextSet.add(sid);
      dirtyIdsRef.current = nextSet;
      return Array.from(nextSet);
    });
  };

  const clearDirty = () => {
    dirtyIdsRef.current = new Set();
    setDirtyStudentIds([]);
  };

  // Dialog & aksi state
  const [markAllOpen, setMarkAllOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();

    Promise.all([
      fetchGuruSessionDetail(id, controller.signal),
      fetchGuruSessionStudents(id, controller.signal),
    ])
      .then(([sessionRes, studentsRes]) => {
        if (controller.signal.aborted) return;
        const initialDrafts: Record<string, DraftEntry> = {};
        for (const st of studentsRes.data) {
          initialDrafts[st.studentId] = {
            status: st.status,
            notes: st.notes,
          };
        }
        dirtyIdsRef.current = new Set();
        setDirtyStudentIds([]);
        setDrafts(initialDrafts);
        setState({
          loading: false,
          error: null,
          session: sessionRes.data,
          students: studentsRes.data,
          source: sessionRes.source,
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
              : "Gagal mengambil data presensi siswa untuk sesi ini.",
        }));
      });

    return () => {
      controller.abort();
    };
  }, [id, reloadNonce]);

  // Live Auto-Sync presensi mobile siswa setiap 4 detik selama sesi berlangsung.
  // Hanya memperbarui baris siswa yang BELUM diubah manual oleh guru (anti timpa!).
  const activeSessionStatus = state.session?.status;
  useEffect(() => {
    if (!id || activeSessionStatus !== "berlangsung") return;

    let stopped = false;
    const syncLatestFromServer = async () => {
      if (stopped || saving || finishing) return;
      try {
        setSyncingMobile(true);
        const [sessionRes, studentsRes] = await Promise.all([
          fetchGuruSessionDetail(id),
          fetchGuruSessionStudents(id),
        ]);
        if (stopped) return;

        setState((prev) => ({
          ...prev,
          session: sessionRes.data,
          students: studentsRes.data,
          source: sessionRes.source,
        }));

        setDrafts((prevDrafts) => {
          const next = { ...prevDrafts };
          for (const st of studentsRes.data) {
            if (!dirtyIdsRef.current.has(st.studentId)) {
              next[st.studentId] = {
                status: st.status,
                notes: st.notes,
              };
            }
          }
          return next;
        });
      } catch {
        // Abaikan error sementara saat polling background
      } finally {
        if (!stopped) setSyncingMobile(false);
      }
    };

    const intervalId = window.setInterval(() => {
      void syncLatestFromServer();
    }, 4000);

    return () => {
      stopped = true;
      window.clearInterval(intervalId);
    };
  }, [id, activeSessionStatus, saving, finishing]);

  const effectiveStudents = useMemo<GuruSessionStudentRecord[]>(() => {
    return state.students.map((st) => {
      const draft = drafts[st.studentId];
      if (!draft) return st;
      return {
        ...st,
        status: draft.status,
        notes: draft.notes,
      };
    });
  }, [state.students, drafts]);

  const liveStats = useMemo(
    () => computeSessionStats(effectiveStudents),
    [effectiveStudents],
  );

  const unsavedCount = useMemo(() => {
    let count = 0;
    for (const st of state.students) {
      const draft = drafts[st.studentId];
      if (!draft) continue;
      if (draft.status !== st.status || draft.notes.trim() !== st.notes.trim()) {
        count += 1;
      }
    }
    return count;
  }, [state.students, drafts]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectiveStudents.filter((st) => {
      if (statusFilter !== "ALL" && st.status !== statusFilter) return false;
      if (q) {
        const hay = `${st.studentName} ${st.nis} ${st.nisn} ${st.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [effectiveStudents, searchQuery, statusFilter]);

  const session = state.session;
  const isEditable = session?.status === "berlangsung";

  const handleStatusChange = (studentId: string, nextStatus: AttendanceStatus) => {
    if (!isEditable) return;
    if (!VALID_ATTENDANCE_STATUSES.includes(nextStatus)) return;
    markDirty([studentId]);
    setDrafts((prev) => {
      const existing = prev[studentId] ?? { status: nextStatus, notes: "" };
      return {
        ...prev,
        [studentId]: {
          ...existing,
          status: nextStatus,
        },
      };
    });
  };

  const handleNotesChange = (studentId: string, nextNotes: string) => {
    if (!isEditable) return;
    markDirty([studentId]);
    setDrafts((prev) => {
      const existing = prev[studentId] ?? { status: "hadir", notes: "" };
      return {
        ...prev,
        [studentId]: {
          ...existing,
          notes: nextNotes.slice(0, 200),
        },
      };
    });
  };

  const handleConfirmMarkAllPresent = () => {
    if (!isEditable) return;
    markDirty(state.students.map((st) => st.studentId));
    setDrafts((prev) => {
      const next: Record<string, DraftEntry> = { ...prev };
      for (const st of state.students) {
        next[st.studentId] = {
          status: "hadir",
          notes: next[st.studentId]?.notes || "Hadir",
        };
      }
      return next;
    });
    setMarkAllOpen(false);
    toast({
      title: "Semua siswa ditandai Hadir",
      description: 'Klik "Simpan Perubahan" untuk menyimpan ke sistem.',
      variant: "info",
    });
  };

  const handleSaveAttendance = async (): Promise<boolean> => {
    if (!session || !isEditable || saving) return false;

    // PENTING: Hanya kirim siswa yang benar-benar diubah manual oleh guru
    // agar check-in mobile siswa yang masuk belakangan TIDAK PERNAH tertimpa!
    const changedSet = new Set(dirtyStudentIds);
    const records = effectiveStudents
      .filter((st) => changedSet.has(st.studentId))
      .map((st) => ({
        studentId: st.studentId,
        status: st.status,
        notes: st.notes,
      }));

    if (records.length === 0) {
      setReloadNonce((n) => n + 1);
      toast({
        title: "Data presensi sudah sinkron",
        description:
          "Tidak ada perubahan manual guru; data check-in mobile terbaru telah dimuat ulang.",
        variant: "info",
      });
      return true;
    }

    // Validasi sebelum kirim
    for (const r of records) {
      if (!VALID_ATTENDANCE_STATUSES.includes(r.status)) {
        toast({
          title: "Status kehadiran tidak valid",
          variant: "error",
        });
        return false;
      }
    }

    setSaving(true);
    try {
      const res = await saveGuruSessionAttendance(session.id, { records });
      clearDirty();
      const syncedDrafts: Record<string, DraftEntry> = {};
      for (const st of res.data.students) {
        syncedDrafts[st.studentId] = { status: st.status, notes: st.notes };
      }
      setDrafts(syncedDrafts);
      setState((prev) => ({
        ...prev,
        session: res.data,
        students: res.data.students,
        source: res.source,
      }));
      toast({
        title: "Perubahan presensi berhasil disimpan",
        description: `${res.data.stats.hadir} hadir, ${res.data.stats.terlambat} terlambat, ${res.data.stats.izin} izin, ${res.data.stats.sakit} sakit, ${res.data.stats.alpa} alpa.`,
        variant: "success",
      });
      return true;
    } catch (err) {
      toast({
        title: "Gagal menyimpan presensi",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan.",
        variant: "error",
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmStartSession = async () => {
    if (!session || starting) return;
    setStarting(true);
    try {
      const res = await startGuruSession(session.id);
      setStartOpen(false);
      setReloadNonce((n) => n + 1);
      toast({
        title: "Sesi dimulai",
        description: `${res.data.className} kini siap diisi kehadirannya.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Gagal memulai sesi",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setStarting(false);
    }
  };

  const handleConfirmFinishSession = async () => {
    if (!session || finishing) return;
    setFinishing(true);
    try {
      if (unsavedCount > 0) {
        const savedOk = await handleSaveAttendance();
        if (!savedOk) {
          setFinishing(false);
          return;
        }
      }
      const res = await finishGuruSession(session.id);
      setFinishOpen(false);
      toast({
        title: "Sesi absensi selesai & terkunci",
        description: `Data kehadiran ${res.data.className} otomatis masuk ke Rekap & Laporan.`,
        variant: "success",
      });
      void navigate(`/sesi-absensi/${encodeURIComponent(res.data.id)}`);
    } catch (err) {
      toast({
        title: "Gagal mengakhiri sesi",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setFinishing(false);
    }
  };

  return (
    <>
      <PageMeta
        title={
          session
            ? `Presensi ${session.className} | SIPSI Absensi`
            : "Presensi Siswa | SIPSI Absensi"
        }
        description="Pengisian dan pembaruan status kehadiran siswa pada sesi absensi yang sedang berlangsung."
      />
      <PageBreadcrumb pageTitle="Presensi Siswa" />

      <div className="space-y-6">
        {state.loading ? (
          <TableSkeleton rows={7} columns={5} />
        ) : state.error || !session ? (
          <ErrorStateCard
            title="Sesi absensi tidak dapat dibuka"
            description={state.error ?? "Data sesi tidak ditemukan."}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : (
          <>
            {/* Header Info Sesi */}
            <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft lg:flex-row lg:items-center lg:justify-between dark:border-gray-800 dark:bg-white/3">
              <div className="space-y-1.5">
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
                    Presensi {session.className} · {session.subjectName}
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
                  {session.startTime} – {session.endTime} WIB · {session.room} ·
                  Radius GPS {session.radiusMeters} m
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isEditable && (
                  <Badge variant="light" color="success" size="sm">
                    {syncingMobile ? "Menyinkronkan Mobile..." : "Live Sync Mobile (4 dtk)"}
                  </Badge>
                )}

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving || finishing}
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="gap-1.5"
                >
                  <RegenerateIcon
                    className={cn("size-4", syncingMobile && "animate-spin")}
                  />
                  <span>Segarkan</span>
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={
                    <Link
                      to={`/sesi-absensi/${encodeURIComponent(session.id)}`}
                    />
                  }
                  className="gap-1.5"
                >
                  <EyeIcon className="size-4" />
                  <span>Detail Sesi</span>
                </Button>

                {session.status === "belum_dimulai" && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setStartOpen(true)}
                    className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
                  >
                    <PlayIcon className="size-4" />
                    <span>Mulai Sesi Sekarang</span>
                  </Button>
                )}

                {isEditable && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      disabled={saving || unsavedCount === 0}
                      onClick={() => void handleSaveAttendance()}
                      className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700 disabled:opacity-50"
                    >
                      {saving ? (
                        <Spinner className="size-4 text-white" />
                      ) : (
                        <FloppyDiscIcon className="size-4" />
                      )}
                      <span>
                        {saving
                          ? "Menyimpan..."
                          : unsavedCount > 0
                            ? `Simpan Perubahan (${unsavedCount})`
                            : "Tersimpan"}
                      </span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={saving || finishing}
                      onClick={() => setFinishOpen(true)}
                    >
                      Akhiri Sesi
                    </Button>
                  </>
                )}
              </div>
            </div>

            <DevDataNotice source={state.source} moduleName="Presensi Siswa" />

            {/* Banner Proteksi Status Sesi */}
            {session.status === "belum_dimulai" && (
              <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <div>
                  <p className="font-semibold">Sesi Belum Dimulai</p>
                  <p className="text-xs leading-relaxed">
                    Mulai sesi terlebih dahulu untuk mengaktifkan tombol ubah
                    status kehadiran dan menerima presensi siswa.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setStartOpen(true)}
                  className="bg-royal-600 text-white hover:bg-royal-700"
                >
                  Mulai Sesi
                </Button>
              </div>
            )}

            {session.status === "selesai" && (
              <div className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-900 sm:flex-row sm:items-center sm:justify-between dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                <div className="flex items-start gap-2.5">
                  <LockIcon className="mt-0.5 size-4.5 shrink-0" />
                  <div>
                    <p className="font-semibold">Sesi Selesai &amp; Terkunci</p>
                    <p className="text-xs leading-relaxed">
                      Sesi yang sudah diakhiri bersifat read-only agar integritas
                      data presensi tetap terjaga.
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  nativeButton={false}
                  render={
                    <Link
                      to={`/sesi-absensi/${encodeURIComponent(session.id)}`}
                    />
                  }
                >
                  Lihat Detail Sesi
                </Button>
              </div>
            )}

            {/* 6 Kartu Statistik Live */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-gray-200/90 bg-white p-3.5 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
                <p className="text-[11px] font-medium text-gray-500 uppercase">
                  Total Siswa
                </p>
                <p className="mt-1 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                  {formatIndonesianNumber(liveStats.totalStudents)}
                </p>
                <p className="text-[11px] font-medium text-royal-600 tabular-nums dark:text-brand-400">
                  {formatIndonesianPercent(liveStats.attendanceRate)} hadir
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                <p className="text-[11px] font-semibold text-emerald-700 uppercase dark:text-emerald-400">
                  Hadir
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                  {formatIndonesianNumber(liveStats.hadir)}
                </p>
              </div>

              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-3.5 dark:border-amber-500/20 dark:bg-amber-500/10">
                <p className="text-[11px] font-semibold text-amber-700 uppercase dark:text-amber-400">
                  Terlambat
                </p>
                <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums dark:text-amber-300">
                  {formatIndonesianNumber(liveStats.terlambat)}
                </p>
              </div>

              <div className="rounded-2xl border border-sky-200/80 bg-sky-50/50 p-3.5 dark:border-sky-500/20 dark:bg-sky-500/10">
                <p className="text-[11px] font-semibold text-sky-700 uppercase dark:text-sky-400">
                  Izin
                </p>
                <p className="mt-1 text-2xl font-bold text-sky-700 tabular-nums dark:text-sky-300">
                  {formatIndonesianNumber(liveStats.izin)}
                </p>
              </div>

              <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-3.5 dark:border-blue-500/20 dark:bg-blue-500/10">
                <p className="text-[11px] font-semibold text-blue-700 uppercase dark:text-blue-400">
                  Sakit
                </p>
                <p className="mt-1 text-2xl font-bold text-blue-700 tabular-nums dark:text-blue-300">
                  {formatIndonesianNumber(liveStats.sakit)}
                </p>
              </div>

              <div className="rounded-2xl border border-red-200/80 bg-red-50/50 p-3.5 dark:border-red-500/20 dark:bg-red-500/10">
                <p className="text-[11px] font-semibold text-red-700 uppercase dark:text-red-400">
                  Alpa
                </p>
                <p className="mt-1 text-2xl font-bold text-red-700 tabular-nums dark:text-red-300">
                  {formatIndonesianNumber(liveStats.alpa)}
                </p>
              </div>
            </div>

            {/* Toolbar Pencarian, Filter Status & Tandai Semua Hadir */}
            <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
              <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="relative w-full sm:max-w-xs">
                    <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-gray-400" />
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama siswa atau NIS..."
                      className="h-9.5 ps-10 text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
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
                      Semua ({effectiveStudents.length})
                    </Button>
                    {STUDENT_STATUS_ORDER.map((statusKey) => {
                      const active = statusFilter === statusKey;
                      const meta = STUDENT_STATUS_META[statusKey];
                      return (
                        <Button
                          key={statusKey}
                          type="button"
                          size="xs"
                          variant={active ? "default" : "outline"}
                          onClick={() => setStatusFilter(statusKey)}
                          className={cn(
                            active &&
                              "bg-royal-600 text-white hover:bg-royal-700",
                          )}
                        >
                          {meta.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {isEditable && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setMarkAllOpen(true)}
                    className="gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-400"
                  >
                    <CheckCircleIcon className="size-4" />
                    <span>Tandai Semua Hadir</span>
                  </Button>
                )}
              </CardContent>
            </Card>

            {/* Daftar Siswa */}
            {filteredStudents.length === 0 ? (
              <EmptyStateCard
                title="Siswa tidak ditemukan"
                description="Tidak ada siswa pada sesi ini yang cocok dengan pencarian atau filter status."
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery("");
                      setStatusFilter("ALL");
                    }}
                  >
                    Reset Filter
                  </Button>
                }
              />
            ) : (
              <>
                {/* Desktop Table */}
                <Card className="hidden overflow-hidden rounded-2xl border-gray-200/90 shadow-card-soft md:block dark:border-gray-800">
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
                            Status Kehadiran
                          </TableCell>
                          <TableCell
                            isHeader
                            className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                          >
                            Catatan Guru / Keterangan
                          </TableCell>
                        </TableRow>
                      </TableHeader>
                      <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
                        {filteredStudents.map((st) => (
                          <TableRow
                            key={st.studentId}
                            className="transition-colors hover:bg-gray-50/70 dark:hover:bg-white/2"
                          >
                            <TableCell className="px-4 py-3.5 align-middle">
                              <div className="flex items-center gap-3">
                                <Avatar size="default">
                                  <AvatarFallback className="bg-royal-50 text-xs font-semibold text-royal-600 dark:bg-brand-500/20 dark:text-brand-300">
                                    {getInitials(st.studentName)}
                                  </AvatarFallback>
                                </Avatar>
                                <div>
                                  <p className="text-sm font-semibold text-navy-900 dark:text-white/95">
                                    {st.studentName}
                                  </p>
                                  <p className="text-xs text-gray-500 tabular-nums dark:text-gray-400">
                                    NIS {st.nis}
                                    {st.checkInTime
                                      ? ` · Check-in ${st.checkInTime}`
                                      : ""}
                                    {st.gpsDistanceMeters !== null
                                      ? ` · GPS ${st.gpsDistanceMeters} m`
                                      : ""}
                                  </p>
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="px-4 py-3.5 align-middle">
                              <div
                                role="group"
                                aria-label={`Status kehadiran ${st.studentName}`}
                                className="flex flex-wrap gap-1.5"
                              >
                                {STUDENT_STATUS_ORDER.map((statusKey) => {
                                  const meta = STUDENT_STATUS_META[statusKey];
                                  const isSelected = st.status === statusKey;
                                  return (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      disabled={!isEditable}
                                      onClick={() =>
                                        handleStatusChange(
                                          st.studentId,
                                          statusKey,
                                        )
                                      }
                                      aria-pressed={isSelected}
                                      className={cn(
                                        "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                                        isSelected
                                          ? meta.activeButtonClass
                                          : "border-gray-200 bg-white text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-white/10",
                                      )}
                                    >
                                      {meta.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </TableCell>

                            <TableCell className="px-4 py-3.5 align-middle">
                              <Input
                                value={st.notes}
                                disabled={!isEditable}
                                onChange={(e) =>
                                  handleNotesChange(
                                    st.studentId,
                                    e.target.value,
                                  )
                                }
                                placeholder="Tambahkan catatan (opsional)..."
                                className="h-9 min-w-52 text-xs"
                              />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </Card>

                {/* Mobile Cards */}
                <div className="space-y-3 md:hidden">
                  {filteredStudents.map((st) => {
                    const currentMeta = STUDENT_STATUS_META[st.status];
                    return (
                      <Card
                        key={st.studentId}
                        className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800"
                      >
                        <CardContent className="space-y-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <Avatar size="default">
                                <AvatarFallback className="bg-royal-50 text-xs font-semibold text-royal-600 dark:bg-brand-500/20 dark:text-brand-300">
                                  {getInitials(st.studentName)}
                                </AvatarFallback>
                              </Avatar>
                              <div>
                                <p className="text-sm font-semibold text-navy-900 dark:text-white">
                                  {st.studentName}
                                </p>
                                <p className="text-xs text-gray-500 tabular-nums">
                                  NIS {st.nis}
                                </p>
                              </div>
                            </div>
                            <Badge
                              variant="light"
                              color={currentMeta.badgeColor}
                              size="sm"
                            >
                              {currentMeta.label}
                            </Badge>
                          </div>

                          <div className="grid grid-cols-5 gap-1">
                            {STUDENT_STATUS_ORDER.map((statusKey) => {
                              const meta = STUDENT_STATUS_META[statusKey];
                              const isSelected = st.status === statusKey;
                              return (
                                <button
                                  key={statusKey}
                                  type="button"
                                  disabled={!isEditable}
                                  onClick={() =>
                                    handleStatusChange(st.studentId, statusKey)
                                  }
                                  className={cn(
                                    "rounded-lg border py-1.5 text-[11px] font-medium transition-colors disabled:opacity-60",
                                    isSelected
                                      ? meta.activeButtonClass
                                      : "border-gray-200 bg-white text-gray-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300",
                                  )}
                                >
                                  {meta.shortLabel}
                                </button>
                              );
                            })}
                          </div>

                          <Input
                            value={st.notes}
                            disabled={!isEditable}
                            onChange={(e) =>
                              handleNotesChange(st.studentId, e.target.value)
                            }
                            placeholder="Catatan untuk siswa ini..."
                            className="h-9 text-xs"
                          />
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </>
            )}

            {/* Bar Aksi Bawah Sticky pada saat ada perubahan */}
            {isEditable && unsavedCount > 0 && (
              <div className="sticky bottom-4 z-30 flex flex-col items-center justify-between gap-3 rounded-2xl border border-royal-200 bg-white/95 p-4 shadow-theme-lg backdrop-blur-md sm:flex-row dark:border-brand-500/30 dark:bg-[#162033]/95">
                <p className="text-sm font-medium text-navy-900 dark:text-white">
                  Ada <strong>{unsavedCount} perubahan</strong> status/catatan
                  siswa yang belum disimpan.
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleSaveAttendance()}
                    className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
                  >
                    {saving ? (
                      <Spinner className="size-4 text-white" />
                    ) : (
                      <FloppyDiscIcon className="size-4" />
                    )}
                    <span>{saving ? "Menyimpan..." : "Simpan Perubahan"}</span>
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Dialog Konfirmasi Tandai Semua Hadir */}
      <Dialog open={markAllOpen} onOpenChange={setMarkAllOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tandai Semua Siswa Hadir?</DialogTitle>
            <DialogDescription>
              Seluruh <strong>{state.students.length} siswa</strong> pada sesi
              ini akan diubah statusnya menjadi <strong>Hadir</strong>. Anda
              tetap dapat menyesuaikan siswa yang izin/sakit/alpa sebelum
              menyimpan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setMarkAllOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleConfirmMarkAllPresent}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              Ya, Tandai Semua Hadir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Mulai Sesi */}
      <Dialog
        open={startOpen}
        onOpenChange={(open) => {
          if (!open && !starting) setStartOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mulai Sesi Absensi?</DialogTitle>
            <DialogDescription>
              Sesi akan berubah menjadi <strong>Berlangsung</strong> sehingga
              Anda dapat mencatat kehadiran seluruh siswa kelas ini.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={starting}
              onClick={() => setStartOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={starting}
              onClick={() => void handleConfirmStartSession()}
              className="bg-royal-600 text-white hover:bg-royal-700"
            >
              {starting ? (
                <>
                  <Spinner className="size-4 text-white" />
                  <span>Memulai...</span>
                </>
              ) : (
                "Ya, Mulai Sesi"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Akhiri Sesi */}
      <Dialog
        open={finishOpen}
        onOpenChange={(open) => {
          if (!open && !finishing) setFinishOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Akhiri &amp; Kunci Sesi Absensi?</DialogTitle>
            <DialogDescription>
              {unsavedCount > 0
                ? `${unsavedCount} perubahan belum disimpan akan disimpan otomatis, lalu sesi dikunci menjadi Selesai.`
                : "Sesi akan ditutup dan dikunci menjadi Selesai. Perubahan kehadiran tidak lagi diizinkan setelah sesi selesai."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-5 gap-2 text-center text-xs">
            <div className="rounded-lg bg-emerald-50 p-2 dark:bg-emerald-500/10">
              <p className="font-bold text-emerald-700 dark:text-emerald-400">
                {liveStats.hadir}
              </p>
              <p className="text-[10px]">Hadir</p>
            </div>
            <div className="rounded-lg bg-amber-50 p-2 dark:bg-amber-500/10">
              <p className="font-bold text-amber-700 dark:text-amber-400">
                {liveStats.terlambat}
              </p>
              <p className="text-[10px]">Telat</p>
            </div>
            <div className="rounded-lg bg-sky-50 p-2 dark:bg-sky-500/10">
              <p className="font-bold text-sky-700 dark:text-sky-400">
                {liveStats.izin}
              </p>
              <p className="text-[10px]">Izin</p>
            </div>
            <div className="rounded-lg bg-blue-50 p-2 dark:bg-blue-500/10">
              <p className="font-bold text-blue-700 dark:text-blue-400">
                {liveStats.sakit}
              </p>
              <p className="text-[10px]">Sakit</p>
            </div>
            <div className="rounded-lg bg-red-50 p-2 dark:bg-red-500/10">
              <p className="font-bold text-red-700 dark:text-red-400">
                {liveStats.alpa}
              </p>
              <p className="text-[10px]">Alpa</p>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={finishing}
              onClick={() => setFinishOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={finishing}
              onClick={() => void handleConfirmFinishSession()}
            >
              {finishing ? (
                <>
                  <Spinner className="size-4 text-white" />
                  <span>Mengakhiri...</span>
                </>
              ) : (
                "Ya, Akhiri & Kunci Sesi"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
