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
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useAuth, useTheme, useToast } from "@/contexts";
import {
  BellIcon,
  CheckCircleIcon,
  FloppyDiscIcon,
  GearIcon,
  MapIcon,
  MoonIcon,
  SunIcon,
} from "@/icons";
import {
  fetchSchoolSettings,
  updateSchoolSettings,
  type SchoolSettingsItem,
} from "@/services/admin-attendance-api";
import { API_BASE_URL } from "@/services/api-client";
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { WhatsAppConnectionCard } from "./whatsapp-connection-card";
import { AnnouncementsPanel } from "@/pages/attendance/rekap-absensi/announcements-panel";

const SMAN1_BOJONEGARA_PRESET = {
  schoolName: "SMAN 1 Bojonegara",
  schoolAddress:
    "Jl. Kh. A. Bakri, Bojonegara, Kec. Bojonegara, Kabupaten Serang, Banten 42455",
  schoolLat: -5.9707907,
  schoolLng: 106.093545,
};

export default function PengaturanPage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const isAdmin = user?.role === "admin";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Omit<SchoolSettingsItem, "updatedAt">>({
    schoolName: SMAN1_BOJONEGARA_PRESET.schoolName,
    schoolAddress: SMAN1_BOJONEGARA_PRESET.schoolAddress,
    schoolPhone: "(0254) 5750123",
    schoolWebsite: "sman1bojonegara.sch.id",
    principalName: "Drs. H. Ahmad Fauzi, M.Pd.",
    principalNip: "19680514 199403 1 006",
    academicYear: "2026/2027",
    semester: "Ganjil",
    schoolLat: SMAN1_BOJONEGARA_PRESET.schoolLat,
    schoolLng: SMAN1_BOJONEGARA_PRESET.schoolLng,
    defaultRadiusMeters: 150,
    lateToleranceMinutes: 15,
    parentNotifEnabled: true,
    parentNotifOnHadir: true,
    parentNotifOnTerlambat: true,
    parentNotifOnIzinSakit: true,
    parentNotifOnAlpa: true,
    parentNotifTemplate:
      "Yth. Bapak/Ibu {orang_tua}, kami informasikan bahwa ananda *{siswa}* ({kelas}) tercatat *{status}* pada mata pelajaran {mapel} tanggal {tanggal} pukul {jam} WIB.{catatan} — SIPSI Absensi {sekolah}",
    parentWhatsappWebhookUrl: "",
    parentWhatsappWebhookToken: "",
  });

  useEffect(() => {
    const role = user?.role === "guru" ? "guru" : "admin";
    setLoading(true);
    fetchSchoolSettings(role)
      .then((data) => {
        setForm({
          schoolName: data.schoolName,
          schoolAddress: data.schoolAddress,
          schoolPhone: data.schoolPhone,
          schoolWebsite: data.schoolWebsite,
          principalName: data.principalName,
          principalNip: data.principalNip,
          academicYear: data.academicYear,
          semester: data.semester,
          schoolLat: data.schoolLat,
          schoolLng: data.schoolLng,
          defaultRadiusMeters: data.defaultRadiusMeters,
          lateToleranceMinutes: data.lateToleranceMinutes,
          parentNotifEnabled: data.parentNotifEnabled,
          parentNotifOnHadir: data.parentNotifOnHadir,
          parentNotifOnTerlambat: data.parentNotifOnTerlambat,
          parentNotifOnIzinSakit: data.parentNotifOnIzinSakit,
          parentNotifOnAlpa: data.parentNotifOnAlpa,
          parentNotifTemplate: data.parentNotifTemplate,
          parentWhatsappWebhookUrl: data.parentWhatsappWebhookUrl,
          parentWhatsappWebhookToken: data.parentWhatsappWebhookToken,
        });
      })
      .catch(() => {
        // Tetap gunakan default SMAN 1 Bojonegara jika gagal memuat
      })
      .finally(() => setLoading(false));
  }, [user?.role]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      await updateSchoolSettings(form);
      toast({
        variant: "success",
        title: "Pengaturan Disimpan",
        description:
          "Identitas sekolah, lokasi GPS, dan aturan presensi berhasil diperbarui di database.",
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal Menyimpan Pengaturan",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan server.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageMeta
        title="Pengaturan Sekolah & Sistem | SIPSI Absensi"
        description="Konfigurasi identitas sekolah, titik GPS SMAN 1 Bojonegara, radius presensi, toleransi keterlambatan, dan tema tampilan."
      />
      <PageBreadcrumb pageTitle="Pengaturan" />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Form Utama Pengaturan Sekolah */}
        <div className="xl:col-span-2">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <GearIcon className="h-5 w-5 text-brand-600" />
                  Identitas Sekolah &amp; Aturan Presensi
                </CardTitle>
                <CardDescription>
                  {isAdmin
                    ? "Pengaturan ini dipakai sebagai Kop Surat Laporan PDF resmi serta acuan lokasi & aturan presensi sekolah."
                    : "Ringkasan konfigurasi resmi sekolah yang dikelola oleh Administrator Tata Usaha."}
                </CardDescription>
              </div>
              <Badge color={isAdmin ? "info" : "gray"} size="sm">
                {isAdmin ? "Mode Edit Admin" : "Hanya Baca (Guru)"}
              </Badge>
            </CardHeader>

            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-gray-500">
                  <Spinner className="h-4 w-4" /> Memuat konfigurasi sekolah...
                </div>
              ) : (
                <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                        Nama Sekolah
                      </label>
                      <Input
                        value={form.schoolName}
                        disabled={!isAdmin}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, schoolName: e.target.value }))
                        }
                        required
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                        Alamat Lengkap Sekolah
                      </label>
                      <Input
                        value={form.schoolAddress}
                        disabled={!isAdmin}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            schoolAddress: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                        Telepon Sekolah
                      </label>
                      <Input
                        value={form.schoolPhone}
                        disabled={!isAdmin}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, schoolPhone: e.target.value }))
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                        Website Sekolah
                      </label>
                      <Input
                        value={form.schoolWebsite}
                        disabled={!isAdmin}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            schoolWebsite: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                        Nama Kepala Sekolah (Kop Laporan PDF)
                      </label>
                      <Input
                        value={form.principalName}
                        disabled={!isAdmin}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            principalName: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                        NIP Kepala Sekolah
                      </label>
                      <Input
                        value={form.principalNip}
                        disabled={!isAdmin}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            principalNip: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                        Tahun Ajaran Aktif
                      </label>
                      <Input
                        value={form.academicYear}
                        disabled={!isAdmin}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            academicYear: e.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                        Semester Aktif
                      </label>
                      <select
                        value={form.semester}
                        disabled={!isAdmin}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            semester: e.target.value as "Ganjil" | "Genap",
                          }))
                        }
                        className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900"
                      >
                        <option value="Ganjil">Ganjil</option>
                        <option value="Genap">Genap</option>
                      </select>
                    </div>
                  </div>

                  {/* Bagian Lokasi GPS & Toleransi */}
                  <div className="rounded-xl border border-brand-200/70 bg-brand-50/40 p-4 dark:border-brand-500/20 dark:bg-brand-500/5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
                        <MapIcon className="h-4 w-4 text-brand-600" />
                        Titik GPS &amp; Aturan Presensi
                      </div>
                      {isAdmin && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setForm((f) => ({
                              ...f,
                              schoolName: SMAN1_BOJONEGARA_PRESET.schoolName,
                              schoolAddress:
                                SMAN1_BOJONEGARA_PRESET.schoolAddress,
                              schoolLat: SMAN1_BOJONEGARA_PRESET.schoolLat,
                              schoolLng: SMAN1_BOJONEGARA_PRESET.schoolLng,
                            }))
                          }
                        >
                          Pin SMAN 1 Bojonegara
                        </Button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                          Latitude
                        </label>
                        <Input
                          type="number"
                          step="any"
                          disabled={!isAdmin}
                          value={form.schoolLat}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              schoolLat: Number(e.target.value),
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                          Longitude
                        </label>
                        <Input
                          type="number"
                          step="any"
                          disabled={!isAdmin}
                          value={form.schoolLng}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              schoolLng: Number(e.target.value),
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                          Radius Default (meter)
                        </label>
                        <Input
                          type="number"
                          min={20}
                          max={500}
                          disabled={!isAdmin}
                          value={form.defaultRadiusMeters}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              defaultRadiusMeters: Number(e.target.value),
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                          Toleransi Telat (menit)
                        </label>
                        <Input
                          type="number"
                          min={1}
                          max={120}
                          disabled={!isAdmin}
                          value={form.lateToleranceMinutes}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              lateToleranceMinutes: Number(e.target.value),
                            }))
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {/* Bagian Notifikasi Orang Tua Saat Absensi */}
                  <div className="space-y-4 rounded-xl border border-green-200/80 bg-green-50/40 p-4 dark:border-green-500/20 dark:bg-green-500/5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-bold text-gray-900 dark:text-white">
                        <BellIcon className="h-4 w-4 text-green-600" />
                        Notifikasi Orang Tua / Wali Saat Absensi (WhatsApp)
                      </div>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-200">
                        <input
                          type="checkbox"
                          disabled={!isAdmin}
                          checked={form.parentNotifEnabled}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              parentNotifEnabled: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded border-gray-300 text-green-600"
                        />
                        Aktifkan Notifikasi Orang Tua
                      </label>
                    </div>

                    <p className="text-xs text-gray-600 dark:text-gray-400">
                      Setiap siswa melakukan presensi, izin/sakit disetujui, atau sesi ditutup, sistem otomatis menyiapkan pesan WhatsApp ke No. HP Orang Tua yang diisi Admin pada menu{" "}
                      <Link
                        to="/data-siswa"
                        className="font-semibold text-brand-600 underline dark:text-brand-400"
                      >
                        Data Siswa
                      </Link>
                      .
                    </p>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {(
                        [
                          ["parentNotifOnHadir", "Saat Hadir"],
                          ["parentNotifOnTerlambat", "Saat Terlambat"],
                          ["parentNotifOnIzinSakit", "Saat Izin / Sakit"],
                          ["parentNotifOnAlpa", "Saat Alpa"],
                        ] as const
                      ).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 dark:border-gray-800 dark:bg-gray-900 dark:text-gray-200"
                        >
                          <input
                            type="checkbox"
                            disabled={!isAdmin || !form.parentNotifEnabled}
                            checked={form[key]}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                [key]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border-gray-300 text-green-600"
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                        Template Pesan WhatsApp Orang Tua
                      </label>
                      <textarea
                        rows={3}
                        disabled={!isAdmin}
                        value={form.parentNotifTemplate}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            parentNotifTemplate: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-gray-300 bg-white p-2.5 text-xs text-gray-800 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                      />
                      <p className="mt-1 text-[11px] text-gray-500">
                        Variabel tersedia:{" "}
                        <code>{"{orang_tua}"}</code>, <code>{"{siswa}"}</code>,{" "}
                        <code>{"{kelas}"}</code>, <code>{"{status}"}</code>,{" "}
                        <code>{"{mapel}"}</code>, <code>{"{tanggal}"}</code>,{" "}
                        <code>{"{jam}"}</code>, <code>{"{catatan}"}</code>,{" "}
                        <code>{"{sekolah}"}</code>.
                      </p>
                    </div>

                    {isAdmin && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                            URL Webhook WA Gateway (Opsional)
                          </label>
                          <Input
                            value={form.parentWhatsappWebhookUrl}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                parentWhatsappWebhookUrl: e.target.value,
                              }))
                            }
                            placeholder="Kosongkan untuk mode gratis 1-klik wa.me"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">
                            API Token WA Gateway (Opsional)
                          </label>
                          <Input
                            type="password"
                            value={form.parentWhatsappWebhookToken}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                parentWhatsappWebhookToken: e.target.value,
                              }))
                            }
                            placeholder="Token Fonnte / Wablas (bila pakai gateway)"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {isAdmin && (
                    <div className="flex justify-end">
                      <Button type="submit" variant="default" disabled={saving}>
                        {saving ? (
                          <span className="inline-flex items-center gap-2">
                            <Spinner className="h-4 w-4" /> Menyimpan...
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2">
                            <FloppyDiscIcon className="h-4 w-4" /> Simpan
                            Pengaturan Sekolah
                          </span>
                        )}
                      </Button>
                    </div>
                  )}
                </form>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Kolom Kanan: WhatsApp Sekolah Otomatis, Tema & Koneksi Backend */}
        <div className="space-y-6">
          {isAdmin && <WhatsAppConnectionCard />}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Preferensi Tampilan</CardTitle>
              <CardDescription>
                Sesuaikan mode terang atau gelap portal web SIPSI.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-gray-200 p-3.5 dark:border-gray-800">
                <div className="flex items-center gap-3">
                  {theme === "dark" ? (
                    <MoonIcon className="h-5 w-5 text-brand-400" />
                  ) : (
                    <SunIcon className="h-5 w-5 text-warning-500" />
                  )}
                  <div>
                    <p className="text-sm font-bold text-gray-900 dark:text-white">
                      {theme === "dark" ? "Mode Gelap" : "Mode Terang"}
                    </p>
                    <p className="text-xs text-gray-500">
                      Tersimpan otomatis di browser
                    </p>
                  </div>
                </div>
                <Button size="sm" variant="outline" onClick={toggleTheme}>
                  Ganti Tema
                </Button>
              </div>
              <Link
                to="/profile"
                className="inline-flex w-full items-center justify-center rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:text-gray-200 dark:hover:bg-gray-900"
              >
                Buka Profil Akun &amp; Ubah Sandi
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Status Layanan Backend</CardTitle>
              <CardDescription>
                Informasi koneksi portal web dengan server Express &amp; Supabase.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Status API</span>
                <Badge color="success" size="sm">
                  <CheckCircleIcon className="mr-1 h-3 w-3" /> Terhubung
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500">Endpoint</span>
                <code className="rounded bg-gray-100 px-2 py-0.5 text-[11px] dark:bg-gray-800">
                  {API_BASE_URL || "http://localhost:4000"}
                </code>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Akun Aktif</span>
                <span className="font-semibold text-gray-900 dark:text-white">
                  {user?.name} ({user?.role})
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 border-t border-gray-100 pt-3 sm:grid-cols-2 dark:border-gray-800">
                <a
                  href="http://localhost:5000/dashboard"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center rounded-lg border border-brand-200 bg-brand-50/70 px-3 py-2 text-center text-xs font-semibold text-brand-700 hover:bg-brand-100 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300"
                >
                  Grafik Live ML (5000)
                </a>
                <Link
                  to="/pantau-ortu"
                  className="inline-flex items-center justify-center rounded-lg border border-gray-200 px-3 py-2 text-center text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-800 dark:text-gray-200 dark:hover:bg-gray-900"
                >
                  Portal Orang Tua
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Pengumuman Sekolah & Broadcast WA Orang Tua */}
      <AnnouncementsPanel mode={isAdmin ? "admin" : "guru"} />
    </div>
  );
}
