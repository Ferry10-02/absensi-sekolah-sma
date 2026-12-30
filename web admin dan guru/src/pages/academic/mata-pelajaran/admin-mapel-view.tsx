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
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/contexts";
import {
  OctagonAlertIcon,
  PencilIcon,
  PlusIcon,
  RegenerateIcon,
  SearchIcon,
  TrashBinIcon,
  XIcon,
} from "@/icons";
import {
  createAdminAssignmentApi,
  createAdminSubjectApi,
  deleteAdminAssignmentApi,
  deleteAdminSubjectApi,
  fetchAdminClasses,
  fetchAdminSubjects,
  fetchAdminTeachers,
  updateAdminSubjectApi,
  type AdminClassItem,
  type AdminSubjectItem,
  type AdminTeacherItem,
} from "@/services/admin-academic-api";
import { cn } from "@/utils";
import { useEffect, useMemo, useState } from "react";

interface SubjectFormState {
  code: string;
  name: string;
  category: "Wajib" | "Peminatan" | "Muatan Lokal";
  hoursPerWeek: number;
  kkm: number;
  semester: string;
  description: string;
  assignTeacherId: string;
  assignClassId: string;
}

const EMPTY_FORM: SubjectFormState = {
  code: "",
  name: "",
  category: "Wajib",
  hoursPerWeek: 4,
  kkm: 75,
  semester: "Ganjil 2026/2027",
  description: "",
  assignTeacherId: "",
  assignClassId: "",
};

