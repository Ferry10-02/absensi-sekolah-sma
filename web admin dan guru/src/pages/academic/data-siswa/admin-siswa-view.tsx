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
  UsersIcon,
} from "@/icons";
import {
  createAdminStudentApi,
  deleteAdminStudentApi,
  fetchAdminClasses,
  fetchAdminStudents,
  resetAdminStudentPasswordApi,
  updateAdminStudentApi,
  type AdminClassItem,
  type AdminStudentItem,
} from "@/services/admin-academic-api";
import { cn, formatIndonesianNumber } from "@/utils";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";

interface StudentFormState {
  fullName: string;
  email: string;
  password: string;
  nis: string;
  nisn: string;
  gender: "L" | "P";
  classId: string;
  phone: string;
  address: string;
  parentName: string;
  parentPhone: string;
}

const EMPTY_FORM: StudentFormState = {
  fullName: "",
  email: "",
  password: "Password123",
  nis: "",
  nisn: "",
  gender: "L",
  classId: "",
  phone: "",
  address: "",
  parentName: "",
  parentPhone: "",
};

export function AdminSiswaView() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [students, setStudents] = useState<AdminStudentItem[]>([]);
  const [classes, setClasses] = useState<AdminClassItem[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [classFilter, setClassFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState(
    () => searchParams.get("q") ?? "",
  );

  // Modal Reset Sandi Siswa
  const [resetTarget, setResetTarget] = useState<AdminStudentItem | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("Password123");
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    const q = searchParams.get("q");
    if (q !== null) setSearchQuery(q);
  }, [searchParams]);

  // Modal Tambah / Edit
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] =
    useState<AdminStudentItem | null>(null);
  const [form, setForm] = useState<StudentFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Hapus
  const [deleteTarget, setDeleteTarget] = useState<AdminStudentItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchAdminStudents({ limit: 100 }, controller.signal),
      fetchAdminClasses({ limit: 100 }, controller.signal),
    ])
      .then(([studentList, classList]) => {
        if (controller.signal.aborted) return;
        setStudents(studentList);
        setClasses(classList.filter((c) => c.isActive));
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat data siswa.",
        );
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setRefreshing(false);
      });

    return () => controller.abort();
  }, [reloadNonce]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((st) => {
      if (classFilter !== "ALL" && st.classId !== classFilter) return false;
      if (q) {
        const hay =
          `${st.name} ${st.nis} ${st.nisn} ${st.email} ${st.className}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [students, classFilter, searchQuery]);

  const activeCount = students.filter((s) => s.isActive).length;
  const faceCount = students.filter(
    (s) => s.faceEnrollmentStatus === "terdaftar",
  ).length;

  const handleRefresh = () => {
    setRefreshing(true);
    setReloadNonce((n) => n + 1);
  };

  const openCreateModal = () => {
    setEditingStudent(null);
    setFormError(null);
    setForm({
      ...EMPTY_FORM,
      classId: classes[0]?.id ?? "",
    });
    setModalOpen(true);
  };

  const openEditModal = (st: AdminStudentItem) => {
    setEditingStudent(st);
    setFormError(null);
    setForm({
      fullName: st.name,
      email: st.email,
      password: "",
      nis: st.nis,
      nisn: st.nisn,
      gender: st.gender,
      classId: st.classId,
      phone: st.phone,
      address: st.address,
      parentName: st.parentName,
      parentPhone: st.parentPhone,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.fullName.trim() || !form.nis.trim() || !form.nisn.trim() || !form.classId) {
      setFormError("Nama lengkap, NIS, NISN, dan Kelas wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      if (editingStudent) {
        await updateAdminStudentApi(editingStudent.id, {
          fullName: form.fullName.trim(),
          nis: form.nis.trim(),
          nisn: form.nisn.trim(),
          gender: form.gender,
          classId: form.classId,
          phone: form.phone.trim(),
          address: form.address.trim(),
          parentName: form.parentName.trim(),
          parentPhone: form.parentPhone.trim(),
        });
        toast({
          title: "Data siswa diperbarui",
          description: `${form.fullName.trim()} berhasil diperbarui dan tersinkron ke Web Guru.`,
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
        await createAdminStudentApi({
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          password: form.password,
          nis: form.nis.trim(),
          nisn: form.nisn.trim(),
          gender: form.gender,
          classId: form.classId,
          phone: form.phone.trim(),
          address: form.address.trim(),
          parentName: form.parentName.trim(),
          parentPhone: form.parentPhone.trim(),
        });
        toast({
          title: "Siswa baru berhasil ditambahkan",
          description: `${form.fullName.trim()} langsung masuk ke kelas di Web Guru & bisa login di aplikasi HP SIPSI Student.`,
          variant: "success",
        });
      }
      setModalOpen(false);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Gagal menyimpan data siswa.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await deleteAdminStudentApi(deleteTarget.id);
      toast({
        title: "Data siswa diproses",
        description: res.message,
        variant: "success",
      });
      setDeleteTarget(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      toast({
        title: "Gagal menghapus siswa",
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
        title="Data Siswa Admin | SIPSI Absensi"
        description="Manajemen data induk siswa, penempatan kelas, dan pembuatan akun login aplikasi mobile siswa."
      />
      <PageBreadcrumb pageTitle="Data Siswa" />

      <div className="space-y-6">
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Manajemen Data Induk Siswa
              </h1>
              <Badge variant="light" color="success" size="sm">
                Live Database
              </Badge>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Siswa yang ditambahkan otomatis muncul di Data Siswa &amp; Presensi Web Guru serta langsung bisa login di HP Mobile.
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
              <span>Tambah Siswa</span>
            </Button>
          </div>
        </div>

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
                  Total Siswa
                </span>
                <UsersIcon className="size-5 text-royal-600 dark:text-brand-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(students.length)} Siswa
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Aktif: {activeCount} siswa
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Wajah Terdaftar
                </span>
                <UserCircleIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(faceCount)} Siswa
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Siap presensi biometrik Wajah + GPS
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Kelas Aktif
                </span>
                <CheckCircleIcon className="size-5 text-royal-600 dark:text-brand-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(classes.length)} Rombel
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Tersedia untuk penempatan siswa
              </p>
            </div>
          </div>
        )}

        {error && (
          <ErrorStateCard
            title="Gagal memuat data siswa"
            description={error}
            onRetry={handleRefresh}
          />
        )}

        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
                Daftar Siswa Terdaftar
              </CardTitle>
              <CardDescription>
                Menampilkan {filteredStudents.length} dari {students.length} siswa.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="h-8.5 rounded-[10px] border border-gray-300 bg-white px-2.5 text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="ALL">Semua Kelas</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <div className="relative w-full sm:w-56">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama / NIS / email..."
                  className="h-8.5 ps-9 text-xs"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            ) : filteredStudents.length === 0 ? (
              <EmptyStateCard
                title="Data siswa tidak ditemukan"
                description="Tambahkan siswa baru atau ubah kata kunci pencarian."
                action={
                  <Button
                    type="button"
                    size="sm"
                    onClick={openCreateModal}
                    className="bg-royal-600 text-white hover:bg-royal-700"
                  >
                    Tambah Siswa Baru
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase dark:border-gray-800 dark:text-gray-400">
                      <th className="py-3 pr-3">Siswa &amp; Email Login</th>
                      <th className="px-3 py-3">NIS / NISN</th>
                      <th className="px-3 py-3">Kelas</th>
                      <th className="px-3 py-3">Orang Tua / WA Notif</th>
                      <th className="px-3 py-3">Wajah &amp; Mobile</th>
                      <th className="py-3 pl-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {filteredStudents.map((st) => (
                      <tr
                        key={st.id}
                        className="hover:bg-gray-50/70 dark:hover:bg-white/2"
                      >
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-navy-900 dark:text-white">
                            {st.name}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {st.email} · {st.gender === "L" ? "Laki-laki" : "Perempuan"}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-xs tabular-nums">
                          <p className="font-semibold text-gray-800 dark:text-gray-200">
                            NIS: {st.nis}
                          </p>
                          <p className="text-gray-500 dark:text-gray-400">
                            NISN: {st.nisn}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <Badge variant="light" color="primary" size="sm">
                            {st.className}
                          </Badge>
                        </td>
                        <td className="px-3 py-3 text-xs">
                          {st.parentPhone ? (
                            <div className="space-y-1">
                              <p className="font-semibold text-gray-800 dark:text-gray-200">
                                {st.parentName || "Orang Tua/Wali"}
                              </p>
                              <p className="font-medium text-green-600 dark:text-green-400">
                                WA: {st.parentPhone}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  const link = `${window.location.origin}/pantau-ortu?hp=${encodeURIComponent(st.parentPhone)}`;
                                  void navigator.clipboard
                                    ?.writeText(link)
                                    .then(() => {
                                      toast({
                                        title: "Link Portal Orang Tua Disalin",
                                        description: `Kirimkan tautan ini ke ${st.parentName || "Orang Tua"} (${st.parentPhone}) agar bisa menerima notifikasi absensi langsung.`,
                                        variant: "success",
                                      });
                                    });
                                }}
                                className="text-[11px] font-semibold text-brand-600 hover:underline dark:text-brand-400"
                              >
                                Salin Link Portal Ortu
                              </button>
                            </div>
                          ) : (
                            <Badge variant="light" color="warning" size="sm">
                              No. WA belum diisi
                            </Badge>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <Badge
                              variant="light"
                              color={st.isActive ? "success" : "error"}
                              size="sm"
                            >
                              {st.isActive ? "Aktif" : "Nonaktif"}
                            </Badge>
                            <Badge
                              variant="light"
                              color={
                                st.faceEnrollmentStatus === "terdaftar"
                                  ? "success"
                                  : "warning"
                              }
                              size="sm"
                            >
                              {st.faceEnrollmentStatus === "terdaftar"
                                ? "Wajah Terdaftar"
                                : "Belum Daftar Wajah"}
                            </Badge>
                          </div>
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => openEditModal(st)}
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
                                setResetTarget(st);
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
                              onClick={() => setDeleteTarget(st)}
                              className="gap-1 border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400"
                            >
                              <TrashBinIcon className="size-3.5" />
                              <span>Hapus</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Tambah / Edit Siswa */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingStudent ? "Edit Data Siswa" : "Tambah Siswa Baru"}
            </DialogTitle>
            <DialogDescription>
              {editingStudent
                ? "Perbarui informasi siswa atau pindahkan kelas siswa."
                : "Siswa baru langsung dibuatkan akun login aplikasi HP SIPSI Student dan muncul di kelas pada Web Guru."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Nama Lengkap Siswa <span className="text-red-500">*</span>
              </label>
              <Input
                value={form.fullName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, fullName: e.target.value }))
                }
                placeholder="Contoh: Raka Pratama"
                required
              />
            </div>

            {!editingStudent && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Email Login Mobile <span className="text-red-500">*</span>
                  </label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, email: e.target.value }))
                    }
                    placeholder="raka@siswa.sipsi.sch.id"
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
                    placeholder="Min. 8 karakter (huruf & angka)"
                    required
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  NIS <span className="text-red-500">*</span>
                </label>
                <Input
                  value={form.nis}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, nis: e.target.value }))
                  }
                  placeholder="24101099"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  NISN <span className="text-red-500">*</span>
                </label>
                <Input
                  value={form.nisn}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, nisn: e.target.value }))
                  }
                  placeholder="0091234599"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Kelas <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.classId}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, classId: e.target.value }))
                  }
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
                  Jenis Kelamin
                </label>
                <select
                  value={form.gender}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      gender: e.target.value as "L" | "P",
                    }))
                  }
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="L">Laki-laki (L)</option>
                  <option value="P">Perempuan (P)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-green-200/80 bg-green-50/40 p-3.5 dark:border-green-500/20 dark:bg-green-500/5">
              <div>
                <p className="text-xs font-bold text-green-800 dark:text-green-300">
                  Kontak Orang Tua / Wali (Notifikasi WhatsApp Absensi)
                </p>
                <p className="text-[11px] text-gray-600 dark:text-gray-400">
                  Diisi oleh Admin agar notifikasi otomatis terkirim ke WhatsApp orang tua setiap kali siswa presensi, terlambat, izin, sakit, atau alpa.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    Nama Orang Tua / Wali
                  </label>
                  <Input
                    value={form.parentName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, parentName: e.target.value }))
                    }
                    placeholder="Contoh: Bapak Budi Santoso"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                    No. HP / WhatsApp Orang Tua
                  </label>
                  <Input
                    value={form.parentPhone}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, parentPhone: e.target.value }))
                    }
                    placeholder="08xxxxxxxxxx"
                  />
                </div>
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
                ) : editingStudent ? (
                  "Simpan Perubahan"
                ) : (
                  "Simpan Siswa Baru"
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
                <DialogTitle>Hapus Siswa {deleteTarget.name}?</DialogTitle>
                <DialogDescription>
                  Jika siswa sudah memiliki catatan presensi, akun akan dinonaktifkan (arsip) untuk menjaga keutuhan laporan kehadiran.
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
                  {deleting ? "Memproses..." : "Ya, Hapus Siswa"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal Reset Kata Sandi Siswa */}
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
                  const res = await resetAdminStudentPasswordApi(
                    resetTarget.id,
                    resetPasswordValue,
                  );
                  toast({
                    variant: "success",
                    title: "Kata Sandi Siswa Direset",
                    description: `${res.message} Siswa dapat langsung login dengan sandi baru.`,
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
                <DialogTitle>Reset Kata Sandi Siswa</DialogTitle>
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
