import { DevDataNotice } from "@/components/shared/dev-data-notice";
import {
  ErrorStateCard,
  StatCardSkeleton,
} from "@/components/shared/motion/loading-states";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth, useToast } from "@/contexts";
import {
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  DocIcon,
  LockIcon,
  LogOutIcon,
  MailIcon,
  PencilIcon,
  TableIcon,
  UsersIcon,
} from "@/icons";
import {
  changeGuruPassword,
  fetchGuruProfile,
  updateGuruProfile,
} from "@/services/guru-api";
import type { DataSourceMode, GuruProfileData } from "@/types/guru";
import { formatIndonesianNumber, getInitials } from "@/utils";
import { compressImageFileToDataUrl } from "@/utils/image-upload";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router";
import { z } from "zod";

const editProfileSchema = z.object({
  name: z.string().trim().min(3, "Nama lengkap minimal 3 karakter."),
  title: z.string().trim().min(3, "Jabatan minimal 3 karakter."),
  phone: z.string().trim().min(8, "Nomor telepon minimal 8 digit."),
  address: z.string().trim().min(5, "Alamat minimal 5 karakter."),
  bio: z.string().trim().max(300, "Biografi maksimal 300 karakter."),
});

type EditProfileFormData = z.infer<typeof editProfileSchema>;

const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(6, "Kata sandi saat ini minimal 6 karakter."),
    newPassword: z
      .string()
      .min(8, "Kata sandi baru minimal 8 karakter.")
      .regex(/[A-Za-z]/, "Gunakan minimal satu huruf.")
      .regex(/[0-9]/, "Gunakan minimal satu angka."),
    confirmPassword: z.string().min(1, "Konfirmasi kata sandi wajib diisi."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirmPassword"],
  });

type ChangePasswordFormData = z.infer<typeof changePasswordSchema>;

interface ProfileState {
  loading: boolean;
  error: string | null;
  profile: GuruProfileData | null;
  source: DataSourceMode;
}

