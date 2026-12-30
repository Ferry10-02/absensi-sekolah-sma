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
import { useToast } from "@/contexts";
import {
  BellIcon,
  CallIcon,
  CheckCircleIcon,
  PlusIcon,
  RegenerateIcon,
  SendIcon,
} from "@/icons";
import {
  fetchAdminStudents,
  type AdminStudentItem,
} from "@/services/admin-academic-api";
import {
  fetchParentNotifications,
  markParentNotificationSentApi,
  sendManualAdminParentNotification,
  type ParentNotifDeliveryStatus,
  type ParentNotificationLogItem,
} from "@/services/admin-attendance-api";
import { formatIndonesianDate, getLocalIsoDate } from "@/utils";
import { useCallback, useEffect, useState } from "react";

interface ParentNotificationsPanelProps {
  mode: "admin" | "guru";
}

const DELIVERY_META: Record<
  ParentNotifDeliveryStatus,
  { label: string; color: "warning" | "success" | "info" | "error" | "gray" }
> = {
  siap_kirim_wa: { label: "Siap Kirim WA", color: "warning" },
  terkirim_otomatis: { label: "Terkirim Otomatis", color: "success" },
  terkirim_manual: { label: "Terkirim via WA", color: "success" },
  gagal_gateway: { label: "Gagal Gateway", color: "error" },
  no_hp_kosong: { label: "No. WA Belum Diisi", color: "gray" },
};

const ATTENDANCE_META: Record<
  ParentNotificationLogItem["attendanceStatus"],
  { label: string; color: "success" | "warning" | "info" | "error" }
> = {
  hadir: { label: "Hadir", color: "success" },
  terlambat: { label: "Terlambat", color: "warning" },
  izin: { label: "Izin", color: "info" },
  sakit: { label: "Sakit", color: "info" },
  tidak_hadir: { label: "Alpa", color: "error" },
};

const SOURCE_LABEL: Record<ParentNotificationLogItem["triggerSource"], string> = {
  check_in_mobile: "Check-in HP Siswa",
  manual_guru: "Input Guru",
  sesi_selesai: "Sesi Selesai",
  persetujuan_izin: "Persetujuan Izin/Sakit",
  manual_admin: "Kirim Manual Admin",
};

