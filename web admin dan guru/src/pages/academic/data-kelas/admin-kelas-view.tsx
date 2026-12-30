import {
  EmptyStateCard,
  ErrorStateCard,
  StatCardSkeleton,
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
  CheckCircleIcon,
  OctagonAlertIcon,
  PencilIcon,
  PlusIcon,
  RegenerateIcon,
  SearchIcon,
  TableIcon,
  TrashBinIcon,
  UsersIcon,
  XIcon,
} from "@/icons";
import {
  createAdminAssignmentApi,
  createAdminClassApi,
  deleteAdminAssignmentApi,
  deleteAdminClassApi,
  fetchAdminClasses,
  fetchAdminSubjects,
  fetchAdminTeachers,
  updateAdminClassApi,
  type AdminClassItem,
  type AdminSubjectItem,
  type AdminTeacherItem,
} from "@/services/admin-academic-api";
import { cn, formatIndonesianNumber } from "@/utils";
import { useEffect, useMemo, useState } from "react";

interface ClassFormState {
  code: string;
  name: string;
  grade: "X" | "XI" | "XII";
  major: string;
  room: string;
  academicYear: string;
  homeroomTeacherId: string;
  assignTeacherId: string;
  assignSubjectId: string;
}

const EMPTY_FORM: ClassFormState = {
  code: "",
  name: "",
  grade: "X",
  major: "MIPA",
  room: "",
  academicYear: "2026/2027",
  homeroomTeacherId: "",
  assignTeacherId: "",
  assignSubjectId: "",
};

