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
import {
  CheckCircleIcon,
  ClockIcon,
  EyeIcon,
  PlayIcon,
  RegenerateIcon,
  SearchIcon,
} from "@/icons";
import {
  fetchAdminSessions,
  type AdminSessionItem,
} from "@/services/admin-attendance-api";
import {
  formatIndonesianDate,
  formatIndonesianPercent,
} from "@/utils";
import { useCallback, useEffect, useMemo, useState } from "react";

const STATUS_BADGE: Record<
  AdminSessionItem["status"],
  { label: string; color: "gray" | "info" | "success" }
> = {
  belum_dimulai: { label: "Belum Dimulai", color: "gray" },
  berlangsung: { label: "Sedang Berlangsung", color: "info" },
  selesai: { label: "Selesai", color: "success" },
};

const STUDENT_STATUS_BADGE: Record<
  AdminSessionItem["students"][number]["status"],
  { label: string; color: "success" | "warning" | "info" | "error" }
> = {
  hadir: { label: "Hadir", color: "success" },
  terlambat: { label: "Terlambat", color: "warning" },
  izin: { label: "Izin", color: "info" },
  sakit: { label: "Sakit", color: "info" },
  tidak_hadir: { label: "Alpa", color: "error" },
};

export function AdminSesiView() {
  const [sessions, setSessions] = useState<AdminSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [classFilter, setClassFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [detailSession, setDetailSession] = useState<AdminSessionItem | null>(
    null,
  );

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminSessions({ limit: 100 });
      setSessions(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat monitoring sesi absensi sekolah.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sessions) map.set(s.classId, s.className);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [sessions]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
      if (classFilter !== "ALL" && s.classId !== classFilter) return false;
      if (!q) return true;
      return `${s.className} ${s.subjectName} ${s.subjectCode} ${s.teacherName} ${s.room} ${s.date}`
        .toLowerCase()
        .includes(q);
    });
  }, [sessions, statusFilter, classFilter, searchQuery]);

  const kpi = useMemo(() => {
    const active = sessions.filter((s) => s.status === "berlangsung").length;
    const finished = sessions.filter((s) => s.status === "selesai").length;
    const effective = sessions.filter((s) => s.status !== "belum_dimulai");
    const avgRate =
      effective.length > 0
        ? effective.reduce((acc, s) => acc + s.stats.attendanceRate, 0) /
          effective.length
        : 0;
    return {
      total: sessions.length,
      active,
      finished,
      avgRate,
    };
  }, [sessions]);

  return (
    <div className="space-y-6">
      <PageMeta
        title="Sesi Absensi Sekolah | SIPSI Absensi"
        description="Monitoring seluruh sesi presensi kelas yang dibuka guru di SMAN 1 Bojonegara."
      />
      <PageBreadcrumb pageTitle="Sesi Absensi" />

      {/* Ringkasan KPI */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Total Sesi Tercatat
              </p>
              <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
                {kpi.total} Sesi
              </p>
              <p className="mt-0.5 text-xs text-gray-500">Lintas semua kelas</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
              <ClockIcon className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Sedang Berlangsung
              </p>
              <p className="mt-1 text-2xl font-bold text-brand-600 dark:text-brand-400">
                {kpi.active} Sesi
              </p>
              <p className="mt-0.5 text-xs text-gray-500">
                Aktif menerima check-in HP
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
              <PlayIcon className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Sesi Selesai &amp; Terkunci
              </p>
              <p className="mt-1 text-2xl font-bold text-success-600 dark:text-success-400">
                {kpi.finished} Sesi
              </p>
              <p className="mt-0.5 text-xs text-gray-500">
                Masuk ke Rekap &amp; Laporan
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400">
              <CheckCircleIcon className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Rata-Rata Kehadiran
              </p>
              <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">
                {formatIndonesianPercent(kpi.avgRate)}
              </p>
              <p className="mt-0.5 text-xs text-gray-500">Sesi aktif &amp; selesai</p>
            </div>
            <Badge color="success" size="sm">
              Live DB
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Filter & Pencarian */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari guru, mata pelajaran, kelas, atau ruang..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            >
              <option value="ALL">Semua Kelas</option>
              {classOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            >
              <option value="ALL">Semua Status</option>
              <option value="berlangsung">Sedang Berlangsung</option>
              <option value="belum_dimulai">Belum Dimulai</option>
              <option value="selesai">Selesai</option>
            </select>

            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadSessions()}
              disabled={loading}
            >
              <RegenerateIcon className="mr-1.5 h-4 w-4" />
              Muat Ulang
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tabel Sesi */}
      {loading ? (
        <TableSkeleton rows={6} />
      ) : error ? (
        <ErrorStateCard
          title="Gagal memuat sesi absensi"
          description={error}
          onRetry={() => void loadSessions()}
        />
      ) : filtered.length === 0 ? (
        <EmptyStateCard
          title="Belum ada sesi absensi"
          description="Sesi absensi yang dibuat dan dibuka guru akan tampil secara langsung di sini."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-gray-50 dark:bg-gray-900/60">
                <TableRow>
                  <TableCell isHeader>Tanggal &amp; Jam</TableCell>
                  <TableCell isHeader>Kelas &amp; Mapel</TableCell>
                  <TableCell isHeader>Guru Pengampu</TableCell>
                  <TableCell isHeader>Status</TableCell>
                  <TableCell isHeader>Kehadiran</TableCell>
                  <TableCell isHeader className="text-right">
                    Detail
                  </TableCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((s) => {
                  const st = STATUS_BADGE[s.status];
                  return (
                    <TableRow key={s.id}>
                      <TableCell>
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {formatIndonesianDate(s.date)}
                        </p>
                        <p className="text-xs text-gray-500">
                          {s.startTime} – {s.endTime} · {s.room || "-"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="font-semibold text-gray-900 dark:text-white">
                          {s.subjectName}
                        </p>
                        <p className="text-xs text-gray-500">
                          {s.className} · Radius {s.radiusMeters} m
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
                          {s.teacherName}
                        </p>
                        <p className="text-xs text-gray-500">NIP {s.teacherNip}</p>
                      </TableCell>
                      <TableCell>
                        <Badge color={st.color} size="sm">
                          {st.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm font-bold text-gray-900 dark:text-white">
                          {formatIndonesianPercent(s.stats.attendanceRate)}
                        </p>
                        <p className="text-xs text-gray-500">
                          H:{s.stats.hadir} · T:{s.stats.terlambat} · I/S:
                          {s.stats.izin + s.stats.sakit} · A:{s.stats.alpa}
                        </p>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setDetailSession(s)}
                        >
                          <EyeIcon className="mr-1.5 h-3.5 w-3.5" />
                          Siswa ({s.students.length})
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      )}

      {/* Modal Detail Kehadiran Siswa per Sesi */}
      <Dialog
        open={Boolean(detailSession)}
        onOpenChange={(open) => {
          if (!open) setDetailSession(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              Detail Sesi — {detailSession?.subjectName} ({detailSession?.className})
            </DialogTitle>
            <DialogDescription>
              {detailSession
                ? `${formatIndonesianDate(detailSession.date)} · ${detailSession.startTime} – ${detailSession.endTime} · Guru: ${detailSession.teacherName}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {detailSession && (
            <div className="space-y-3 py-2">
              <div className="grid grid-cols-5 gap-2 text-center text-xs">
                <div className="rounded-lg bg-success-50 p-2 text-success-700">
                  <div className="font-bold">{detailSession.stats.hadir}</div>
                  <div>Hadir</div>
                </div>
                <div className="rounded-lg bg-warning-50 p-2 text-warning-700">
                  <div className="font-bold">{detailSession.stats.terlambat}</div>
                  <div>Terlambat</div>
                </div>
                <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
                  <div className="font-bold">{detailSession.stats.izin}</div>
                  <div>Izin</div>
                </div>
                <div className="rounded-lg bg-sky-50 p-2 text-sky-700">
                  <div className="font-bold">{detailSession.stats.sakit}</div>
                  <div>Sakit</div>
                </div>
                <div className="rounded-lg bg-error-50 p-2 text-error-700">
                  <div className="font-bold">{detailSession.stats.alpa}</div>
                  <div>Alpa</div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
                <Table>
                  <TableHeader className="bg-gray-50 dark:bg-gray-900">
                    <TableRow>
                      <TableCell isHeader>Siswa</TableCell>
                      <TableCell isHeader>Status</TableCell>
                      <TableCell isHeader>Jam &amp; Jarak</TableCell>
                      <TableCell isHeader>Catatan</TableCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detailSession.students.map((st) => {
                      const badge = STUDENT_STATUS_BADGE[st.status];
                      return (
                        <TableRow key={st.studentId}>
                          <TableCell>
                            <p className="font-semibold text-gray-900 dark:text-white">
                              {st.studentName}
                            </p>
                            <p className="text-xs text-gray-500">NIS {st.nis}</p>
                          </TableCell>
                          <TableCell>
                            <Badge color={badge.color} size="sm">
                              {badge.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-gray-600 dark:text-gray-300">
                            {st.checkInTime ? `${st.checkInTime} WIB` : "-"}
                            {st.gpsDistanceMeters !== null
                              ? ` · ${Math.round(st.gpsDistanceMeters)} m`
                              : ""}
                          </TableCell>
                          <TableCell className="text-xs text-gray-500">
                            {st.notes || "-"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailSession(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
