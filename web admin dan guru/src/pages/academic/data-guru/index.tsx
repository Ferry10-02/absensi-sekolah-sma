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
  KeyIcon,
  OctagonAlertIcon,
  PencilIcon,
  PlusIcon,
  RegenerateIcon,
  SearchIcon,
  TrashBinIcon,
  UserCircleIcon,
  XIcon,
} from "@/icons";
import {
  createAdminAssignmentApi,
  createAdminTeacherApi,
  deleteAdminAssignmentApi,
  deleteAdminTeacherApi,
  fetchAdminClasses,
  fetchAdminSubjects,
  fetchAdminTeachers,
  resetAdminTeacherPasswordApi,
  updateAdminTeacherApi,
  type AdminClassItem,
  type AdminSubjectItem,
  type AdminTeacherItem,
} from "@/services/admin-academic-api";
import { cn, formatIndonesianNumber } from "@/utils";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";

interface TeacherFormState {
  fullName: string;
  email: string;
  password: string;
  nip: string;
  title: string;
  department: string;
  phone: string;
  status: "aktif" | "nonaktif";
  assignClassId: string;
  assignSubjectId: string;
}

const EMPTY_FORM: TeacherFormState = {
  fullName: "",
  email: "",
  password: "Password123",
  nip: "",
  title: "Guru Mata Pelajaran",
  department: "MIPA",
  phone: "",
  status: "aktif",
  assignClassId: "",
  assignSubjectId: "",
};