export function AdminKelasView() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [teachers, setTeachers] = useState<AdminTeacherItem[]>([]);
  const [subjects, setSubjects] = useState<AdminSubjectItem[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [gradeFilter, setGradeFilter] = useState<"ALL" | "X" | "XI" | "XII">(
    "ALL",
  );
  const [searchQuery, setSearchQuery] = useState("");

  // Modal Tambah/Edit Kelas
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<AdminClassItem | null>(null);
  const [form, setForm] = useState<ClassFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal Tugaskan Guru ke Kelas
  const [assignTargetClass, setAssignTargetClass] =
    useState<AdminClassItem | null>(null);
  const [assignTeacherId, setAssignTeacherId] = useState("");
  const [assignSubjectId, setAssignSubjectId] = useState("");
  const [assigning, setAssigning] = useState(false);

  // Konfirmasi Hapus
  const [deleteTarget, setDeleteTarget] = useState<AdminClassItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchAdminClasses({ limit: 100 }, controller.signal),
      fetchAdminTeachers({ status: "aktif", limit: 100 }, controller.signal),
      fetchAdminSubjects({ limit: 100 }, controller.signal),
    ])
      .then(([clsList, teacherList, subjectList]) => {
        if (controller.signal.aborted) return;
        setClasses(clsList);
        setTeachers(teacherList);
        setSubjects(subjectList.filter((s) => s.isActive));
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat data kelas.",
        );
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setRefreshing(false);
      });

    return () => controller.abort();
  }, [reloadNonce]);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classes.filter((cls) => {
      if (gradeFilter !== "ALL" && cls.grade !== gradeFilter) return false;
      if (q) {
        const hay =
          `${cls.name} ${cls.code} ${cls.major} ${cls.room} ${cls.homeroomTeacher}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [classes, gradeFilter, searchQuery]);

  const totalStudents = useMemo(
    () => classes.reduce((sum, c) => sum + c.studentCount, 0),
    [classes],
  );
  const totalAssignments = useMemo(
    () => classes.reduce((sum, c) => sum + c.assignments.length, 0),
    [classes],
  );

  const handleRefresh = () => {
    setRefreshing(true);
    setReloadNonce((n) => n + 1);
  };

  const openCreateModal = () => {
    setEditingClass(null);
    setFormError(null);
    setForm({
      ...EMPTY_FORM,
      homeroomTeacherId: teachers[0]?.id ?? "",
      assignTeacherId: teachers[0]?.id ?? "",
      assignSubjectId: subjects[0]?.id ?? "",
    });
    setModalOpen(true);
  };

  const openEditModal = (cls: AdminClassItem) => {
    setEditingClass(cls);
    setFormError(null);
    setForm({
      code: cls.code,
      name: cls.name,
      grade: cls.grade,
      major: cls.major,
      room: cls.room,
      academicYear: cls.academicYear,
      homeroomTeacherId: cls.homeroomTeacherId ?? "",
      assignTeacherId: "",
      assignSubjectId: "",
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.code.trim() || !form.name.trim()) {
      setFormError("Kode kelas dan nama kelas wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      if (editingClass) {
        await updateAdminClassApi(editingClass.id, {
          code: form.code.trim(),
          name: form.name.trim(),
          grade: form.grade,
          major: form.major.trim() || "MIPA",
          room: form.room.trim(),
          academicYear: form.academicYear.trim() || "2026/2027",
          homeroomTeacherId: form.homeroomTeacherId || null,
        });
        toast({
          title: "Data kelas diperbarui",
          description: `Kelas ${form.name.trim()} berhasil diperbarui di database.`,
          variant: "success",
        });
      } else {
        await createAdminClassApi({
          code: form.code.trim(),
          name: form.name.trim(),
          grade: form.grade,
          major: form.major.trim() || "MIPA",
          room: form.room.trim(),
          academicYear: form.academicYear.trim() || "2026/2027",
          homeroomTeacherId: form.homeroomTeacherId || null,
          assignTeacherId: form.assignTeacherId || null,
          assignSubjectId: form.assignSubjectId || null,
        });
        toast({
          title: "Kelas baru ditambahkan",
          description:
            form.assignTeacherId && form.assignSubjectId
              ? `Kelas ${form.name.trim()} tersimpan dan langsung terhubung ke portal Web Guru.`
              : `Kelas ${form.name.trim()} berhasil disimpan.`,
          variant: "success",
        });
      }
      setModalOpen(false);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan data kelas.",
      );
    } finally {
      setSaving(false);
    }
  };

  const openAssignModal = (cls: AdminClassItem) => {
    setAssignTargetClass(cls);
    setAssignTeacherId(teachers[0]?.id ?? "");
    setAssignSubjectId(subjects[0]?.id ?? "");
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTargetClass || !assignTeacherId || !assignSubjectId) return;
    setAssigning(true);
    try {
      await createAdminAssignmentApi({
        teacherId: assignTeacherId,
        classId: assignTargetClass.id,
        subjectId: assignSubjectId,
        academicYear: assignTargetClass.academicYear,
      });
      toast({
        title: "Guru ditugaskan ke kelas",
        description: `Kelas ${assignTargetClass.name} sekarang langsung muncul di portal Web Guru tersebut.`,
        variant: "success",
      });
      setAssignTargetClass(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      toast({
        title: "Gagal menugaskan guru",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setAssigning(false);
    }
  };

  const handleRemoveAssignment = async (
    assignmentId: string,
    label: string,
  ) => {
    try {
      await deleteAdminAssignmentApi(assignmentId);
      toast({
        title: "Penugasan dilepas",
        description: `${label} dilepas dari kelas ini.`,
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
      const res = await deleteAdminClassApi(deleteTarget.id);
      toast({
        title: "Kelas diproses",
        description: res.message,
        variant: "success",
      });
      setDeleteTarget(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      toast({
        title: "Gagal menghapus kelas",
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
        title="Data Kelas Admin | SIPSI Absensi"
        description="Kelola data kelas, wali kelas, dan penugasan guru pengampu yang langsung tersinkron ke portal Web Guru."
      />
      <PageBreadcrumb pageTitle="Data Kelas" />

      <div className="space-y-6">
        {/* Header Modul */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Manajemen Data Kelas &amp; Penugasan Guru
              </h1>
              <Badge variant="light" color="success" size="sm">
                Live Database
              </Badge>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Tambah kelas baru dan tugaskan guru pengampu — data langsung muncul di portal Web Guru &amp; aplikasi Mobile Siswa.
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
              <span>Tambah Kelas</span>
            </Button>
          </div>
        </div>

        {/* Kartu Ringkasan */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Total Rombel
                </span>
                <TableIcon className="size-5 text-royal-600 dark:text-brand-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(classes.length)} Kelas
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Aktif: {classes.filter((c) => c.isActive).length} rombongan belajar
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Total Siswa Terdaftar
                </span>
                <UsersIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(totalStudents)} Siswa
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Tersebar di seluruh kelas aktif
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Penugasan ke Guru
                </span>
                <CheckCircleIcon className="size-5 text-royal-600 dark:text-brand-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(totalAssignments)} Penugasan
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Langsung tampil pada Sesi &amp; Data Kelas Guru
              </p>
            </div>
          </div>
        )}

        {error && (
          <ErrorStateCard
            title="Gagal memuat data kelas"
            description={error}
            onRetry={handleRefresh}
          />
        )}

        {/* Daftar Kelas */}
        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
                Daftar Rombongan Belajar
              </CardTitle>
              <CardDescription>
                Gunakan tombol "+ Tugaskan Guru" pada tiap kelas agar guru langsung dapat membuka sesi absensi di kelas tersebut.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                {(["ALL", "X", "XI", "XII"] as const).map((g) => (
                  <Button
                    key={g}
                    type="button"
                    size="xs"
                    variant={gradeFilter === g ? "default" : "outline"}
                    onClick={() => setGradeFilter(g)}
                    className={cn(
                      gradeFilter === g &&
                        "bg-royal-600 text-white hover:bg-royal-700",
                    )}
                  >
                    {g === "ALL" ? "Semua" : `Kelas ${g}`}
                  </Button>
                ))}
              </div>
              <div className="relative w-full sm:w-56">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kelas / wali kelas..."
                  className="h-8.5 ps-9 text-xs"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
            ) : filteredClasses.length === 0 ? (
              <EmptyStateCard
                title="Belum ada data kelas"
                description="Klik Tambah Kelas untuk membuat rombongan belajar baru dan menghubungkannya ke portal Guru."
                action={
                  <Button
                    type="button"
                    size="sm"
                    onClick={openCreateModal}
                    className="bg-royal-600 text-white hover:bg-royal-700"
                  >
                    Tambah Kelas Pertama
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {filteredClasses.map((cls) => (
                  <div
                    key={cls.id}
                    className="rounded-2xl border border-gray-200/85 bg-white p-4 transition-colors hover:border-royal-200 dark:border-gray-800 dark:bg-white/2"
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-navy-900 dark:text-white">
                            {cls.name}
                          </span>
                          <Badge variant="light" color="primary" size="sm">
                            {cls.code}
                          </Badge>
                          <Badge variant="light" color="gray" size="sm">
                            Tingkat {cls.grade} · {cls.major}
                          </Badge>
                          <Badge
                            variant="light"
                            color={cls.isActive ? "success" : "error"}
                            size="sm"
                          >
                            {cls.isActive ? "Aktif" : "Nonaktif"}
                          </Badge>
                        </div>

                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Ruang: <strong>{cls.room || "-"}</strong> · Wali Kelas:{" "}
                          <strong>{cls.homeroomTeacher}</strong> · Tahun Ajaran:{" "}
                          <strong>{cls.academicYear}</strong> · Jumlah Siswa:{" "}
                          <strong>{cls.studentCount} siswa</strong>
                        </p>

                        {/* Penugasan Guru di Kelas ini */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                            Guru Pengampu:
                          </span>
                          {cls.assignments.length === 0 ? (
                            <span className="text-xs text-amber-600 dark:text-amber-400">
                              Belum ada guru ditugaskan
                            </span>
                          ) : (
                            cls.assignments.map((a) => (
                              <span
                                key={a.assignmentId}
                                className="inline-flex items-center gap-1 rounded-full border border-royal-200 bg-royal-50/70 px-2.5 py-0.5 text-[11.5px] font-medium text-royal-800 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-200"
                              >
                                {a.teacherName} ({a.subjectCode})
                                <button
                                  type="button"
                                  title="Lepas penugasan ini"
                                  onClick={() =>
                                    void handleRemoveAssignment(
                                      a.assignmentId,
                                      `${a.teacherName} - ${a.subjectName}`,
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
                          onClick={() => openAssignModal(cls)}
                          className="gap-1 border-royal-200 text-royal-700 hover:bg-royal-50 dark:border-brand-500/30 dark:text-brand-300"
                        >
                          <PlusIcon className="size-3.5" />
                          <span>Tugaskan Guru</span>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => openEditModal(cls)}
                          className="gap-1"
                        >
                          <PencilIcon className="size-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => setDeleteTarget(cls)}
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

      {/* Modal Tambah / Edit Kelas */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingClass ? "Edit Data Kelas" : "Tambah Kelas Baru"}
            </DialogTitle>
            <DialogDescription>
              {editingClass
                ? "Perbarui informasi kelas. Perubahan otomatis tersinkron ke portal Guru & Siswa."
                : "Buat rombongan belajar baru dan langsung tugaskan ke Guru Pengampu agar muncul di Web Guru."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Kode Kelas <span className="text-red-500">*</span>
                </label>
                <Input
                  value={form.code}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, code: e.target.value }))
                  }
                  placeholder="Contoh: X-IPA-2"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Nama Kelas <span className="text-red-500">*</span>
                </label>
                <Input
                  value={form.name}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Contoh: X IPA 2"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Tingkat <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.grade}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      grade: e.target.value as "X" | "XI" | "XII",
                    }))
                  }
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="X">Kelas X</option>
                  <option value="XI">Kelas XI</option>
                  <option value="XII">Kelas XII</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Jurusan
                </label>
                <Input
                  value={form.major}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, major: e.target.value }))
                  }
                  placeholder="MIPA / IPS"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Ruang
                </label>
                <Input
                  value={form.room}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, room: e.target.value }))
                  }
                  placeholder="Ruang A-102"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Tahun Ajaran
                </label>
                <Input
                  value={form.academicYear}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, academicYear: e.target.value }))
                  }
                  placeholder="2026/2027"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Wali Kelas
                </label>
                <select
                  value={form.homeroomTeacherId}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, homeroomTeacherId: e.target.value }))
                  }
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="">-- Belum ditentukan --</option>
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!editingClass && (
              <div className="space-y-3 rounded-xl border border-royal-100 bg-royal-50/50 p-3.5 dark:border-brand-500/20 dark:bg-brand-500/10">
                <div>
                  <p className="text-xs font-semibold text-navy-900 dark:text-white">
                    Sinkron Langsung ke Portal Web Guru (Opsional)
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Pilih Guru Pengampu &amp; Mata Pelajaran agar kelas baru ini langsung muncul di Dashboard &amp; Sesi Absensi Guru.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-gray-300">
                      Guru Pengampu
                    </label>
                    <select
                      value={form.assignTeacherId}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          assignTeacherId: e.target.value,
                        }))
                      }
                      className="h-9.5 w-full rounded-[10px] border border-gray-300 bg-white px-2.5 text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                    >
                      <option value="">-- Tidak ditugaskan sekarang --</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-gray-300">
                      Mata Pelajaran
                    </label>
                    <select
                      value={form.assignSubjectId}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          assignSubjectId: e.target.value,
                        }))
                      }
                      className="h-9.5 w-full rounded-[10px] border border-gray-300 bg-white px-2.5 text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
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
                ) : editingClass ? (
                  "Simpan Perubahan"
                ) : (
                  "Simpan Kelas Baru"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Tugaskan Guru ke Kelas */}
      <Dialog
        open={Boolean(assignTargetClass)}
        onOpenChange={(open) => {
          if (!open && !assigning) setAssignTargetClass(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {assignTargetClass && (
            <>
              <DialogHeader>
                <DialogTitle>Tugaskan Guru ke {assignTargetClass.name}</DialogTitle>
                <DialogDescription>
                  Guru yang ditugaskan akan langsung melihat kelas{" "}
                  <strong>{assignTargetClass.name}</strong> di Dashboard Guru, Data Kelas, Data Siswa, dan Sesi Absensi.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleAssignSubmit} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Pilih Guru <span className="text-red-500">*</span>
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
                        {t.name} ({t.nip})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Mata Pelajaran Diampu <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={assignSubjectId}
                    onChange={(e) => setAssignSubjectId(e.target.value)}
                    required
                    className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  >
                    <option value="">-- Pilih Mata Pelajaran --</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} · {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={assigning}
                    onClick={() => setAssignTargetClass(null)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    disabled={assigning || !assignTeacherId || !assignSubjectId}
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

      {/* Modal Konfirmasi Hapus */}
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
                <DialogTitle>Hapus Kelas {deleteTarget.name}?</DialogTitle>
                <DialogDescription>
                  Jika kelas ini masih memiliki siswa atau riwayat sesi absensi, status kelas akan dinonaktifkan (arsip) agar laporan tidak rusak.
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
                  {deleting ? "Memproses..." : "Ya, Hapus Kelas"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