export function GuruProfileView() {
  const { user, logout, updateUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [reloadNonce, setReloadNonce] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [state, setState] = useState<ProfileState>({
    loading: true,
    error: null,
    profile: null,
    source: "dev-sample",
  });

  useEffect(() => {
    const controller = new AbortController();
    fetchGuruProfile(user, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          error: null,
          profile: res.data,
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
              : "Gagal memuat data profil guru.",
        }));
      });
    return () => {
      controller.abort();
    };
  }, [user, reloadNonce]);

  const editForm = useForm<EditProfileFormData>({
    resolver: zodResolver(editProfileSchema),
    defaultValues: {
      name: "",
      title: "",
      phone: "",
      address: "",
      bio: "",
    },
  });

  const passwordForm = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const handleAvatarFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !state.profile) return;
    setUploadingAvatar(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      const updated = await updateGuruProfile(user, {
        name: state.profile.name,
        title: state.profile.title,
        phone: state.profile.phone,
        address: state.profile.address,
        bio: state.profile.bio,
        avatarUrl: dataUrl,
        sessionReminderEnabled: state.profile.sessionReminderEnabled,
        emailDigestEnabled: state.profile.emailDigestEnabled,
      });
      setState((prev) => ({
        ...prev,
        profile: updated.data,
        source: updated.source,
      }));
      updateUser({ avatarUrl: updated.data.avatarUrl ?? dataUrl });
      toast({
        title: "Foto profil guru diperbarui",
        description: "Foto profil Anda telah disimpan.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Gagal mengunggah foto profil",
        description:
          err instanceof Error ? err.message : "Format gambar tidak valid.",
        variant: "error",
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!state.profile || !state.profile.avatarUrl) return;
    setUploadingAvatar(true);
    try {
      const updated = await updateGuruProfile(user, {
        name: state.profile.name,
        title: state.profile.title,
        phone: state.profile.phone,
        address: state.profile.address,
        bio: state.profile.bio,
        avatarUrl: "",
        sessionReminderEnabled: state.profile.sessionReminderEnabled,
        emailDigestEnabled: state.profile.emailDigestEnabled,
      });
      setState((prev) => ({
        ...prev,
        profile: updated.data,
        source: updated.source,
      }));
      updateUser({ avatarUrl: "" });
      toast({
        title: "Foto profil dihapus",
        description: "Avatar kembali menampilkan inisial nama Anda.",
        variant: "info",
      });
    } catch (err) {
      toast({
        title: "Gagal menghapus foto profil",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan server.",
        variant: "error",
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleOpenEdit = () => {
    if (!state.profile) return;
    editForm.reset({
      name: state.profile.name,
      title: state.profile.title,
      phone: state.profile.phone,
      address: state.profile.address,
      bio: state.profile.bio,
    });
    setEditOpen(true);
  };

  const handleSaveProfile = async (values: EditProfileFormData) => {
    if (!state.profile) return;
    try {
      const updated = await updateGuruProfile(user, {
        ...values,
        sessionReminderEnabled: state.profile.sessionReminderEnabled,
        emailDigestEnabled: state.profile.emailDigestEnabled,
      });
      setState((prev) => ({
        ...prev,
        profile: updated.data,
        source: updated.source,
      }));
      updateUser({ name: updated.data.name, title: updated.data.title });
      setEditOpen(false);
      toast({
        title: "Profil guru berhasil diperbarui",
        description:
          updated.source === "dev-sample"
            ? "Perubahan tersimpan pada sesi DEV lokal hingga backend terhubung."
            : "Perubahan profil telah disimpan ke server sekolah.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Gagal memperbarui profil",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    }
  };

  const handleTogglePreference = async (
    key: "sessionReminderEnabled" | "emailDigestEnabled",
    checked: boolean,
  ) => {
    if (!state.profile) return;
    const nextProfile: GuruProfileData = {
      ...state.profile,
      [key]: checked,
    };
    setState((prev) => ({ ...prev, profile: nextProfile }));

    try {
      await updateGuruProfile(user, {
        name: nextProfile.name,
        title: nextProfile.title,
        phone: nextProfile.phone,
        address: nextProfile.address,
        bio: nextProfile.bio,
        sessionReminderEnabled: nextProfile.sessionReminderEnabled,
        emailDigestEnabled: nextProfile.emailDigestEnabled,
      });
      toast({
        title: "Preferensi notifikasi diperbarui",
        description:
          key === "sessionReminderEnabled"
            ? `Pengingat sesi mengajar ${checked ? "diaktifkan" : "dinonaktifkan"}.`
            : `Ringkasan kehadiran harian ${checked ? "diaktifkan" : "dinonaktifkan"}.`,
        variant: "info",
        durationMs: 2500,
      });
    } catch {
      setState((prev) => ({ ...prev, profile: state.profile }));
      toast({
        title: "Gagal menyimpan preferensi",
        variant: "error",
      });
    }
  };

  const handleChangePassword = async (values: ChangePasswordFormData) => {
    try {
      const res = await changeGuruPassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      passwordForm.reset();
      setPasswordOpen(false);
      toast({
        title: "Kata sandi berhasil diperbarui",
        description:
          res.source === "dev-sample"
            ? "Simulasi berhasil pada Mode DEV. Perubahan permanen aktif setelah backend terhubung."
            : "Gunakan kata sandi baru saat login berikutnya.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Gagal mengubah kata sandi",
        description:
          err instanceof Error ? err.message : "Periksa kembali kata sandi Anda.",
        variant: "error",
      });
    }
  };

  const handleLogout = async () => {
    await logout();
    toast({
      title: "Anda telah keluar dari SIPSI",
      variant: "info",
    });
    void navigate("/signin", { replace: true });
  };

  const profile = state.profile;

  return (
    <>
      <PageMeta
        title="Profil Guru | SIPSI Absensi"
        description="Informasi profil pengajar, NIP, penugasan mata pelajaran dan kelas, serta pengaturan keamanan akun guru."
      />
      <PageBreadcrumb pageTitle="Profil Guru" />

      <div className="space-y-6">
        <DevDataNotice source={state.source} moduleName="Profil Guru" />

        {state.loading ? (
          <div className="space-y-5" aria-busy="true">
            <Skeleton className="h-36 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
              <StatCardSkeleton />
            </div>
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        ) : state.error || !profile ? (
          <ErrorStateCard
            title="Gagal memuat profil guru"
            description={state.error ?? "Data profil tidak tersedia."}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : (
          <>
            {/* Banner Profil Utama */}
            <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
              <CardContent className="p-5 sm:p-6">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="relative shrink-0">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => void handleAvatarFileChange(e)}
                      />
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => fileInputRef.current?.click()}
                        title="Klik untuk ganti foto profil"
                        className="group relative block rounded-full focus:outline-hidden focus:ring-2 focus:ring-royal-500"
                      >
                        <Avatar className="size-18 shrink-0 sm:size-20">
                          {profile.avatarUrl && (
                            <AvatarImage
                              src={profile.avatarUrl}
                              alt={profile.name}
                            />
                          )}
                          <AvatarFallback className="bg-linear-to-br from-royal-500 to-navy-800 text-xl font-bold text-white">
                            {getInitials(profile.name)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-[11px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
                          {uploadingAvatar ? "..." : "Ganti"}
                        </span>
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-xl font-semibold text-navy-900 dark:text-white/95">
                          {profile.name}
                        </h1>
                        <Badge variant="light" color="success" size="sm">
                          {profile.status === "aktif" ? "Pengajar Aktif" : "Nonaktif"}
                        </Badge>
                        {state.source === "dev-sample" && (
                          <Badge variant="light" color="warning" size="sm">
                            Data Sampel DEV
                          </Badge>
                        )}
                      </div>
                      <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
                        {profile.title} · {profile.department}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                        <span>NIP: {profile.nip}</span>
                        <span>NUPTK: {profile.nuptk}</span>
                        <span className="inline-flex items-center gap-1">
                          <MailIcon className="size-3.5" />
                          {profile.email}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingAvatar}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {uploadingAvatar ? "Menyimpan..." : "Ganti Foto"}
                    </Button>
                    {profile.avatarUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={uploadingAvatar}
                        onClick={() => void handleRemoveAvatar()}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        Hapus Foto
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleOpenEdit}
                      className="gap-2"
                    >
                      <PencilIcon className="size-4" />
                      <span>Edit Profil</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleLogout()}
                      className="gap-2 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      <LogOutIcon className="size-4" />
                      <span>Keluar</span>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 4 Ringkasan Beban Mengajar */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                    Kelas Diampu
                  </span>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-royal-50 text-royal-600 dark:bg-brand-500/15 dark:text-brand-400">
                    <TableIcon className="size-4.5" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                  {formatIndonesianNumber(profile.classesCount)}
                </p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  {profile.homeroomClass
                    ? `Wali kelas ${profile.homeroomClass}`
                    : "Pengajar bidang studi"}
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                    Mata Pelajaran
                  </span>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
                    <DocIcon className="size-4.5" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                  {formatIndonesianNumber(profile.subjectsCount)}
                </p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Semester Ganjil 2026/2027
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                    Siswa Diampu
                  </span>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                    <UsersIcon className="size-4.5" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                  {formatIndonesianNumber(profile.studentsCount)}
                </p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Total siswa aktif pada kelas Anda
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                    Beban Mengajar
                  </span>
                  <span className="flex size-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400">
                    <ClockIcon className="size-4.5" />
                  </span>
                </div>
                <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                  {formatIndonesianNumber(profile.totalWeeklyHours)} JP
                </p>
                <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                  Bergabung sejak tahun {profile.joinYear}
                </p>
              </div>
            </div>

            {/* Grid Detail Informasi & Keamanan */}
            <div className="grid grid-cols-12 gap-5">
              {/* Biodata & Penugasan */}
              <Card className="col-span-12 rounded-2xl border-gray-200/90 shadow-card-soft lg:col-span-7 dark:border-gray-800">
                <CardHeader>
                  <CardTitle className="text-base font-semibold text-navy-900 dark:text-white/95">
                    Informasi Biodata &amp; Penugasan
                  </CardTitle>
                  <CardDescription>
                    Data identitas pendidik dan ruang lingkup tanggung jawab kelas.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/2">
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Email Instansi
                      </p>
                      <p className="mt-1 text-sm font-medium text-navy-900 dark:text-white/90">
                        {profile.email}
                      </p>
                    </div>
                    <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/2">
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Nomor Telepon / WhatsApp
                      </p>
                      <p className="mt-1 text-sm font-medium text-navy-900 dark:text-white/90">
                        {profile.phone}
                      </p>
                    </div>
                    <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 sm:col-span-2 dark:border-gray-800 dark:bg-white/2">
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Alamat Domisili
                      </p>
                      <p className="mt-1 text-sm font-medium text-navy-900 dark:text-white/90">
                        {profile.address}
                      </p>
                    </div>
                    <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5 sm:col-span-2 dark:border-gray-800 dark:bg-white/2">
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Biografi Singkat
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-gray-700 dark:text-gray-300">
                        {profile.bio}
                      </p>
                    </div>
                  </div>

                  {/* Mata Pelajaran & Kelas Ditugaskan */}
                  <div className="grid grid-cols-1 gap-4 border-t border-gray-100 pt-5 sm:grid-cols-2 dark:border-gray-800">
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                          Mata Pelajaran Diampu
                        </p>
                        <Link
                          to="/mata-pelajaran"
                          className="text-xs font-medium text-royal-600 hover:underline dark:text-brand-400"
                        >
                          Lihat Semua
                        </Link>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {profile.assignedSubjects.map((subj) => (
                          <Badge
                            key={subj.id}
                            variant="light"
                            color="primary"
                            size="default"
                          >
                            {subj.code} · {subj.name}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase dark:text-gray-400">
                          Kelas Tanggung Jawab
                        </p>
                        <Link
                          to="/data-kelas"
                          className="text-xs font-medium text-royal-600 hover:underline dark:text-brand-400"
                        >
                          Lihat Semua
                        </Link>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {profile.assignedClasses.map((cls) => (
                          <Link
                            key={cls.id}
                            to={`/data-siswa?kelas=${encodeURIComponent(cls.id)}`}
                          >
                            <Badge variant="light" color="info" size="default">
                              {cls.name}
                            </Badge>
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Keamanan & Preferensi */}
              <Card className="col-span-12 rounded-2xl border-gray-200/90 shadow-card-soft lg:col-span-5 dark:border-gray-800">
                <CardHeader>
                  <CardTitle className="text-base font-semibold text-navy-900 dark:text-white/95">
                    Keamanan &amp; Preferensi Akun
                  </CardTitle>
                  <CardDescription>
                    Kelola kata sandi login dan pengaturan pengingat jadwal mengajar.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-5">
                  <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4 dark:border-gray-800">
                    <div>
                      <p className="text-sm font-medium text-navy-900 dark:text-white/90">
                        Pengingat Sesi Absensi
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                        Tampilkan notifikasi 10 menit sebelum jadwal mengajar dimulai.
                      </p>
                    </div>
                    <Switch
                      size="sm"
                      checked={profile.sessionReminderEnabled}
                      onCheckedChange={(checked) =>
                        void handleTogglePreference(
                          "sessionReminderEnabled",
                          Boolean(checked),
                        )
                      }
                      aria-label="Aktifkan pengingat sesi absensi"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-4 dark:border-gray-800">
                    <div>
                      <p className="text-sm font-medium text-navy-900 dark:text-white/90">
                        Ringkasan Kehadiran Harian
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                        Kirim rekap harian kelas yang diampu ke email instansi.
                      </p>
                    </div>
                    <Switch
                      size="sm"
                      checked={profile.emailDigestEnabled}
                      onCheckedChange={(checked) =>
                        void handleTogglePreference(
                          "emailDigestEnabled",
                          Boolean(checked),
                        )
                      }
                      aria-label="Aktifkan ringkasan kehadiran harian"
                    />
                  </div>

                  <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-white/2">
                    <div className="flex items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-royal-50 text-royal-600 dark:bg-brand-500/15 dark:text-brand-400">
                        <LockIcon className="size-4.5" />
                      </span>
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-navy-900 dark:text-white/90">
                          Kata Sandi Akun
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                          Gunakan kombinasi huruf dan angka minimal 8 karakter untuk melindungi akses portal guru.
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            passwordForm.reset();
                            setPasswordOpen(true);
                          }}
                          className="mt-3"
                        >
                          Ubah Kata Sandi
                        </Button>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/60 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <CheckCircleIcon className="size-4 shrink-0" />
                    <span>
                      Hak akses Anda dibatasi hanya pada 4 kelas dan 2 mata pelajaran yang ditugaskan.
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      nativeButton={false}
                      render={<Link to="/jadwal" />}
                      className="gap-1.5"
                    >
                      <CalendarIcon className="size-4" />
                      <span>Jadwal Mengajar</span>
                    </Button>
                    <Button
                      size="sm"
                      nativeButton={false}
                      render={<Link to="/sesi-absensi" />}
                      className="bg-royal-600 text-white hover:bg-royal-700"
                    >
                      Ke Sesi Absensi
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>

      {/* Dialog Edit Profil Guru */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Profil Guru</DialogTitle>
            <DialogDescription>
              Perbarui informasi kontak dan biodata Anda. NIP serta penugasan kelas dikelola oleh Admin sekolah.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={editForm.handleSubmit(handleSaveProfile)}
            className="space-y-4"
            noValidate
          >
            <Field data-invalid={Boolean(editForm.formState.errors.name)}>
              <FieldLabel>Nama Lengkap &amp; Gelar</FieldLabel>
              <Input {...editForm.register("name")} placeholder="Nama lengkap" />
              <FieldError errors={[editForm.formState.errors.name]} />
            </Field>

            <Field data-invalid={Boolean(editForm.formState.errors.title)}>
              <FieldLabel>Jabatan / Peran</FieldLabel>
              <Input
                {...editForm.register("title")}
                placeholder="Contoh: Guru Matematika"
              />
              <FieldError errors={[editForm.formState.errors.title]} />
            </Field>

            <Field data-invalid={Boolean(editForm.formState.errors.phone)}>
              <FieldLabel>Nomor Telepon / WhatsApp</FieldLabel>
              <Input
                {...editForm.register("phone")}
                placeholder="+62 812-xxxx-xxxx"
              />
              <FieldError errors={[editForm.formState.errors.phone]} />
            </Field>

            <Field data-invalid={Boolean(editForm.formState.errors.address)}>
              <FieldLabel>Alamat Domisili</FieldLabel>
              <Input {...editForm.register("address")} placeholder="Alamat lengkap" />
              <FieldError errors={[editForm.formState.errors.address]} />
            </Field>

            <Field data-invalid={Boolean(editForm.formState.errors.bio)}>
              <FieldLabel>Biografi Singkat</FieldLabel>
              <Textarea
                {...editForm.register("bio")}
                rows={3}
                placeholder="Deskripsi singkat bidang pengajaran..."
              />
              <FieldError errors={[editForm.formState.errors.bio]} />
            </Field>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={editForm.formState.isSubmitting}
                className="bg-royal-600 text-white hover:bg-royal-700"
              >
                {editForm.formState.isSubmitting ? (
                  <>
                    <Spinner className="size-4 text-white" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  "Simpan Perubahan"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Ubah Kata Sandi */}
      <Dialog open={passwordOpen} onOpenChange={setPasswordOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ubah Kata Sandi</DialogTitle>
            <DialogDescription>
              Masukkan kata sandi saat ini diikuti kata sandi baru minimal 8 karakter (huruf dan angka).
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={passwordForm.handleSubmit(handleChangePassword)}
            className="space-y-4"
            noValidate
          >
            <Field
              data-invalid={Boolean(
                passwordForm.formState.errors.currentPassword,
              )}
            >
              <FieldLabel>Kata Sandi Saat Ini</FieldLabel>
              <Input
                type="password"
                {...passwordForm.register("currentPassword")}
                placeholder="Masukkan kata sandi saat ini"
              />
              <FieldError
                errors={[passwordForm.formState.errors.currentPassword]}
              />
            </Field>

            <Field
              data-invalid={Boolean(passwordForm.formState.errors.newPassword)}
            >
              <FieldLabel>Kata Sandi Baru</FieldLabel>
              <Input
                type="password"
                {...passwordForm.register("newPassword")}
                placeholder="Minimal 8 karakter (huruf & angka)"
              />
              <FieldError errors={[passwordForm.formState.errors.newPassword]} />
            </Field>

            <Field
              data-invalid={Boolean(
                passwordForm.formState.errors.confirmPassword,
              )}
            >
              <FieldLabel>Konfirmasi Kata Sandi Baru</FieldLabel>
              <Input
                type="password"
                {...passwordForm.register("confirmPassword")}
                placeholder="Ulangi kata sandi baru"
              />
              <FieldError
                errors={[passwordForm.formState.errors.confirmPassword]}
              />
            </Field>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPasswordOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={passwordForm.formState.isSubmitting}
                className="bg-royal-600 text-white hover:bg-royal-700"
              >
                {passwordForm.formState.isSubmitting ? (
                  <>
                    <Spinner className="size-4 text-white" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  "Simpan Kata Sandi"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