export default function DataGuruPage() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [teachers, setTeachers] = useState<AdminTeacherItem[]>([]);
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [subjects, setSubjects] = useState<AdminSubjectItem[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [statusFilter, setStatusFilter] = useState<"ALL" | "aktif" | "nonaktif">(
    "ALL",
  );
  const [searchQuery, setSearchQuery] = useState(
    () => searchParams.get("q") ?? "",
  );

  // Modal Reset Sandi Guru
  const [resetTarget, setResetTarget] = useState<AdminTeacherItem | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("Password123");
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    const q = searchParams.get("q");
    if (q !== null) setSearchQuery(q);
  }, [searchParams]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<AdminTeacherItem | null>(
    null,
  );
  const [form, setForm] = useState<TeacherFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal Tambah Penugasan Kelas & Mapel ke Guru
  const [assignTeacher, setAssignTeacher] = useState<AdminTeacherItem | null>(
    null,
  );
  const [assignClassId, setAssignClassId] = useState("");
  const [assignSubjectId, setAssignSubjectId] = useState("");
  const [assigning, setAssigning] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminTeacherItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchAdminTeachers({ limit: 100 }, controller.signal),
      fetchAdminClasses({ limit: 100 }, controller.signal),
      fetchAdminSubjects({ limit: 100 }, controller.signal),
    ])
      .then(([teacherList, classList, subjectList]) => {
        if (controller.signal.aborted) return;
        setTeachers(teacherList);
        setClasses(classList.filter((c) => c.isActive));
        setSubjects(subjectList.filter((s) => s.isActive));
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat data guru.",
        );
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setRefreshing(false);
      });

    return () => controller.abort();
  }, [reloadNonce]);

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teachers.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (q) {
        const hay =
          `${t.name} ${t.email} ${t.nip} ${t.department} ${t.title}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [teachers, statusFilter, searchQuery]);

  const handleRefresh = () => {
    setRefreshing(true);
    setReloadNonce((n) => n + 1);
  };

  const openCreateModal = () => {
    setEditingTeacher(null);
    setFormError(null);
    setForm({
      ...EMPTY_FORM,
      assignClassId: classes[0]?.id ?? "",
      assignSubjectId: subjects[0]?.id ?? "",
    });
    setModalOpen(true);
  };

  const openEditModal = (t: AdminTeacherItem) => {
    setEditingTeacher(t);
    setFormError(null);
    setForm({
      fullName: t.name,
      email: t.email,
      password: "",
      nip: t.nip,
      title: t.title,
      department: t.department,
      phone: t.phone,
      status: t.status,
      assignClassId: "",
      assignSubjectId: "",
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.fullName.trim() || !form.nip.trim()) {
      setFormError("Nama lengkap dan NIP guru wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      if (editingTeacher) {
        await updateAdminTeacherApi(editingTeacher.id, {
          fullName: form.fullName.trim(),
          nip: form.nip.trim(),
          title: form.title.trim(),
          department: form.department.trim(),
          phone: form.phone.trim(),
          status: form.status,
        });
        toast({
          title: "Data guru diperbarui",
          description: `${form.fullName.trim()} berhasil diperbarui.`,
          variant: "success",
        });
      } else {
        if (!form.email.trim() || form.password.length < 8) {
          setFormError(
            "Email dan kata sandi awal (min. 8 karakter, huruf & angka) wajib diisi.",
          );
          setSaving(false);
          return;
        }
        await createAdminTeacherApi({
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          password: form.password,
          nip: form.nip.trim(),
          title: form.title.trim() || "Guru Mata Pelajaran",
          department: form.department.trim() || "Umum",
          phone: form.phone.trim(),
          assignClassId: form.assignClassId || null,
          assignSubjectId: form.assignSubjectId || null,
        });
        toast({
          title: "Akun guru baru berhasil dibuat",
          description: `${form.fullName.trim()} langsung bisa login ke Portal Web Guru.`,
          variant: "success",
        });
      }
      setModalOpen(false);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan data guru.",
      );
    } finally {
      setSaving(false);
    }
  };

  const openAssignModal = (t: AdminTeacherItem) => {
    setAssignTeacher(t);
    setAssignClassId(classes[0]?.id ?? "");
    setAssignSubjectId(subjects[0]?.id ?? "");
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTeacher || !assignClassId || !assignSubjectId) return;
    setAssigning(true);
    try {
      await createAdminAssignmentApi({
        teacherId: assignTeacher.id,
        classId: assignClassId,
        subjectId: assignSubjectId,
      });
      toast({
        title: "Penugasan ditambahkan",
        description: `Kelas & mapel langsung muncul di portal Web Guru ${assignTeacher.name}.`,
        variant: "success",
      });
      setAssignTeacher(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      toast({
        title: "Gagal menambah penugasan",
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
        description: `Penugasan ${label} berhasil dilepas.`,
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
      const res = await deleteAdminTeacherApi(deleteTarget.id);
      toast({
        title: "Data guru diproses",
        description: res.message,
        variant: "success",
      });
      setDeleteTarget(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      toast({
        title: "Gagal menghapus guru",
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
        title="Data Guru Admin | SIPSI Absensi"
        description="Kelola data guru, akun portal Web Guru, dan penugasan kelas serta mata pelajaran."
      />
      <PageBreadcrumb pageTitle="Data Guru" />

      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Manajemen Data Guru &amp; Penugasan
              </h1>
              <Badge variant="light" color="success" size="sm">
                Live Database
              </Badge>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Tambah akun guru baru dan atur kelas/mapel yang diampu — perubahan langsung aktif pada Portal Web Guru.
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
              <span>Tambah Guru</span>
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Total Guru
                </span>
                <UserCircleIcon className="size-5 text-royal-600 dark:text-brand-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(teachers.length)} Guru
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Aktif: {teachers.filter((t) => t.status === "aktif").length} guru
              </p>
            </div>
            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Total Penugasan Aktif
                </span>
                <CheckCircleIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(
                  teachers.reduce((sum, t) => sum + t.assignments.length, 0),
                )}{" "}
                Kelas–Mapel
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Tersinkron langsung ke Dashboard &amp; Sesi Absensi Guru
              </p>
            </div>
          </div>
        )}

        {error && (
          <ErrorStateCard
            title="Gagal memuat data guru"
            description={error}
            onRetry={handleRefresh}
          />
        )}

        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
                Direktori Guru &amp; Kelas Diampu
              </CardTitle>
              <CardDescription>
                Klik "+ Tugaskan Kelas" pada baris guru untuk menambahkan kelas &amp; mata pelajaran baru langsung ke portalnya.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                {(["ALL", "aktif", "nonaktif"] as const).map((st) => (
                  <Button
                    key={st}
                    type="button"
                    size="xs"
                    variant={statusFilter === st ? "default" : "outline"}
                    onClick={() => setStatusFilter(st)}
                    className={cn(
                      statusFilter === st &&
                        "bg-royal-600 text-white hover:bg-royal-700",
                    )}
                  >
                    {st === "ALL" ? "Semua" : st === "aktif" ? "Aktif" : "Nonaktif"}
                  </Button>
                ))}
              </div>
              <div className="relative w-full sm:w-56">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama / NIP / email..."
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
            ) : filteredTeachers.length === 0 ? (
              <EmptyStateCard
                title="Data guru tidak ditemukan"
                description="Tambahkan guru baru untuk memberikan akses ke Portal Web Guru."
                action={
                  <Button
                    type="button"
                    size="sm"
                    onClick={openCreateModal}
                    className="bg-royal-600 text-white hover:bg-royal-700"
                  >
                    Tambah Guru Baru
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3">
                {filteredTeachers.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-2xl border border-gray-200/85 bg-white p-4 dark:border-gray-800 dark:bg-white/2"
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold text-navy-900 dark:text-white">
                            {t.name}
                          </span>
                          <Badge
                            variant="light"
                            color={t.status === "aktif" ? "success" : "error"}
                            size="sm"
                          >
                            {t.status === "aktif" ? "Aktif" : "Nonaktif"}
                          </Badge>
                          <Badge variant="light" color="gray" size="sm">
                            {t.department || "Umum"}
                          </Badge>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          NIP: <strong>{t.nip}</strong> · Email:{" "}
                          <strong>{t.email}</strong> · {t.title}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                            Mengajar:
                          </span>
                          {t.assignments.length === 0 ? (
                            <span className="text-xs text-amber-600 dark:text-amber-400">
                              Belum ada penugasan kelas
                            </span>
                          ) : (
                            t.assignments.map((a) => (
                              <span
                                key={a.assignmentId}
                                className="inline-flex items-center gap-1 rounded-full border border-royal-200 bg-royal-50/70 px-2.5 py-0.5 text-[11.5px] font-medium text-royal-800 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-200"
                              >
                                {a.className} · {a.subjectName}
                                <button
                                  type="button"
                                  title="Lepas penugasan ini"
                                  onClick={() =>
                                    void handleRemoveAssignment(
                                      a.assignmentId,
                                      `${a.className} (${a.subjectName})`,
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
                          onClick={() => openAssignModal(t)}
                          className="gap-1 border-royal-200 text-royal-700 hover:bg-royal-50 dark:border-brand-500/30 dark:text-brand-300"
                        >
                          <PlusIcon className="size-3.5" />
                          <span>Tugaskan Kelas</span>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => openEditModal(t)}
                          className="gap-1"
                        >
                          <PencilIcon className="size-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            setResetTarget(t);
                            setResetPasswordValue("Password123");
                          }}
                          className="gap-1 border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-500/30 dark:text-amber-300"
                        >
                          <KeyIcon className="size-3.5" />
                          <span>Reset Sandi</span>
                        </Button>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => setDeleteTarget(t)}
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

      {/* Modal Tambah / Edit Guru */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingTeacher ? "Edit Data Guru" : "Tambah Guru Baru"}
            </DialogTitle>
            <DialogDescription>
              {editingTeacher
                ? "Perbarui informasi profil dan status aktif guru."
                : "Buat akun guru baru (langsung bisa login Web Guru) beserta penugasan kelas awal."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Nama Lengkap &amp; Gelar <span className="text-red-500">*</span>
              </label>
              <Input
                value={form.fullName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, fullName: e.target.value }))
                }
                placeholder="Contoh: Ahmad Fauzi, S.Pd."
                required
              />
            </div>

            {!editingTeacher && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Email Login Web Guru <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, email: e.target.value }))
                    }
                    placeholder="ahmad@sipsi.sch.id"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Password Awal <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="text"
                    value={form.password}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, password: e.target.value }))
                    }
                    placeholder="Min. 8 karakter"
                    required
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  NIP <span className="text-red-500">*</span>
                </label>
                <Input
                  value={form.nip}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, nip: e.target.value }))
                  }
                  placeholder="199001012015011001"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Bidang / Rumpun
                </label>
                <Input
                  value={form.department}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, department: e.target.value }))
                  }
                  placeholder="MIPA / Bahasa / IPS"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Jabatan
                </label>
                <Input
                  value={form.title}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, title: e.target.value }))
                  }
                  placeholder="Guru Mata Pelajaran"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  No. HP
                </label>
                <Input
                  value={form.phone}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, phone: e.target.value }))
                  }
                  placeholder="08xxxxxxxxxx"
                />
              </div>
            </div>

            {!editingTeacher && (
              <div className="space-y-2.5 rounded-xl border border-royal-100 bg-royal-50/50 p-3.5 dark:border-brand-500/20 dark:bg-brand-500/10">
                <p className="text-xs font-semibold text-navy-900 dark:text-white">
                  Penugasan Kelas Awal (Opsional)
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
                  <select
                    value={form.assignSubjectId}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, assignSubjectId: e.target.value }))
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
                ) : editingTeacher ? (
                  "Simpan Perubahan"
                ) : (
                  "Simpan Guru Baru"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Tugaskan Kelas ke Guru */}
      <Dialog
        open={Boolean(assignTeacher)}
        onOpenChange={(open) => {
          if (!open && !assigning) setAssignTeacher(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {assignTeacher && (
            <>
              <DialogHeader>
                <DialogTitle>Tugaskan Kelas ke {assignTeacher.name}</DialogTitle>
                <DialogDescription>
                  Kelas dan mata pelajaran ini akan langsung muncul di portal Web Guru.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAssignSubmit} className="space-y-4">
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
                        {c.name} ({c.room || c.major})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Mata Pelajaran <span className="text-red-500">*</span>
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
                    onClick={() => setAssignTeacher(null)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    disabled={assigning || !assignClassId || !assignSubjectId}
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
                <DialogTitle>Hapus Guru {deleteTarget.name}?</DialogTitle>
                <DialogDescription>
                  Jika guru memiliki riwayat sesi absensi, akun akan dinonaktifkan (arsip) agar laporan tidak rusak.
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
                  {deleting ? "Memproses..." : "Ya, Hapus Guru"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Reset Kata Sandi Guru */}
      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open && !resetting) setResetTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {resetTarget && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  resetPasswordValue.length < 8 ||
                  !/[A-Za-z]/.test(resetPasswordValue) ||
                  !/[0-9]/.test(resetPasswordValue)
                ) {
                  toast({
                    variant: "error",
                    title: "Kata sandi belum memenuhi syarat",
                    description:
                      "Minimal 8 karakter dengan kombinasi huruf dan angka.",
                  });
                  return;
                }
                setResetting(true);
                try {
                  const res = await resetAdminTeacherPasswordApi(
                    resetTarget.id,
                    resetPasswordValue,
                  );
                  toast({
                    variant: "success",
                    title: "Kata Sandi Guru Direset",
                    description: `${res.message} Guru dapat langsung login dengan sandi baru.`,
                  });
                  setResetTarget(null);
                } catch (err) {
                  toast({
                    variant: "error",
                    title: "Gagal Mereset Sandi",
                    description:
                      err instanceof Error
                        ? err.message
                        : "Terjadi kesalahan server.",
                  });
                } finally {
                  setResetting(false);
                }
              }}
              className="space-y-4"
            >
              <DialogHeader>
                <DialogTitle>Reset Kata Sandi Guru</DialogTitle>
                <DialogDescription>
                  Atur ulang kata sandi login untuk{" "}
                  <strong>{resetTarget.name}</strong> ({resetTarget.email}).
                </DialogDescription>
              </DialogHeader>
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Kata Sandi Baru (min. 8 karakter, huruf &amp; angka)
                </label>
                <Input
                  type="text"
                  value={resetPasswordValue}
                  onChange={(e) => setResetPasswordValue(e.target.value)}
                  required
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={resetting}
                  onClick={() => setResetTarget(null)}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={resetting}>
                  {resetting ? "Mereset..." : "Simpan Sandi Baru"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