export function AdminMapelView() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<AdminSubjectItem[]>([]);
  const [teachers, setTeachers] = useState<AdminTeacherItem[]>([]);
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | "Wajib" | "Peminatan" | "Muatan Lokal"
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] =
    useState<AdminSubjectItem | null>(null);
  const [form, setForm] = useState<SubjectFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [assignSubject, setAssignSubject] = useState<AdminSubjectItem | null>(
    null,
  );
  const [assignTeacherId, setAssignTeacherId] = useState("");
  const [assignClassId, setAssignClassId] = useState("");
  const [assigning, setAssigning] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminSubjectItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchAdminSubjects({ limit: 100 }, controller.signal),
      fetchAdminTeachers({ status: "aktif", limit: 100 }, controller.signal),
      fetchAdminClasses({ limit: 100 }, controller.signal),
    ])
      .then(([subjectList, teacherList, classList]) => {
        if (controller.signal.aborted) return;
        setSubjects(subjectList);
        setTeachers(teacherList);
        setClasses(classList.filter((c) => c.isActive));
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar mata pelajaran.",
        );
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setRefreshing(false);
      });

    return () => controller.abort();
  }, [reloadNonce]);

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects.filter((s) => {
      if (categoryFilter !== "ALL" && s.category !== categoryFilter)
        return false;
      if (q) {
        const hay = `${s.code} ${s.name} ${s.category} ${s.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [subjects, categoryFilter, searchQuery]);

  const handleRefresh = () => {
    setRefreshing(true);
    setReloadNonce((n) => n + 1);
  };

  const openCreateModal = () => {
    setEditingSubject(null);
    setFormError(null);
    setForm({
      ...EMPTY_FORM,
      assignTeacherId: teachers[0]?.id ?? "",
      assignClassId: classes[0]?.id ?? "",
    });
    setModalOpen(true);
  };

  const openEditModal = (s: AdminSubjectItem) => {
    setEditingSubject(s);
    setFormError(null);
    setForm({
      code: s.code,
      name: s.name,
      category: s.category,
      hoursPerWeek: s.hoursPerWeek,
      kkm: s.kkm,
      semester: s.semester,
      description: s.description,
      assignTeacherId: "",
      assignClassId: "",
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.code.trim() || !form.name.trim()) {
      setFormError("Kode mapel dan nama mata pelajaran wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      if (editingSubject) {
        await updateAdminSubjectApi(editingSubject.id, {
          code: form.code.trim(),
          name: form.name.trim(),
          category: form.category,
          hoursPerWeek: Number(form.hoursPerWeek) || 2,
          kkm: Number(form.kkm) || 75,
          semester: form.semester.trim(),
          description: form.description.trim(),
        });
        toast({
          title: "Mata pelajaran diperbarui",
          description: `${form.name.trim()} berhasil diperbarui.`,
          variant: "success",
        });
      } else {
        await createAdminSubjectApi({
          code: form.code.trim(),
          name: form.name.trim(),
          category: form.category,
          hoursPerWeek: Number(form.hoursPerWeek) || 2,
          kkm: Number(form.kkm) || 75,
          semester: form.semester.trim(),
          description: form.description.trim(),
          assignTeacherId: form.assignTeacherId || null,
          assignClassId: form.assignClassId || null,
        });
        toast({
          title: "Mata pelajaran ditambahkan",
          description:
            form.assignTeacherId && form.assignClassId
              ? `${form.name.trim()} tersimpan & langsung tampil di portal Web Guru.`
              : `${form.name.trim()} berhasil ditambahkan ke katalog.`,
          variant: "success",
        });
      }
      setModalOpen(false);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan mata pelajaran.",
      );
    } finally {
      setSaving(false);
    }
  };

  const openAssignModal = (s: AdminSubjectItem) => {
    setAssignSubject(s);
    setAssignTeacherId(teachers[0]?.id ?? "");
    setAssignClassId(classes[0]?.id ?? "");
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignSubject || !assignTeacherId || !assignClassId) return;
    setAssigning(true);
    try {
      await createAdminAssignmentApi({
        teacherId: assignTeacherId,
        classId: assignClassId,
        subjectId: assignSubject.id,
      });
      toast({
        title: "Mapel ditugaskan ke guru",
        description: `${assignSubject.name} langsung muncul pada Mata Pelajaran & Sesi Absensi Web Guru.`,
        variant: "success",
      });
      setAssignSubject(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      toast({
        title: "Gagal menugaskan mapel",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setAssigning(false);
    }
  };

  const handleRemoveAssignment = async (assignmentId: string, label: string) => {
    try {
      await deleteAdminAssignmentApi(assignmentId);
      toast({
        title: "Penugasan dilepas",
        description: `${label} berhasil dilepas.`,
        variant: "info",
      });
      setReloadNonce((n) => n + 1);
    } catch (err) {
      toast({
        title: "Gagal melepas penugasan",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteAdminSubjectApi(deleteTarget.id);
      toast({
        title: "Mata pelajaran diproses",
        description: res.message,
        variant: "success",
      });
      setDeleteTarget(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      toast({
        title: "Gagal menghapus mata pelajaran",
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
        title="Mata Pelajaran Admin | SIPSI Absensi"
        description="Kelola katalog mata pelajaran dan hubungkan langsung ke guru & kelas."
      />
      <PageBreadcrumb pageTitle="Mata Pelajaran" />

      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Katalog Mata Pelajaran
              </h1>
              <Badge variant="light" color="success" size="sm">
                Live Database
              </Badge>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Tambah mata pelajaran dan tugaskan guru + kelas agar langsung tampil di Portal Web Guru.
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
              <span>Tambah Mapel</span>
            </Button>
          </div>
        </div>

        {error && (
          <ErrorStateCard
            title="Gagal memuat mata pelajaran"
            description={error}
            onRetry={handleRefresh}
          />
        )}

        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
                Daftar Mata Pelajaran ({filteredSubjects.length})
              </CardTitle>
              <CardDescription>
                Mapel yang ditugaskan ke guru langsung dapat dipilih saat membuat sesi absensi.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(["ALL", "Wajib", "Peminatan", "Muatan Lokal"] as const).map(
                  (cat) => (
                    <Button
                      key={cat}
                      type="button"
                      size="xs"
                      variant={categoryFilter === cat ? "default" : "outline"}
                      onClick={() => setCategoryFilter(cat)}
                      className={cn(
                        categoryFilter === cat &&
                          "bg-royal-600 text-white hover:bg-royal-700",
                      )}
                    >
                      {cat === "ALL" ? "Semua" : cat}
                    </Button>
                  ),
                )}
              </div>
              <div className="relative w-full sm:w-52">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kode / mapel..."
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
            ) : filteredSubjects.length === 0 ? (
              <EmptyStateCard
                title="Mata pelajaran tidak ditemukan"
                description="Tambahkan mata pelajaran baru untuk kurikulum sekolah."
                action={
                  <Button
                    type="button"
                    size="sm"
                    onClick={openCreateModal}
                    className="bg-royal-600 text-white hover:bg-royal-700"
                  >
                    Tambah Mata Pelajaran
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {filteredSubjects.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-2xl border border-gray-200/85 bg-white p-4 dark:border-gray-800 dark:bg-white/2"
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-navy-900 dark:text-white">
                            {s.name}
                          </span>
                          <Badge variant="light" color="primary" size="sm">
                            {s.code}
                          </Badge>
                          <Badge variant="light" color="info" size="sm">
                            {s.category}
                          </Badge>
                          <Badge variant="light" color="gray" size="sm">
                            {s.hoursPerWeek} JP/mg · KKM {s.kkm}
                          </Badge>
                        </div>
                        {s.description && (
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {s.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                            Diampu oleh:
                          </span>
                          {s.assignments.length === 0 ? (
                            <span className="text-xs text-amber-600 dark:text-amber-400">
                              Belum ditugaskan ke guru
                            </span>
                          ) : (
                            s.assignments.map((a) => (
                              <span
                                key={a.assignmentId}
                                className="inline-flex items-center gap-1 rounded-full border border-royal-200 bg-royal-50/70 px-2.5 py-0.5 text-[11.5px] font-medium text-royal-800 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-200"
                              >
                                {a.teacherName} ({a.className})
                                <button
                                  type="button"
                                  title="Lepas penugasan"
                                  onClick={() =>
                                    void handleRemoveAssignment(
                                      a.assignmentId,
                                      `${a.teacherName} - ${a.className}`,
                                    )
                                  }
                                  className="ml-0.5 rounded-full p-0.5 hover:bg-royal-200/60"
                                >
                                  <XIcon className="size-3" />
                                </button>
                              </span>
                            ))
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 self-end lg:self-start">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => openAssignModal(s)}
                          className="gap-1 border-royal-200 text-royal-700 hover:bg-royal-50 dark:border-brand-500/30 dark:text-brand-300"
                        >
                          <PlusIcon className="size-3.5" />
                          <span>Tugaskan Guru</span>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => openEditModal(s)}
                          className="gap-1"
                        >
                          <PencilIcon className="size-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => setDeleteTarget(s)}
                          className="gap-1 border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400"
                        >
                          <TrashBinIcon className="size-3.5" />
                          <span>Hapus</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Tambah / Edit Mapel */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingSubject
                ? "Edit Mata Pelajaran"
                : "Tambah Mata Pelajaran Baru"}
            </DialogTitle>
            <DialogDescription>
              Mata pelajaran yang ditugaskan ke guru akan langsung muncul di portal Web Guru.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Kode Mapel <span className="text-red-500">*</span>
                </label>
                <Input
                  value={form.code}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, code: e.target.value }))
                  }
                  placeholder="Contoh: FIS-10"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Kategori
                </label>
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      category: e.target.value as
                        | "Wajib"
                        | "Peminatan"
                        | "Muatan Lokal",
                    }))
                  }
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="Wajib">Wajib</option>
                  <option value="Peminatan">Peminatan</option>
                  <option value="Muatan Lokal">Muatan Lokal</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Nama Mata Pelajaran <span className="text-red-500">*</span>
              </label>
              <Input
                value={form.name}
                onChange={(e) =>
                  setForm((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Contoh: Fisika Terapan"
                required
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Jam/Minggu
                </label>
                <Input
                  type="number"
                  min={1}
                  max={24}
                  value={form.hoursPerWeek}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      hoursPerWeek: Number(e.target.value),
                    }))
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  KKM
                </label>
                <Input
                  type="number"
                  min={50}
                  max={100}
                  value={form.kkm}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, kkm: Number(e.target.value) }))
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Semester
                </label>
                <Input
                  value={form.semester}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, semester: e.target.value }))
                  }
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Deskripsi Singkat (Opsional)
              </label>
              <Textarea
                rows={2}
                value={form.description}
                onChange={(e) =>
                  setForm((p) => ({ ...p, description: e.target.value }))
                }
                placeholder="Ringkasan materi kurikulum..."
              />
            </div>

            {!editingSubject && (
              <div className="space-y-2.5 rounded-xl border border-royal-100 bg-royal-50/50 p-3.5 dark:border-brand-500/20 dark:bg-brand-500/10">
                <p className="text-xs font-semibold text-navy-900 dark:text-white">
                  Langsung Tugaskan ke Portal Web Guru (Opsional)
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <select
                    value={form.assignTeacherId}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, assignTeacherId: e.target.value }))
                    }
                    className="h-9.5 w-full rounded-[10px] border border-gray-300 bg-white px-2.5 text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  >
                    <option value="">-- Pilih Guru --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={form.assignClassId}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, assignClassId: e.target.value }))
                    }
                    className="h-9.5 w-full rounded-[10px] border border-gray-300 bg-white px-2.5 text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  >
                    <option value="">-- Pilih Kelas --</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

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
                ) : editingSubject ? (
                  "Simpan Perubahan"
                ) : (
                  "Simpan Mapel Baru"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Tugaskan Guru */}
      <Dialog
        open={Boolean(assignSubject)}
        onOpenChange={(open) => {
          if (!open && !assigning) setAssignSubject(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {assignSubject && (
            <>
              <DialogHeader>
                <DialogTitle>Tugaskan Guru untuk {assignSubject.name}</DialogTitle>
                <DialogDescription>
                  Guru yang dipilih akan langsung melihat mata pelajaran ini di portal Web Guru.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAssignSubmit} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Guru Pengampu <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={assignTeacherId}
                    onChange={(e) => setAssignTeacherId(e.target.value)}
                    required
                    className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  >
                    <option value="">-- Pilih Guru --</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Kelas <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={assignClassId}
                    onChange={(e) => setAssignClassId(e.target.value)}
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
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={assigning}
                    onClick={() => setAssignSubject(null)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    disabled={assigning || !assignTeacherId || !assignClassId}
                    className="bg-royal-600 text-white hover:bg-royal-700"
                  >
                    {assigning ? "Menyimpan..." : "Simpan Penugasan"}
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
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
                <DialogTitle>Hapus Mapel {deleteTarget.name}?</DialogTitle>
                <DialogDescription>
                  Jika mapel sudah dipakai di sesi absensi, statusnya akan dinonaktifkan agar laporan tetap aman.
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
                  {deleting ? "Memproses..." : "Ya, Hapus Mapel"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