export function ParentNotificationsPanel({
  mode,
}: ParentNotificationsPanelProps) {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | ParentNotifDeliveryStatus
  >("ALL");
  const [items, setItems] = useState<ParentNotificationLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal Kirim / Isi Kontak Orang Tua (Khusus Admin)
  const [modalOpen, setModalOpen] = useState(false);
  const [students, setStudents] = useState<AdminStudentItem[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [attendanceStatus, setAttendanceStatus] = useState<
    "hadir" | "terlambat" | "izin" | "sakit" | "tidak_hadir"
  >("hadir");
  const [subjectName, setSubjectName] = useState("Presensi Harian Sekolah");
  const [date, setDate] = useState(() => getLocalIsoDate());
  const [notes, setNotes] = useState("");
  const [sendingManual, setSendingManual] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchParentNotifications(mode, statusFilter);
      setItems(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat log notifikasi orang tua.",
      );
    } finally {
      setLoading(false);
    }
  }, [mode, statusFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  async function openManualModal() {
    setModalOpen(true);
    setNotes("");
    if (students.length === 0) {
      setLoadingStudents(true);
      try {
        const list = await fetchAdminStudents({ limit: 100 });
        setStudents(list);
        if (list.length > 0) {
          setSelectedStudentId(list[0].id);
          setParentName(list[0].parentName || "");
          setParentPhone(list[0].parentPhone || "");
        }
      } catch {
        // Biarkan kosong jika gagal memuat
      } finally {
        setLoadingStudents(false);
      }
    }
  }

  function handleStudentSelect(studentId: string) {
    setSelectedStudentId(studentId);
    const found = students.find((s) => s.id === studentId);
    if (found) {
      setParentName(found.parentName || "");
      setParentPhone(found.parentPhone || "");
    }
  }

  async function handleSendManual(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedStudentId) return;
    setSendingManual(true);
    try {
      const created = await sendManualAdminParentNotification({
        studentId: selectedStudentId,
        attendanceStatus,
        subjectName: subjectName.trim() || "Presensi Sekolah",
        date,
        notes: notes.trim(),
        parentName: parentName.trim(),
        parentPhone: parentPhone.trim(),
      });
      toast({
        variant: "success",
        title:
          created.deliveryStatus === "terkirim_otomatis"
            ? "Notifikasi WA Terkirim Otomatis"
            : "Notifikasi Orang Tua Dibuat",
        description:
          created.deliveryStatus === "no_hp_kosong"
            ? "Log tersimpan, namun No. WA Orang Tua masih kosong."
            : `Pesan untuk orang tua ${created.studentName} siap dikirim (dan data kontak orang tua ikut tersimpan).`,
      });
      setModalOpen(false);
      await loadLogs();
      if (
        created.whatsappUrl &&
        created.deliveryStatus === "siap_kirim_wa"
      ) {
        window.open(created.whatsappUrl, "_blank", "noopener,noreferrer");
        await markParentNotificationSentApi(mode, created.id).catch(() => {});
        await loadLogs();
      }
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal Mengirim Notifikasi Orang Tua",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan server.",
      });
    } finally {
      setSendingManual(false);
    }
  }

  async function handleOpenWhatsapp(item: ParentNotificationLogItem) {
    if (!item.whatsappUrl) return;
    window.open(item.whatsappUrl, "_blank", "noopener,noreferrer");
    if (
      item.deliveryStatus === "siap_kirim_wa" ||
      item.deliveryStatus === "gagal_gateway"
    ) {
      try {
        await markParentNotificationSentApi(mode, item.id);
        await loadLogs();
      } catch {
        // Abaikan jika gagal menandai
      }
    }
  }

  const readyCount = items.filter(
    (i) => i.deliveryStatus === "siap_kirim_wa",
  ).length;

  return (
    <Card className="border-gray-200 dark:border-gray-800">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <BellIcon className="h-4 w-4 text-brand-600" />
            <CardTitle className="text-base font-bold">
              Notifikasi Orang Tua Saat Absensi (WhatsApp)
            </CardTitle>
            {readyCount > 0 && (
              <Badge color="warning" size="sm">
                {readyCount} Siap Kirim WA
              </Badge>
            )}
          </div>
          <CardDescription>
            {mode === "admin"
              ? "Tercatat otomatis setiap kali siswa presensi, sesi ditutup, atau izin disetujui. Admin dapat mengisi nomor WA orang tua & mengirim langsung."
              : "Riwayat pemberitahuan kehadiran ke orang tua siswa kelas Anda, siap kirim 1 klik lewat WhatsApp."}
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === "admin" && (
            <Button
              size="sm"
              variant="default"
              onClick={() => void openManualModal()}
            >
              <PlusIcon className="mr-1.5 h-4 w-4" />
              Kirim / Isi WA Ortu
            </Button>
          )}
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as "ALL" | ParentNotifDeliveryStatus,
              )
            }
            className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-xs dark:border-gray-700 dark:bg-gray-900"
          >
            <option value="ALL">Semua Status</option>
            <option value="siap_kirim_wa">Siap Kirim WA</option>
            <option value="terkirim_otomatis">Terkirim Otomatis</option>
            <option value="terkirim_manual">Terkirim Manual</option>
            <option value="no_hp_kosong">No. WA Belum Diisi</option>
          </select>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void loadLogs()}
            disabled={loading}
          >
            <RegenerateIcon className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-gray-500">
            <Spinner className="h-4 w-4" /> Memuat notifikasi orang tua...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900/40 dark:text-gray-400">
            Belum ada notifikasi orang tua yang tercatat. Notifikasi otomatis muncul setiap siswa check-in presensi atau saat Admin mengirim notifikasi manual.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {items.slice(0, 12).map((item) => {
              const delMeta = DELIVERY_META[item.deliveryStatus];
              const attMeta = ATTENDANCE_META[item.attendanceStatus];
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-xs dark:border-gray-800 dark:bg-gray-900/60"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-gray-900 dark:text-white">
                          {item.studentName}{" "}
                          <span className="font-normal text-gray-500">
                            ({item.className})
                          </span>
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
                          <CallIcon className="h-3.5 w-3.5 text-success-600" />
                          <span>
                            <strong>{item.parentName}</strong> ·{" "}
                            {item.parentPhone || (
                              <span className="text-red-500">
                                Belum ada No. WA
                              </span>
                            )}
                          </span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge color={attMeta.color} size="sm">
                          {attMeta.label}
                        </Badge>
                        <Badge color={delMeta.color} size="sm">
                          {delMeta.label}
                        </Badge>
                      </div>
                    </div>

                    <p className="rounded-lg bg-gray-50 p-2.5 text-xs leading-relaxed text-gray-700 dark:bg-gray-800/70 dark:text-gray-300">
                      {item.message}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
                      <span>
                        {item.subjectName} · {formatIndonesianDate(item.date)}{" "}
                        {item.timeLabel} WIB
                      </span>
                      <span>{SOURCE_LABEL[item.triggerSource]}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-gray-100 pt-2.5 dark:border-gray-800">
                    <span className="text-[11px] text-gray-500">
                      {item.gatewayResponse}
                    </span>
                    {item.whatsappUrl ? (
                      <Button
                        size="xs"
                        variant={
                          item.deliveryStatus === "siap_kirim_wa" ||
                          item.deliveryStatus === "gagal_gateway"
                            ? "default"
                            : "outline"
                        }
                        className={
                          item.deliveryStatus === "siap_kirim_wa" ||
                          item.deliveryStatus === "gagal_gateway"
                            ? "bg-green-600 text-white hover:bg-green-700"
                            : ""
                        }
                        onClick={() => void handleOpenWhatsapp(item)}
                      >
                        {item.deliveryStatus === "terkirim_manual" ||
                        item.deliveryStatus === "terkirim_otomatis" ? (
                          <>
                            <CheckCircleIcon className="mr-1 h-3.5 w-3.5" />
                            Kirim Ulang WA
                          </>
                        ) : (
                          <>
                            <SendIcon className="mr-1 h-3.5 w-3.5" />
                            Kirim WhatsApp
                          </>
                        )}
                      </Button>
                    ) : (
                      <span className="text-[11px] font-semibold text-red-500">
                        Isi No. WA di Data Siswa
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* Modal Admin: Isi Kontak Orang Tua & Kirim Notifikasi Langsung */}
      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          if (!open && !sendingManual) setModalOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Kirim &amp; Atur Notifikasi Orang Tua</DialogTitle>
            <DialogDescription>
              Pilih siswa, perbarui Nama / No. WhatsApp Orang Tua bila perlu (otomatis tersimpan ke Data Siswa), lalu kirim notifikasi kehadiran.
            </DialogDescription>
          </DialogHeader>

          {loadingStudents ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-gray-500">
              <Spinner className="h-4 w-4" /> Memuat daftar siswa...
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleSendManual(e)}
              className="space-y-3.5 py-2"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Pilih Siswa
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => handleStudentSelect(e.target.value)}
                  required
                  className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} ({st.className}) — NIS {st.nis}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-green-200 bg-green-50/50 p-3 sm:grid-cols-2 dark:border-green-500/20 dark:bg-green-500/5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Nama Orang Tua / Wali
                  </label>
                  <Input
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder="Contoh: Bapak Budi Santoso"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    No. WhatsApp Orang Tua
                  </label>
                  <Input
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Status Kehadiran
                  </label>
                  <select
                    value={attendanceStatus}
                    onChange={(e) =>
                      setAttendanceStatus(
                        e.target.value as
                          | "hadir"
                          | "terlambat"
                          | "izin"
                          | "sakit"
                          | "tidak_hadir",
                      )
                    }
                    className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                  >
                    <option value="hadir">Hadir</option>
                    <option value="terlambat">Terlambat</option>
                    <option value="izin">Izin</option>
                    <option value="sakit">Sakit</option>
                    <option value="tidak_hadir">Alpa (Tidak Hadir)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Tanggal
                  </label>
                  <Input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Mata Pelajaran / Keterangan Sesi
                </label>
                <Input
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="Matematika Wajib"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Catatan Tambahan (Opsional)
                </label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Mohon konfirmasi ketidakhadiran ananda."
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={sendingManual}
                  onClick={() => setModalOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="default"
                  disabled={sendingManual}
                  className="bg-green-600 text-white hover:bg-green-700"
                >
                  {sendingManual ? (
                    <span className="inline-flex items-center gap-2">
                      <Spinner className="h-4 w-4" /> Memproses...
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <SendIcon className="h-4 w-4" /> Simpan &amp; Kirim WA
                    </span>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
