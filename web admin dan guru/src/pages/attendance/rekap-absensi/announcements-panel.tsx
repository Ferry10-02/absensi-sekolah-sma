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
import { Textarea } from "@/components/ui/textarea";
import { useAuth, useToast } from "@/contexts";
import {
  BellIcon,
  CheckCircleIcon,
  PlusIcon,
  RegenerateIcon,
  SendIcon,
  TrashBinIcon,
  UsersIcon,
} from "@/icons";
import { fetchAdminClasses } from "@/services/admin-academic-api";
import {
  createAnnouncementApi,
  deleteAnnouncementApi,
  fetchAnnouncements,
  type AnnouncementPriority,
  type SchoolAnnouncementItem,
} from "@/services/admin-attendance-api";
import { fetchGuruClasses } from "@/services/guru-api";
import { useCallback, useEffect, useState } from "react";

interface AnnouncementsPanelProps {
  mode: "admin" | "guru";
}

interface ClassOption {
  id: string;
  name: string;
}

function formatDateTimeId(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function AnnouncementsPanel({ mode }: AnnouncementsPanelProps) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [items, setItems] = useState<SchoolAnnouncementItem[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Dialog Buat Pengumuman
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [priority, setPriority] = useState<AnnouncementPriority>("normal");
  const [targetClassId, setTargetClassId] = useState<string>("ALL");
  const [sendToStudents, setSendToStudents] = useState(true);
  const [sendToParentsWa, setSendToParentsWa] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const list = await fetchAnnouncements(mode, signal);
        setItems(list);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          toast({
            variant: "error",
            title: "Gagal memuat pengumuman",
            description:
              err instanceof Error ? err.message : "Terjadi kesalahan server.",
          });
        }
      } finally {
        setLoading(false);
      }
    },
    [mode, toast],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);

    // Muat daftar kelas untuk opsi target pengumuman
    if (mode === "admin") {
      fetchAdminClasses({ limit: 100 }, controller.signal)
        .then((res) =>
          setClasses(res.map((c) => ({ id: c.id, name: c.name }))),
        )
        .catch(() => {
          // Abaikan jika gagal memuat daftar kelas
        });
    } else {
      fetchGuruClasses(controller.signal)
        .then((res) =>
          setClasses(res.data.map((c) => ({ id: c.id, name: c.name }))),
        )
        .catch(() => {
          // Abaikan jika gagal memuat daftar kelas
        });
    }

    return () => controller.abort();
  }, [loadData, mode]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 3) {
      toast({
        variant: "error",
        title: "Judul pengumuman terlalu pendek",
        description: "Minimal 3 karakter.",
      });
      return;
    }
    if (content.trim().length < 5) {
      toast({
        variant: "error",
        title: "Isi pengumuman terlalu pendek",
        description: "Minimal 5 karakter.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await createAnnouncementApi(mode, {
        title: title.trim(),
        content: content.trim(),
        priority,
        targetClassId: targetClassId === "ALL" ? null : targetClassId,
        sendToStudents,
        sendToParentsWa,
      });

      setItems((prev) => [created, ...prev]);
      setOpen(false);
      setTitle("");
      setContent("");
      setPriority("normal");
      setTargetClassId("ALL");

      toast({
        variant: "success",
        title: "Pengumuman Berhasil Dipublikasikan",
        description: `Terkirim ke ${created.studentRecipientCount} HP siswa & ${created.waSentCount} WhatsApp orang tua.`,
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal membuat pengumuman",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan server.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(item: SchoolAnnouncementItem) {
    setDeletingId(item.id);
    try {
      await deleteAnnouncementApi(mode, item.id);
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      toast({
        variant: "info",
        title: "Pengumuman dihapus",
        description: `"${item.title}" telah dihapus dari daftar pengumuman.`,
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal menghapus pengumuman",
        description:
          err instanceof Error ? err.message : "Tidak memiliki izin.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <BellIcon className="h-5 w-5 text-royal-600 dark:text-royal-400" />
            Pengumuman Sekolah &amp; Broadcast WA Orang Tua
          </CardTitle>
          <CardDescription>
            Publikasikan info libur, ujian, atau himbauan resmi — langsung
            muncul di HP Siswa, Portal Orang Tua, dan dikirim via WhatsApp Bot
            sekolah.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RegenerateIcon className="mr-1.5 h-4 w-4" />
            Muat Ulang
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => setOpen(true)}
          >
            <PlusIcon className="mr-1.5 h-4 w-4" />
            Buat Pengumuman
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-gray-500">
            <Spinner className="h-4 w-4" /> Memuat daftar pengumuman...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 p-6 text-center dark:border-gray-800 dark:bg-gray-900/30">
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
              Belum ada pengumuman sekolah
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Klik <strong>Buat Pengumuman</strong> untuk menyiarkan informasi
              ke HP siswa dan WhatsApp orang tua.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.slice(0, 8).map((item) => {
              const canDelete =
                mode === "admin" || item.authorProfileId === user?.id;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-gray-200/90 bg-white p-4 transition-colors hover:border-royal-200 dark:border-gray-800 dark:bg-white/3"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="light"
                          color={
                            item.priority === "penting" ? "error" : "info"
                          }
                          size="sm"
                        >
                          {item.priority === "penting" ? "PENTING" : "Informasi"}
                        </Badge>
                        <Badge variant="light" color="gray" size="sm">
                          {item.targetClassName}
                        </Badge>
                        <span className="text-[11px] text-gray-400">
                          {formatDateTimeId(item.createdAt)}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                        {item.title}
                      </h4>
                      <p className="whitespace-pre-line text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                        {item.content}
                      </p>
                    </div>

                    {canDelete && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={deletingId === item.id}
                        onClick={() => void handleDelete(item)}
                        className="shrink-0 text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-500/10"
                      >
                        <TrashBinIcon className="h-4 w-4" />
                      </Button>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-gray-100 pt-2.5 text-[11px] text-gray-500 dark:border-gray-800 dark:text-gray-400">
                    <span>
                      Oleh:{" "}
                      <strong className="text-gray-700 dark:text-gray-200">
                        {item.authorName}
                      </strong>{" "}
                      ({item.authorRole === "admin" ? "Admin" : "Guru"})
                    </span>
                    <span className="inline-flex items-center gap-1 text-royal-600 dark:text-royal-400">
                      <UsersIcon className="h-3.5 w-3.5" />
                      HP Siswa: {item.studentRecipientCount}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <CheckCircleIcon className="h-3.5 w-3.5" />
                      WA Ortu: {item.waSentCount}/{item.parentPhoneCount}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {/* Modal Buat Pengumuman */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Buat Pengumuman Sekolah</DialogTitle>
            <DialogDescription>
              Pengumuman akan tampil di aplikasi HP Siswa, Portal Orang Tua, dan
              dapat langsung di-broadcast ke WhatsApp Orang Tua.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                Judul Pengumuman
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Jadwal Penilaian Akhir Semester (PAS) Ganjil"
                maxLength={140}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Target Penerima
                </label>
                <select
                  value={targetClassId}
                  onChange={(e) => setTargetClassId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="ALL">Seluruh Sekolah (Semua Kelas)</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Khusus Kelas {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                  Prioritas
                </label>
                <select
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as AnnouncementPriority)
                  }
                  className="h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900"
                >
                  <option value="normal">Informasi Biasa</option>
                  <option value="penting">Penting / Mendesak</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                Isi Pengumuman
              </label>
              <Textarea
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Tuliskan detail pengumuman dengan jelas (tanggal, waktu, dan himbauan untuk siswa/orang tua)..."
                maxLength={2000}
                required
              />
            </div>

            <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50/70 p-3 dark:border-gray-800 dark:bg-gray-900/40">
              <p className="text-xs font-bold text-gray-700 dark:text-gray-200">
                Saluran Pengiriman Otomatis
              </p>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  checked={sendToStudents}
                  onChange={(e) => setSendToStudents(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-royal-600"
                />
                Kirim Notifikasi Pop-Up (Heads-Up) ke HP Siswa
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-gray-700 dark:text-gray-300">
                <input
                  type="checkbox"
                  checked={sendToParentsWa}
                  onChange={(e) => setSendToParentsWa(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-emerald-600"
                />
                Broadcast via WhatsApp Bot ke No. WA Orang Tua terdaftar
              </label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={submitting}
              >
                Batal
              </Button>
              <Button type="submit" variant="default" disabled={submitting}>
                {submitting ? (
                  <span className="inline-flex items-center gap-2">
                    <Spinner className="h-4 w-4" /> Mengirim...
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2">
                    <SendIcon className="h-4 w-4" /> Publikasikan Sekarang
                  </span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
