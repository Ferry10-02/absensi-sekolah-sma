import { ErrorStateCard } from "@/components/shared/motion/loading-states";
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
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useAuth, useToast } from "@/contexts";
import {
  CheckCircleIcon,
  GearIcon,
  LockIcon,
  LogOutIcon,
  MailIcon,
  PencilIcon,
  UsersIcon,
} from "@/icons";
import {
  changeAccountPasswordApi,
  fetchAdminProfileApi,
  updateAdminProfileApi,
  type AdminProfileData,
} from "@/services/admin-academic-api";
import { formatIndonesianNumber, getInitials } from "@/utils";
import { compressImageFileToDataUrl } from "@/utils/image-upload";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";

export function AdminProfileView() {
  const { user, logout, updateUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<AdminProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit Profil
  const [editOpen, setEditOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Ubah Sandi
  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminProfileApi();
      setProfile(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat profil administrator.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  function openEditDialog() {
    if (!profile) return;
    setFullName(profile.name);
    setPhone(profile.phone);
    setAddress(profile.address);
    setEditOpen(true);
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (fullName.trim().length < 3) {
      toast({
        variant: "error",
        title: "Nama terlalu pendek",
        description: "Nama lengkap minimal 3 karakter.",
      });
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await updateAdminProfileApi({
        fullName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
      });
      setProfile(updated);
      updateUser({ name: updated.name });
      setEditOpen(false);
      toast({
        variant: "success",
        title: "Profil Diperbarui",
        description: "Data profil administrator berhasil disimpan ke database.",
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal Menyimpan Profil",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan server.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwdError(null);
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPwdError("Kata sandi baru minimal 8 karakter dengan kombinasi huruf dan angka.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setSavingPwd(true);
    try {
      await changeAccountPasswordApi({
        currentPassword,
        newPassword,
      });
      setPwdOpen(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast({
        variant: "success",
        title: "Kata Sandi Diperbarui",
        description: "Kata sandi akun administrator Anda telah berhasil diganti.",
      });
    } catch (err) {
      setPwdError(
        err instanceof Error
          ? err.message
          : "Gagal memperbarui kata sandi. Periksa kata sandi saat ini.",
      );
    } finally {
      setSavingPwd(false);
    }
  }

  async function handleAvatarFileChange(
    e: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !profile) return;
    setUploadingAvatar(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      const updated = await updateAdminProfileApi({
        fullName: profile.name,
        avatarUrl: dataUrl,
      });
      setProfile(updated);
      updateUser({ avatarUrl: updated.avatarUrl });
      toast({
        variant: "success",
        title: "Foto Profil Diperbarui",
        description: "Foto profil administrator telah disimpan.",
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal Mengunggah Foto",
        description:
          err instanceof Error ? err.message : "Format gambar tidak valid.",
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!profile || !profile.avatarUrl) return;
    setUploadingAvatar(true);
    try {
      const updated = await updateAdminProfileApi({
        fullName: profile.name,
        avatarUrl: "",
      });
      setProfile(updated);
      updateUser({ avatarUrl: "" });
      toast({
        variant: "info",
        title: "Foto Profil Dihapus",
        description: "Avatar kembali menampilkan inisial nama Anda.",
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal Menghapus Foto",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan server.",
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleLogout() {
    await logout();
    void navigate("/signin", { replace: true });
  }

  return (
    <div className="space-y-6">
      <PageMeta
        title="Profil Administrator | SIPSI Absensi"
        description="Kelola informasi akun dan keamanan administrator SIPSI Absensi SMAN 1 Bojonegara."
      />
      <PageBreadcrumb pageTitle="Profil Akun" />

      {loading ? (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-gray-500">
            <Spinner className="h-5 w-5" /> Memuat profil administrator...
          </CardContent>
        </Card>
      ) : error || !profile ? (
        <ErrorStateCard
          title="Gagal memuat profil administrator"
          description={error ?? "Data profil tidak tersedia."}
          onRetry={() => void loadProfile()}
        />
      ) : (
        <>
          {/* Kartu Identitas Utama */}
          <Card className="overflow-hidden border-gray-200/90 shadow-card-soft dark:border-gray-800">
            <div className="bg-linear-to-r from-royal-700 via-royal-600 to-indigo-600 px-6 py-7 text-white">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="relative">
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
                      className="group relative block rounded-full focus:outline-hidden focus:ring-2 focus:ring-white/80"
                    >
                      <Avatar size="xl" className="ring-4 ring-white/25">
                        {profile.avatarUrl && (
                          <AvatarImage
                            src={profile.avatarUrl}
                            alt={profile.name}
                          />
                        )}
                        <AvatarFallback className="bg-white/20 text-lg font-extrabold text-white">
                          {getInitials(profile.name || user?.name || "AD")}
                        </AvatarFallback>
                      </Avatar>
                      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-[10px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
                        {uploadingAvatar ? "..." : "Ganti"}
                      </span>
                    </button>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-xl font-extrabold tracking-tight">
                        {profile.name}
                      </h1>
                      <Badge
                        color="light"
                        size="sm"
                        className="bg-white/20 text-white"
                      >
                        Administrator
                      </Badge>
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-blue-100">
                      <MailIcon className="h-4 w-4" />
                      {profile.email}
                    </p>
                    <p className="mt-0.5 text-xs text-blue-200">
                      {profile.title} · SIPSI Absensi SMAN 1 Bojonegara
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={uploadingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    className="border-white/30 bg-white/15 text-white hover:bg-white/25"
                  >
                    {uploadingAvatar ? "Menyimpan..." : "Ganti Foto"}
                  </Button>
                  {profile.avatarUrl && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={uploadingAvatar}
                      onClick={() => void handleRemoveAvatar()}
                      className="border-white/30 bg-white/10 text-white hover:bg-red-500/30"
                    >
                      Hapus Foto
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={openEditDialog}
                    className="border-white/30 bg-white/15 text-white hover:bg-white/25"
                  >
                    <PencilIcon className="mr-1.5 h-4 w-4" />
                    Edit Profil
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPwdError(null);
                      setPwdOpen(true);
                    }}
                    className="border-white/30 bg-white/15 text-white hover:bg-white/25"
                  >
                    <LockIcon className="mr-1.5 h-4 w-4" />
                    Ubah Sandi
                  </Button>
                </div>
              </div>
            </div>

            <CardContent className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-3">
              <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-white/3">
                <p className="text-xs font-semibold text-gray-500">
                  Total Siswa Aktif
                </p>
                <p className="mt-1 text-2xl font-extrabold text-navy-900 dark:text-white">
                  {formatIndonesianNumber(profile.stats.totalStudents)}
                </p>
              </div>
              <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-white/3">
                <p className="text-xs font-semibold text-gray-500">
                  Total Guru Aktif
                </p>
                <p className="mt-1 text-2xl font-extrabold text-navy-900 dark:text-white">
                  {formatIndonesianNumber(profile.stats.totalTeachers)}
                </p>
              </div>
              <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-4 dark:border-gray-800 dark:bg-white/3">
                <p className="text-xs font-semibold text-gray-500">
                  Rombongan Kelas
                </p>
                <p className="mt-1 text-2xl font-extrabold text-navy-900 dark:text-white">
                  {formatIndonesianNumber(profile.stats.totalClasses)} Kelas
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Detail Informasi & Keamanan */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base font-bold">
                  <UsersIcon className="h-4 w-4 text-royal-600" />
                  Informasi Pribadi
                </CardTitle>
                <CardDescription>
                  Data identitas akun administrator yang tersimpan di Supabase.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between gap-4 border-b border-gray-100 pb-2.5 dark:border-gray-800">
                  <span className="text-gray-500">Nama Lengkap</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {profile.name}
                  </span>
                </div>
                <div className="flex justify-between gap-4 border-b border-gray-100 pb-2.5 dark:border-gray-800">
                  <span className="text-gray-500">Email Login</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {profile.email}
                  </span>
                </div>
                <div className="flex justify-between gap-4 border-b border-gray-100 pb-2.5 dark:border-gray-800">
                  <span className="text-gray-500">No. Telepon / HP</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {profile.phone || "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-4 border-b border-gray-100 pb-2.5 dark:border-gray-800">
                  <span className="text-gray-500">Alamat</span>
                  <span className="text-right font-semibold text-gray-900 dark:text-white">
                    {profile.address || "-"}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-gray-500">Status Akun</span>
                  <Badge color="success" size="sm">
                    <CheckCircleIcon className="mr-1 h-3 w-3" /> Aktif
                  </Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base font-bold">
                  <LockIcon className="h-4 w-4 text-royal-600" />
                  Keamanan &amp; Pintasan Sistem
                </CardTitle>
                <CardDescription>
                  Kelola kata sandi, pengaturan sekolah, dan sesi masuk Anda.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => {
                    setPwdError(null);
                    setPwdOpen(true);
                  }}
                >
                  <LockIcon className="mr-2 h-4 w-4 text-royal-600" />
                  Ubah Kata Sandi Administrator
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  nativeButton={false}
                  render={<Link to="/pengaturan" />}
                  className="w-full justify-start"
                >
                  <GearIcon className="mr-2 h-4 w-4 text-royal-600" />
                  Buka Pengaturan Sekolah &amp; WhatsApp QR
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleLogout()}
                  className="w-full justify-start border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400"
                >
                  <LogOutIcon className="mr-2 h-4 w-4" />
                  Keluar dari Portal Admin
                </Button>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {/* Modal Edit Profil Admin */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Profil Administrator</DialogTitle>
            <DialogDescription>
              Perbarui nama tampilan, nomor telepon, dan alamat akun Admin.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-3.5 py-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                Nama Lengkap
              </label>
              <Input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                No. Telepon / HP
              </label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                Alamat
              </label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Bojonegara, Serang, Banten"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingProfile}
                onClick={() => setEditOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal Ubah Kata Sandi */}
      <Dialog open={pwdOpen} onOpenChange={setPwdOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Ubah Kata Sandi Administrator</DialogTitle>
            <DialogDescription>
              Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSavePassword(e)} className="space-y-3.5 py-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                Kata Sandi Saat Ini
              </label>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                Kata Sandi Baru
              </label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                Konfirmasi Kata Sandi Baru
              </label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            {pwdError && (
              <p className="rounded-lg bg-red-50 p-2.5 text-xs font-medium text-red-600 dark:bg-red-500/10 dark:text-red-300">
                {pwdError}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingPwd}
                onClick={() => setPwdOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={savingPwd}>
                {savingPwd ? "Menyimpan..." : "Simpan Kata Sandi"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
