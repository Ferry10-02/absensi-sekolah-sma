import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  CheckCircleIcon,
  EyeIcon,
  LinkIcon,
  OctagonAlertIcon,
  RegenerateIcon,
} from "@/icons";
import {
  fetchAdminLeaveRequests,
  fetchGuruLeaveRequests,
  reviewAdminLeaveRequest,
  reviewGuruLeaveRequest,
  type LeaveRequestItem,
  type LeaveRequestStatus,
} from "@/services/admin-attendance-api";
import { formatIndonesianDate } from "@/utils";
import { useCallback, useEffect, useState } from "react";

interface LeaveRequestsPanelProps {
  mode: "guru" | "admin";
  onReviewed?: () => void;
}

const STATUS_META: Record<
  LeaveRequestStatus,
  { label: string; color: "warning" | "success" | "error" }
> = {
  menunggu: { label: "Menunggu", color: "warning" },
  disetujui: { label: "Disetujui", color: "success" },
  ditolak: { label: "Ditolak", color: "error" },
};

export function LeaveRequestsPanel({
  mode,
  onReviewed,
}: LeaveRequestsPanelProps) {
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<"ALL" | LeaveRequestStatus>(
    "ALL",
  );
  const [items, setItems] = useState<LeaveRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reviewTarget, setReviewTarget] = useState<{
    item: LeaveRequestItem;
    decision: "disetujui" | "ditolak";
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<{
    studentName: string;
    date: string;
    src: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data =
        mode === "guru"
          ? await fetchGuruLeaveRequests(statusFilter)
          : await fetchAdminLeaveRequests(statusFilter);
      setItems(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat pengajuan izin/sakit siswa.",
      );
    } finally {
      setLoading(false);
    }
  }, [mode, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const pendingCount = items.filter((i) => i.status === "menunggu").length;

  async function handleConfirmReview() {
    if (!reviewTarget) return;
    setSubmitting(true);
    try {
      const reviewFn =
        mode === "guru" ? reviewGuruLeaveRequest : reviewAdminLeaveRequest;
      const updated = await reviewFn(reviewTarget.item.id, {
        decision: reviewTarget.decision,
        reviewNotes: reviewNotes.trim(),
      });
      toast({
        variant: updated.status === "disetujui" ? "success" : "info",
        title:
          updated.status === "disetujui"
            ? "Pengajuan Disetujui"
            : "Pengajuan Ditolak",
        description:
          updated.status === "disetujui"
            ? `${updated.studentName} ditandai ${updated.type.toUpperCase()} (${updated.syncedSessionCount} sesi tersinkron) dan notifikasi telah dikirim ke HP siswa.`
            : `Notifikasi penolakan untuk ${updated.studentName} telah dikirim ke HP siswa.`,
      });
      setReviewTarget(null);
      setReviewNotes("");
      await loadData();
      onReviewed?.();
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal Memproses Pengajuan",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan server.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card className="border-gray-200 dark:border-gray-800">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CardTitle className="text-base font-bold">
              Pengajuan Izin &amp; Sakit Siswa (Mobile)
            </CardTitle>
            {pendingCount > 0 && (
              <Badge color="warning" size="sm">
                {pendingCount} Menunggu
              </Badge>
            )}
          </div>
          <CardDescription>
            {mode === "guru"
              ? "Tinjau permohonan izin/sakit dari aplikasi HP siswa. Persetujuan otomatis memperbarui status sesi aktif & mengirim notifikasi HP."
              : "Pemantauan seluruh permohonan izin/sakit siswa lintas kelas yang masuk dari aplikasi SIPSI Student."}
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["ALL", "menunggu", "disetujui", "ditolak"] as const).map((st) => (
            <Button
              key={st}
              size="sm"
              variant={statusFilter === st ? "default" : "outline"}
              onClick={() => setStatusFilter(st)}
            >
              {st === "ALL" ? "Semua" : STATUS_META[st].label}
            </Button>
          ))}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RegenerateIcon className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-gray-500">
            <Spinner className="h-4 w-4" /> Memuat daftar pengajuan izin/sakit...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-error-200 bg-error-50 p-4 text-sm text-error-700 dark:border-error-500/30 dark:bg-error-500/10 dark:text-error-300">
            {error}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/70 px-4 py-8 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900/40 dark:text-gray-400">
            Belum ada pengajuan izin atau sakit siswa untuk filter ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {items.map((item) => {
              const stMeta = STATUS_META[item.status];
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-xs transition hover:border-brand-300 dark:border-gray-800 dark:bg-gray-900/60"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-gray-900 dark:text-white">
                          {item.studentName}{" "}
                          <span className="font-normal text-gray-500">
                            ({item.studentNis})
                          </span>
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Kelas {item.className} · Tanggal{" "}
                          <strong className="text-gray-700 dark:text-gray-200">
                            {formatIndonesianDate(item.date)}
                          </strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge color="info" size="sm">
                          {item.type === "sakit" ? "Sakit" : "Izin"}
                        </Badge>
                        <Badge color={stMeta.color} size="sm">
                          {stMeta.label}
                        </Badge>
                      </div>
                    </div>

                    <p className="rounded-lg bg-gray-50 p-2.5 text-xs leading-relaxed text-gray-700 dark:bg-gray-800/70 dark:text-gray-300">
                      &ldquo;{item.reason}&rdquo;
                    </p>

                    {item.attachmentUrl &&
                      (item.attachmentUrl.startsWith("data:image/") ? (
                        <div className="space-y-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPhoto({
                                studentName: item.studentName,
                                date: item.date,
                                src: item.attachmentUrl,
                              })
                            }
                            className="group relative block w-full overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700"
                          >
                            <img
                              src={item.attachmentUrl}
                              alt={`Foto surat ${item.studentName}`}
                              className="h-32 w-full object-cover transition group-hover:scale-[1.02]"
                            />
                            <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white">
                              <span>Foto Surat dari Galeri HP</span>
                              <span className="inline-flex items-center gap-1">
                                <EyeIcon className="h-3.5 w-3.5" /> Perbesar
                              </span>
                            </span>
                          </button>
                        </div>
                      ) : (
                        <a
                          href={item.attachmentUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                        >
                          <LinkIcon className="h-3.5 w-3.5" />
                          Lihat Lampiran / Surat Keterangan
                        </a>
                      ))}

                    {item.reviewedByName && (
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        Ditinjau oleh <strong>{item.reviewedByName}</strong>
                        {item.reviewNotes ? ` · "${item.reviewNotes}"` : ""}
                      </p>
                    )}
                  </div>

                  {item.status === "menunggu" && (
                    <div className="flex items-center justify-end gap-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-error-300 text-error-600 hover:bg-error-50 dark:border-error-500/40 dark:text-error-400"
                        onClick={() => {
                          setReviewNotes("");
                          setReviewTarget({ item, decision: "ditolak" });
                        }}
                      >
                        <OctagonAlertIcon className="mr-1.5 h-3.5 w-3.5" />
                        Tolak
                      </Button>
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => {
                          setReviewNotes("");
                          setReviewTarget({ item, decision: "disetujui" });
                        }}
                      >
                        <CheckCircleIcon className="mr-1.5 h-3.5 w-3.5" />
                        Setujui
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <Dialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => {
          if (!open && !submitting) setReviewTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewTarget?.decision === "disetujui"
                ? "Setujui Pengajuan Siswa"
                : "Tolak Pengajuan Siswa"}
            </DialogTitle>
            <DialogDescription>
              {reviewTarget
                ? `${reviewTarget.item.studentName} (${reviewTarget.item.className}) — ${reviewTarget.item.type === "sakit" ? "Sakit" : "Izin"} tanggal ${formatIndonesianDate(reviewTarget.item.date)}.`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-gray-700 dark:text-gray-300">
                Catatan untuk Siswa (opsional)
              </label>
              <Input
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder={
                  reviewTarget?.decision === "disetujui"
                    ? "Misal: Semoga lekas sembuh, susul tugas setelah masuk."
                    : "Misal: Mohon lampirkan surat keterangan resmi."
                }
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setReviewTarget(null)}
              disabled={submitting}
            >
              Batal
            </Button>
            <Button
              variant={
                reviewTarget?.decision === "disetujui" ? "default" : "destructive"
              }
              onClick={() => void handleConfirmReview()}
              disabled={submitting}
            >
              {submitting ? (
                <span className="inline-flex items-center gap-2">
                  <Spinner className="h-4 w-4" /> Memproses...
                </span>
              ) : reviewTarget?.decision === "disetujui" ? (
                "Ya, Setujui & Kirim Notifikasi"
              ) : (
                "Ya, Tolak & Kirim Notifikasi"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lightbox Pratinjau Foto Surat dari Galeri Siswa */}
      <Dialog
        open={Boolean(previewPhoto)}
        onOpenChange={(open) => {
          if (!open) setPreviewPhoto(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              Foto Surat Izin / Sakit — {previewPhoto?.studentName}
            </DialogTitle>
            <DialogDescription>
              {previewPhoto
                ? `Tanggal pengajuan: ${formatIndonesianDate(previewPhoto.date)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {previewPhoto && (
            <div className="overflow-hidden rounded-xl border border-gray-200 bg-gray-950/90 dark:border-gray-800">
              <img
                src={previewPhoto.src}
                alt={`Lampiran surat ${previewPhoto.studentName}`}
                className="max-h-[65vh] w-full object-contain"
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewPhoto(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
