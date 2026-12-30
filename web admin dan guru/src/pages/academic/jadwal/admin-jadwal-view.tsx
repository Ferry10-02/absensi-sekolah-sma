import {
  EmptyStateCard,
  ErrorStateCard,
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
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/contexts";
import {
  CalendarIcon,
  OctagonAlertIcon,
  PencilIcon,
  PlusIcon,
  RegenerateIcon,
  SearchIcon,
  TrashBinIcon,
} from "@/icons";
import {
  createAdminScheduleApi,
  deleteAdminScheduleApi,
  fetchAdminClasses,
  fetchAdminSchedules,
  fetchAdminSubjects,
  fetchAdminTeachers,
  updateAdminScheduleApi,
  type AdminClassItem,
  type AdminScheduleItem,
  type AdminSubjectItem,
  type AdminTeacherItem,
  type SchoolDayName,
} from "@/services/admin-academic-api";
import { cn } from "@/utils";
import { useEffect, useMemo, useState } from "react";

const SCHOOL_DAYS: SchoolDayName[] = [
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

interface ScheduleFormState {
  teacherId: string;
  classId: string;
  subjectId: string;
  dayName: SchoolDayName;
  startTime: string;
  endTime: string;
  room: string;
}

const EMPTY_FORM: ScheduleFormState = {
  teacherId: "",
  classId: "",
  subjectId: "",
  dayName: "Senin",
  startTime: "07:30",
  endTime: "09:00",
  room: "",
};

export function AdminJadwalView() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schedules, setSchedules] = useState<AdminScheduleItem[]>([]);
  const [teachers, setTeachers] = useState<AdminTeacherItem[]>([]);
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [subjects, setSubjects] = useState<AdminSubjectItem[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [dayFilter, setDayFilter] = useState<"ALL" | SchoolDayName>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] =
    useState<AdminScheduleItem | null>(null);
  const [form, setForm] = useState<ScheduleFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminScheduleItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchAdminSchedules({ limit: 100 }, controller.signal),
      fetchAdminTeachers({ status: "aktif", limit: 100 }, controller.signal),
      fetchAdminClasses({ limit: 100 }, controller.signal),
      fetchAdminSubjects({ limit: 100 }, controller.signal),
    ])
      .then(([schedList, teacherList, classList, subjectList]) => {
        if (controller.signal.aborted) return;
        setSchedules(schedList);
        setTeachers(teacherList);
        setClasses(classList.filter((c) => c.isActive));
        setSubjects(subjectList.filter((s) => s.isActive));
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat jadwal pelajaran.",
        );
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setRefreshing(false);
      });

    return () => controller.abort();
  }, [reloadNonce]);

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schedules.filter((sc) => {
      if (dayFilter !== "ALL" && sc.dayName !== dayFilter) return false;
      if (q) {
        const hay =
          `${sc.className} ${sc.subjectName} ${sc.subjectCode} ${sc.teacherName} ${sc.dayName} ${sc.room}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [schedules, dayFilter, searchQuery]);

  const handleRefresh = () => {
    setRefreshing(true);
    setReloadNonce((n) => n + 1);
  };

  const openCreateModal = () => {
    setEditingSchedule(null);
    setFormError(null);
    const defaultClass = classes[0];
    setForm({
      ...EMPTY_FORM,
      teacherId: teachers[0]?.id ?? "",
      classId: defaultClass?.id ?? "",
      subjectId: subjects[0]?.id ?? "",
      room: defaultClass?.room ?? "",
    });
    setModalOpen(true);
  };

  const openEditModal = (sc: AdminScheduleItem) => {
    setEditingSchedule(sc);
    setFormError(null);
    setForm({
      teacherId: sc.teacherId,
      classId: sc.classId,
      subjectId: sc.subjectId,
      dayName: sc.dayName,
      startTime: sc.startTime,
      endTime: sc.endTime,
      room: sc.room,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.teacherId || !form.classId || !form.subjectId) {
      setFormError("Guru pengampu, kelas, dan mata pelajaran wajib dipilih.");
      return;
    }
    if (!form.startTime || !form.endTime || form.endTime <= form.startTime) {
      setFormError("Jam selesai harus lebih besar dari jam mulai.");
      return;
    }

    setSaving(true);
    try {
      if (editingSchedule) {
        await updateAdminScheduleApi(editingSchedule.id, {
          teacherId: form.teacherId,
          classId: form.classId,
          subjectId: form.subjectId,
          dayName: form.dayName,
          startTime: form.startTime,
          endTime: form.endTime,
          room: form.room.trim(),
        });
        toast({
          title: "Jadwal diperbarui",
          description:
            "Perubahan jadwal langsung tersinkron ke Portal Guru & Mobile Siswa.",
          variant: "success",
        });
      } else {
        await createAdminScheduleApi({
          teacherId: form.teacherId,
          classId: form.classId,
          subjectId: form.subjectId,
          dayName: form.dayName,
          startTime: form.startTime,
          endTime: form.endTime,
          room: form.room.trim(),
        });
        toast({
          title: "Jadwal baru ditambahkan",
          description:
            "Jadwal & penugasan otomatis tersinkron ke Portal Web Guru dan Aplikasi Mobile Siswa.",
          variant: "success",
        });
      }
      setModalOpen(false);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan jadwal.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteAdminScheduleApi(deleteTarget.id);
      toast({
        title: "Jadwal dihapus",
        description: res.message,
        variant: "success",
      });
      setDeleteTarget(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      toast({
        title: "Gagal menghapus jadwal",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageMeta
        title="Jadwal Pelajaran Admin | SIPSI Absensi"
        description="Kelola jadwal mengajar mingguan per kelas & guru yang langsung muncul di Web Guru dan Mobile Siswa."
      />
      <PageBreadcrumb pageTitle="Jadwal" />

      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Manajemen Jadwal Pelajaran Mingguan
              </h1>
              <Badge variant="light" color="success" size="sm">
                Auto-Sync Guru &amp; Mobile
              </Badge>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Setiap jadwal yang ditambahkan otomatis menugaskan guru terkait dan langsung muncul di Jadwal &amp; Sesi Absensi Web Guru serta HP Siswa.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className="gap-1.5"
            >
              <RegenerateIcon
                className={cn("size-4", refreshing && "animate-spin")}
              />
              <span>Muat Ulang</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={openCreateModal}
              className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
            >
              <PlusIcon className="size-4" />
              <span>Tambah Jadwal</span>
            </Button>
          </div>
        </div>

        {error && (
          <ErrorStateCard
            title="Gagal memuat jadwal pelajaran"
            description={error}
            onRetry={handleRefresh}
          />
        )}

        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
                Daftar Jadwal Mengajar ({filteredSchedules.length})
              </CardTitle>
              <CardDescription>
                Filter berdasarkan hari untuk meninjau pembagian jam pelajaran sekolah.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  type="button"
                  size="xs"
                  variant={dayFilter === "ALL" ? "default" : "outline"}
                  onClick={() => setDayFilter("ALL")}
                  className={cn(
                    dayFilter === "ALL" &&
                      "bg-royal-600 text-white hover:bg-royal-700",
                  )}
                >
                  Semua
                </Button>
                {SCHOOL_DAYS.map((day) => (
                  <Button
                    key={day}
                    type="button"
                    size="xs"
                    variant={dayFilter === day ? "default" : "outline"}
                    onClick={() => setDayFilter(day)}
                    className={cn(
                      dayFilter === day &&
                        "bg-royal-600 text-white hover:bg-royal-700",
                    )}
                  >
                    {day}
                  </Button>
                ))}
              </div>
              <div className="relative w-full sm:w-52">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kelas / guru / mapel..."
                  className="h-8.5 ps-9 text-xs"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ) : filteredSchedules.length === 0 ? (
              <EmptyStateCard
                title="Belum ada jadwal pada filter ini"
                description="Klik Tambah Jadwal untuk menyusun jam pelajaran mingguan."
                action={
                  <Button
                    type="button"
                    size="sm"
                    onClick={openCreateModal}
                    className="bg-royal-600 text-white hover:bg-royal-700"
                  >
                    Tambah Jadwal Baru
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {filteredSchedules.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex flex-col gap-3 rounded-2xl border border-gray-200/85 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/2"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="flex flex-col items-center justify-center rounded-xl bg-royal-50 px-3 py-2 text-center dark:bg-brand-500/15">
                        <CalendarIcon className="mb-0.5 size-4 text-royal-600 dark:text-brand-400" />
                        <span className="text-xs font-bold text-royal-700 dark:text-brand-300">
                          {sc.dayName}
                        </span>
                        <span className="text-[11px] font-semibold text-gray-600 tabular-nums dark:text-gray-300">
                          {sc.startTime}–{sc.endTime}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-navy-900 dark:text-white">
                            {sc.subjectName}
                          </span>
                          <Badge variant="light" color="primary" size="sm">
                            {sc.className}
                          </Badge>
                          <Badge variant="light" color="gray" size="sm">
                            {sc.subjectCode}
                          </Badge>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Guru: <strong>{sc.teacherName}</strong> · Ruang:{" "}
                          <strong>{sc.room || "-"}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => openEditModal(sc)}
                        className="gap-1"
                      >
                        <PencilIcon className="size-3.5" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => setDeleteTarget(sc)}
                        className="gap-1 border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400"
                      >
                        <TrashBinIcon className="size-3.5" />
                        <span>Hapus</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Tambah / Edit Jadwal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingSchedule ? "Edit Jadwal Pelajaran" : "Tambah Jadwal Baru"}
            </DialogTitle>
            <DialogDescription>
              Jadwal yang disimpan otomatis menugaskan guru ke kelas &amp; mapel terkait agar langsung muncul di portal Web Guru.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Guru Pengampu <span className="text-red-500">*</span>
              </label>
              <select
                value={form.teacherId}
                onChange={(e) =>
                  setForm((p) => ({ ...p, teacherId: e.target.value }))
                }
                required
                className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="">-- Pilih Guru --</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.nip})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Kelas <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.classId}
                  onChange={(e) => {
                    const clsId = e.target.value;
                    const clsObj = classes.find((c) => c.id === clsId);
                    setForm((p) => ({
                      ...p,
                      classId: clsId,
                      room: clsObj?.room || p.room,
                    }));
                  }}
                  required
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="">-- Pilih Kelas --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Mata Pelajaran <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.subjectId}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, subjectId: e.target.value }))
                  }
                  required
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="">-- Pilih Mapel --</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="col-span-2 sm:col-span-1">
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Hari <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.dayName}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      dayName: e.target.value as SchoolDayName,
                    }))
                  }
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-2.5 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  {SCHOOL_DAYS.map((day) => (
                    <option key={day} value={day}>
                      {day}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Jam Mulai <span className="text-red-500">*</span>
                </label>
                <Input
                  type="time"
                  value={form.startTime}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, startTime: e.target.value }))
                  }
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Jam Selesai <span className="text-red-500">*</span>
                </label>
                <Input
                  type="time"
                  value={form.endTime}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, endTime: e.target.value }))
                  }
                  required
                />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Ruang
                </label>
                <Input
                  value={form.room}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, room: e.target.value }))
                  }
                  placeholder="A-101"
                />
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                <OctagonAlertIcon className="mt-0.5 size-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setModalOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-royal-600 text-white hover:bg-royal-700"
              >
                {saving ? (
                  <>
                    <Spinner className="size-4 text-white" />
                    <span>Menyimpan...</span>
                  </>
                ) : editingSchedule ? (
                  "Simpan Perubahan"
                ) : (
                  "Simpan Jadwal Baru"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Konfirmasi Hapus */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {deleteTarget && (
            <>
              <DialogHeader>
                <DialogTitle>Hapus Jadwal Ini?</DialogTitle>
                <DialogDescription>
                  Jadwal <strong>{deleteTarget.className} · {deleteTarget.subjectName}</strong> ({deleteTarget.dayName}, {deleteTarget.startTime}–{deleteTarget.endTime}) akan dihapus dari jadwal mingguan Guru &amp; Siswa.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete()}
                >
                  {deleting ? "Menghapus..." : "Ya, Hapus Jadwal"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
