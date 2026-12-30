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
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/contexts";
import {
  BrainIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  DocIcon,
  LinkIcon,
  OctagonAlertIcon,
  PlusIcon,
  RegenerateIcon,
  SearchIcon,
  SendIcon,
  ShareIcon,
  SparkIcon,
  TrashBinIcon,
  UsersIcon,
} from "@/icons";
import { fetchGuruClasses } from "@/services/guru-api";
import {
  createGuruTaskApi,
  deleteGuruTaskApi,
  fetchGuruTasks,
  fetchGuruTaskSubmissions,
  finalizeGuruGradeApi,
  runAiGradeAllSubmissionsApi,
  runAiGradeSubmissionApi,
  shareAllTaskGradesApi,
  toggleShareSingleGradeApi,
  updateGuruTaskApi,
  type GuruTaskItem,
  type GuruTaskSubmissionsResponse,
  type TaskSubmissionStudentRow,
} from "@/services/guru-task-api";
import type { GuruClassItem } from "@/types/guru";
import { cn, formatIndonesianNumber } from "@/utils";
import { useEffect, useMemo, useRef, useState } from "react";

interface CreateTaskForm {
  classId: string;
  subjectId: string;
  title: string;
  description: string;
  answerKey: string;
  dueDate: string;
  maxScore: number;
}

function defaultDueDateLocal(): string {
  const dt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T23:59`;
}

function formatDateTimeId(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function computeInitialDraft(row: TaskSubmissionStudentRow | null): {
  score: string;
  feedback: string;
} {
  const sub = row?.submission;
  if (!sub) return { score: "", feedback: "" };
  const resolvedScore =
    sub.finalScore !== null
      ? String(sub.finalScore)
      : sub.aiGrading
        ? String(sub.aiGrading.score)
        : "";
  const resolvedFeedback =
    sub.teacherFeedback || sub.aiGrading?.summaryFeedback || "";
  return { score: resolvedScore, feedback: resolvedFeedback };
}

export default function TugasGuruPage() {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<GuruTaskItem[]>([]);
  const [classes, setClasses] = useState<GuruClassItem[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [classFilter, setClassFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Detail Pengumpulan Tugas terpilih
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detail, setDetail] = useState<GuruTaskSubmissionsResponse | null>(
    null,
  );
  const [detailNonce, setDetailNonce] = useState(0);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    null,
  );

  // Form Nilai Manual / Konfirmasi Guru (per siswa)
  const [gradeScore, setGradeScore] = useState<string>("");
  const [gradeFeedback, setGradeFeedback] = useState<string>("");
  const isEditingFormRef = useRef(false);

  const [aiRunningStudentId, setAiRunningStudentId] = useState<string | null>(
    null,
  );
  const [aiBatchRunning, setAiBatchRunning] = useState(false);
  const [sharingAll, setSharingAll] = useState(false);
  const [togglingShare, setTogglingShare] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savingAndSharing, setSavingAndSharing] = useState(false);
  const [showAnswerKey, setShowAnswerKey] = useState(false);

  // Modal Buat Tugas Baru
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateTaskForm>(() => ({
    classId: "",
    subjectId: "",
    title: "",
    description: "",
    answerKey: "",
    dueDate: defaultDueDateLocal(),
    maxScore: 100,
  }));
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Konfirmasi Hapus Tugas
  const [deleteTarget, setDeleteTarget] = useState<GuruTaskItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Muat daftar tugas & kelas diampu
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchGuruTasks(controller.signal),
      fetchGuruClasses(controller.signal),
    ])
      .then(([taskList, classesRes]) => {
        if (controller.signal.aborted) return;
        setTasks(taskList);
        setClasses(classesRes.data);
        setSelectedTaskId((prev) => {
          if (prev && taskList.some((t) => t.id === prev)) return prev;
          return taskList[0]?.id ?? null;
        });
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Gagal memuat daftar tugas.",
        );
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setRefreshing(false);
      });

    return () => controller.abort();
  }, [reloadNonce]);

  // Muat daftar pengumpulan siswa untuk tugas yang sedang dipilih
  useEffect(() => {
    if (!selectedTaskId) return;

    const controller = new AbortController();
    fetchGuruTaskSubmissions(selectedTaskId, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setDetail(res);
        setDetailError(null);
        setSelectedStudentId((prev) => {
          const matched =
            prev && res.students.some((s) => s.studentId === prev)
              ? prev
              : (res.students.find((s) => s.submission)?.studentId ??
                res.students[0]?.studentId ??
                null);
          if (!isEditingFormRef.current && matched) {
            const row =
              res.students.find((s) => s.studentId === matched) ?? null;
            const draft = computeInitialDraft(row);
            setGradeScore(draft.score);
            setGradeFeedback(draft.feedback);
          }
          return matched;
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setDetailError(
          err instanceof Error
            ? err.message
            : "Gagal memuat pengumpulan siswa.",
        );
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setDetailLoading(false);
      });

    return () => controller.abort();
  }, [selectedTaskId, detailNonce]);

  // Live Auto-Sync 6 detik saat tugas aktif dipilih (pengumpulan mobile & auto-AI langsung masuk)
  useEffect(() => {
    if (!selectedTaskId) return;
    const timer = window.setInterval(() => {
      if (isEditingFormRef.current) return;
      setDetailNonce((n) => n + 1);
      setReloadNonce((n) => n + 1);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [selectedTaskId]);

  const activeDetail =
    selectedTaskId && detail?.task.id === selectedTaskId ? detail : null;

  const selectedStudentRow: TaskSubmissionStudentRow | null = useMemo(() => {
    if (!activeDetail || !selectedStudentId) return null;
    return (
      activeDetail.students.find((s) => s.studentId === selectedStudentId) ??
      null
    );
  }, [activeDetail, selectedStudentId]);

  const handleSelectTask = (taskId: string) => {
    isEditingFormRef.current = false;
    setSelectedTaskId(taskId);
    setSelectedStudentId(null);
    setDetailLoading(true);
    setDetailError(null);
  };

  const handleSelectStudent = (row: TaskSubmissionStudentRow) => {
    isEditingFormRef.current = false;
    setSelectedStudentId(row.studentId);
    const draft = computeInitialDraft(row);
    setGradeScore(draft.score);
    setGradeFeedback(draft.feedback);
  };

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (classFilter !== "ALL" && t.classId !== classFilter) return false;
      if (q) {
        const hay =
          `${t.title} ${t.className} ${t.subjectName} ${t.subjectCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, classFilter, searchQuery]);

  const selectedTaskSummary = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId],
  );

  const selectedCreateClass = useMemo(
    () => classes.find((c) => c.id === createForm.classId) ?? null,
    [classes, createForm.classId],
  );

  const unsharedStudentsCount = useMemo(() => {
    if (!activeDetail) return 0;
    return activeDetail.students.filter(
      (s) => s.submission && !s.submission.isGradeShared,
    ).length;
  }, [activeDetail]);

  const kpi = useMemo(() => {
    const totalTasks = tasks.length;
    const totalSubmitted = tasks.reduce(
      (s, t) => s + t.stats.submittedCount,
      0,
    );
    const totalUnshared = tasks.reduce(
      (s, t) => s + (t.stats.unsharedCount ?? t.stats.pendingGradeCount),
      0,
    );
    const totalShared = tasks.reduce(
      (s, t) => s + (t.stats.sharedCount ?? t.stats.gradedCount),
      0,
    );
    return { totalTasks, totalSubmitted, totalUnshared, totalShared };
  }, [tasks]);

  const handleRefresh = () => {
    isEditingFormRef.current = false;
    setRefreshing(true);
    setReloadNonce((n) => n + 1);
    setDetailNonce((n) => n + 1);
  };

  const openCreateModal = () => {
    const defaultCls = classes[0];
    setCreateError(null);
    setCreateForm({
      classId: defaultCls?.id ?? "",
      subjectId: defaultCls?.subjectsTaught[0]?.id ?? "",
      title: "",
      description: "",
      answerKey: "",
      dueDate: defaultDueDateLocal(),
      maxScore: 100,
    });
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (!createForm.classId || !createForm.subjectId) {
      setCreateError("Pilih kelas dan mata pelajaran yang Anda ampu.");
      return;
    }
    if (!createForm.title.trim() || !createForm.description.trim()) {
      setCreateError("Judul tugas dan instruksi/soal wajib diisi.");
      return;
    }

    setCreating(true);
    try {
      const dueIso = new Date(createForm.dueDate).toISOString();
      const created = await createGuruTaskApi({
        classId: createForm.classId,
        subjectId: createForm.subjectId,
        title: createForm.title.trim(),
        description: createForm.description.trim(),
        answerKey: createForm.answerKey.trim(),
        dueDate: dueIso,
        maxScore: Number(createForm.maxScore) || 100,
      });
      setCreateOpen(false);
      handleSelectTask(created.id);
      setReloadNonce((n) => n + 1);
      toast({
        title: "Tugas berhasil dipublikasikan",
        description: `Setiap siswa kelas ${created.className} yang mengumpulkan jawaban akan otomatis dikoreksi AI, lalu menunggu konfirmasi & Share nilai dari Anda.`,
        variant: "success",
      });
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Gagal membuat tugas baru.",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRunAiSingle = async (studentId: string) => {
    if (!selectedTaskId) return;
    setAiRunningStudentId(studentId);
    try {
      const updatedSub = await runAiGradeSubmissionApi(
        selectedTaskId,
        studentId,
      );
      isEditingFormRef.current = false;
      if (updatedSub.aiGrading) {
        setGradeScore(String(updatedSub.aiGrading.score));
        setGradeFeedback(updatedSub.aiGrading.summaryFeedback);
      }
      setDetailNonce((n) => n + 1);
      setReloadNonce((n) => n + 1);
      toast({
        title: "Koreksi Ulang AI Selesai",
        description: updatedSub.aiGrading
          ? `Skor AI diperbarui: ${updatedSub.aiGrading.score}/${updatedSub.aiGrading.maxScore} (${updatedSub.aiGrading.gradeLetter}). Klik Konfirmasi & Share Nilai bila sudah sesuai.`
          : "Analisis AI diperbarui.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Gagal menjalankan AI Koreksi",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setAiRunningStudentId(null);
    }
  };

  const handleRunAiAll = async () => {
    if (!selectedTaskId) return;
    setAiBatchRunning(true);
    try {
      const res = await runAiGradeAllSubmissionsApi(selectedTaskId);
      isEditingFormRef.current = false;
      setDetailNonce((n) => n + 1);
      setReloadNonce((n) => n + 1);
      toast({
        title: "Koreksi Ulang AI Kelas Selesai",
        description:
          res.gradedCount > 0
            ? `AI selesai mengevaluasi ${res.gradedCount} jawaban siswa di kelas ini.`
            : "Semua jawaban sudah selesai dikoreksi & dibagikan.",
        variant: res.gradedCount > 0 ? "success" : "info",
      });
    } catch (err) {
      toast({
        title: "Gagal menjalankan AI Koreksi Massal",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setAiBatchRunning(false);
    }
  };

  const handleShareAllClassGrades = async () => {
    if (!selectedTaskId || !activeDetail) return;
    setSharingAll(true);
    try {
      const res = await shareAllTaskGradesApi(selectedTaskId);
      isEditingFormRef.current = false;
      setDetailNonce((n) => n + 1);
      setReloadNonce((n) => n + 1);
      toast({
        title:
          res.sharedCount > 0
            ? `Nilai ${res.sharedCount} Siswa Berhasil Di-Share!`
            : "Semua Nilai Sudah Di-Share",
        description:
          res.sharedCount > 0
            ? `Seluruh siswa kelas ${activeDetail.task.className} yang sudah mengumpulkan kini langsung bisa melihat nilai & umpan balik di aplikasi HP SIPSI Student.`
            : "Tidak ada nilai baru yang menunggu untuk dibagikan.",
        variant: res.sharedCount > 0 ? "success" : "info",
      });
    } catch (err) {
      toast({
        title: "Gagal membagikan nilai kelas",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setSharingAll(false);
    }
  };

  const handleSaveGrade = async (shareToStudent: boolean) => {
    if (!selectedTaskId || !selectedStudentRow?.submission) return;
    const maxScore = activeDetail?.task.maxScore ?? 100;
    const numericScore = Number(gradeScore);
    if (
      gradeScore.trim() === "" ||
      Number.isNaN(numericScore) ||
      numericScore < 0 ||
      numericScore > maxScore
    ) {
      toast({
        title: "Nilai tidak valid",
        description: `Masukkan angka antara 0 sampai ${maxScore}.`,
        variant: "error",
      });
      return;
    }

    const aiScore = selectedStudentRow.submission.aiGrading?.score;
    const isManualChange =
      aiScore === undefined || numericScore !== aiScore;

    if (shareToStudent) setSavingAndSharing(true);
    else setSavingDraft(true);

    try {
      await finalizeGuruGradeApi(
        selectedTaskId,
        selectedStudentRow.studentId,
        {
          score: numericScore,
          teacherFeedback: gradeFeedback.trim(),
          gradingMode: isManualChange ? "manual" : "ai",
          shareToStudent,
        },
      );
      isEditingFormRef.current = false;
      setDetailNonce((n) => n + 1);
      setReloadNonce((n) => n + 1);
      toast({
        title: shareToStudent
          ? "Nilai Dikonfirmasi & Di-Share ke Siswa!"
          : "Draft Nilai Manual Disimpan",
        description: shareToStudent
          ? `${selectedStudentRow.studentName} sekarang langsung bisa melihat nilai ${numericScore}/${maxScore} di HP SIPSI Student.`
          : `Perubahan nilai manual (${numericScore}/${maxScore}) tersimpan sebagai draft (belum tampil di HP siswa sampai Anda klik Share).`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Gagal menyimpan nilai",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setSavingDraft(false);
      setSavingAndSharing(false);
    }
  };

  const handleToggleSingleShare = async (share: boolean) => {
    if (!selectedTaskId || !selectedStudentRow?.submission) return;
    setTogglingShare(true);
    try {
      await toggleShareSingleGradeApi(
        selectedTaskId,
        selectedStudentRow.studentId,
        share,
      );
      isEditingFormRef.current = false;
      setDetailNonce((n) => n + 1);
      setReloadNonce((n) => n + 1);
      toast({
        title: share
          ? "Nilai Dibagikan ke HP Siswa"
          : "Share Nilai Ditarik Kembali",
        description: share
          ? `${selectedStudentRow.studentName} sekarang dapat melihat nilai & hasil koreksi di aplikasinya.`
          : `Nilai ${selectedStudentRow.studentName} disembunyikan kembali sementara untuk revisi.`,
        variant: share ? "success" : "info",
      });
    } catch (err) {
      toast({
        title: "Gagal mengubah status share nilai",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setTogglingShare(false);
    }
  };

  const handleToggleTaskStatus = async () => {
    if (!activeDetail) return;
    const nextStatus =
      activeDetail.task.status === "aktif" ? "ditutup" : "aktif";
    try {
      await updateGuruTaskApi(activeDetail.task.id, { status: nextStatus });
      setDetailNonce((n) => n + 1);
      setReloadNonce((n) => n + 1);
      toast({
        title:
          nextStatus === "ditutup"
            ? "Pengumpulan tugas ditutup"
            : "Pengumpulan tugas dibuka kembali",
        description: `Status tugas "${activeDetail.task.title}" kini ${nextStatus}.`,
        variant: "info",
      });
    } catch (err) {
      toast({
        title: "Gagal memperbarui status tugas",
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
      const res = await deleteGuruTaskApi(deleteTarget.id);
      toast({
        title: "Tugas dihapus",
        description: res.message,
        variant: "success",
      });
      if (selectedTaskId === deleteTarget.id) {
        setSelectedTaskId(null);
        setDetail(null);
      }
      setDeleteTarget(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      toast({
        title: "Gagal menghapus tugas",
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
        title="Tugas & AI Koreksi Guru | SIPSI Absensi"
        description="Buat tugas kelas, terima pengumpulan yang otomatis dikoreksi AI, edit manual bila perlu, lalu konfirmasi & share nilai ke siswa."
      />
      <PageBreadcrumb pageTitle="Tugas & AI Koreksi" />

      <div className="space-y-6">
        {/* Header Modul */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Pengumpulan Tugas &amp; Auto-AI Koreksi
              </h1>
              <Badge variant="light" color="primary" size="sm">
                Auto-Koreksi AI Saat Siswa Submit
              </Badge>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Setiap siswa kelas yang mengumpulkan tugas langsung dikoreksi otomatis oleh AI. Anda tetap dapat mengedit nilai secara manual, lalu klik{" "}
              <strong>Konfirmasi &amp; Share Nilai</strong> agar siswa dapat melihat nilainya di HP.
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
              <span>Buat Tugas Baru</span>
            </Button>
          </div>
        </div>

        {/* 4 Kartu Ringkasan */}
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Total Tugas
                </span>
                <DocIcon className="size-5 text-royal-600 dark:text-brand-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(kpi.totalTasks)} Tugas
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Aktif: {tasks.filter((t) => t.status === "aktif").length} tugas
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Jawaban Masuk
                </span>
                <UsersIcon className="size-5 text-royal-600 dark:text-brand-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(kpi.totalSubmitted)} Jawaban
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Langsung dikoreksi AI saat siswa submit
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200/90 bg-amber-50/45 p-4 shadow-card-soft dark:border-amber-500/30 dark:bg-amber-500/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-800 uppercase dark:text-amber-300">
                  Menunggu Konfirmasi &amp; Share
                </span>
                <SparkIcon className="size-5 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-800 tabular-nums dark:text-amber-300">
                {formatIndonesianNumber(kpi.totalUnshared)} Jawaban
              </p>
              <p className="mt-0.5 text-xs text-amber-800/80 dark:text-amber-200/80">
                Belum terlihat siswa sampai di-Share guru
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/45 p-4 shadow-card-soft dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-800 uppercase dark:text-emerald-300">
                  Nilai Sudah Di-Share
                </span>
                <ShareIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-800 tabular-nums dark:text-emerald-300">
                {formatIndonesianNumber(kpi.totalShared)} Siswa
              </p>
              <p className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-200/80">
                Sudah tampil di aplikasi HP SIPSI Student
              </p>
            </div>
          </div>
        )}

        {error && (
          <ErrorStateCard
            title="Gagal memuat modul tugas"
            description={error}
            onRetry={handleRefresh}
          />
        )}

        {/* Layout Master-Detail */}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Kolom Kiri: Daftar Tugas */}
          <Card className="rounded-2xl border-gray-200/90 shadow-card-soft xl:col-span-4 dark:border-gray-800">
            <CardHeader className="space-y-3">
              <div>
                <CardTitle className="text-base font-semibold text-navy-900 dark:text-white/95">
                  Daftar Tugas per Kelas
                </CardTitle>
                <CardDescription>
                  Pilih tugas kelas (mis. X IPA 1) untuk meninjau koreksi AI, edit manual, dan share nilai ke siswa.
                </CardDescription>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row xl:flex-col">
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="h-9 rounded-[10px] border border-gray-300 bg-white px-3 text-xs text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="ALL">Semua Kelas Diampu</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari judul tugas..."
                    className="h-9 ps-9 text-xs"
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-2.5">
              {loading ? (
                <>
                  <Skeleton className="h-24 w-full rounded-xl" />
                  <Skeleton className="h-24 w-full rounded-xl" />
                </>
              ) : filteredTasks.length === 0 ? (
                <EmptyStateCard
                  title="Belum ada tugas"
                  description="Buat tugas untuk kelas Anda agar siswa dapat mengumpulkan lewat HP dan otomatis dikoreksi AI."
                  action={
                    <Button
                      type="button"
                      size="sm"
                      onClick={openCreateModal}
                      className="bg-royal-600 text-white hover:bg-royal-700"
                    >
                      Buat Tugas Pertama
                    </Button>
                  }
                />
              ) : (
                filteredTasks.map((t) => {
                  const selected = t.id === selectedTaskId;
                  const unshared =
                    t.stats.unsharedCount ?? t.stats.pendingGradeCount;
                  const shared = t.stats.sharedCount ?? t.stats.gradedCount;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectTask(t.id)}
                      className={cn(
                        "w-full rounded-2xl border p-3.5 text-left transition-all",
                        selected
                          ? "border-royal-500 bg-royal-50/70 shadow-xs dark:border-brand-400 dark:bg-brand-500/15"
                          : "border-gray-200/85 bg-white hover:border-royal-200 dark:border-gray-800 dark:bg-white/2",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="light" color="primary" size="sm">
                            {t.className}
                          </Badge>
                          <Badge variant="light" color="gray" size="sm">
                            {t.subjectCode}
                          </Badge>
                        </div>
                        <Badge
                          variant="light"
                          color={t.status === "aktif" ? "success" : "gray"}
                          size="sm"
                        >
                          {t.status === "aktif" ? "Aktif" : "Ditutup"}
                        </Badge>
                      </div>
                      <p className="mt-2 line-clamp-2 text-sm font-bold text-navy-900 dark:text-white">
                        {t.title}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                        <CalendarIcon className="size-3.5" />
                        <span>Tenggat: {formatDateTimeId(t.dueDate)}</span>
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-gray-200/70 pt-2 text-[11px] tabular-nums dark:border-gray-800">
                        <span className="font-semibold text-gray-700 dark:text-gray-300">
                          Kumpul: {t.stats.submittedCount}/
                          {t.stats.totalStudents} siswa
                        </span>
                        {unshared > 0 ? (
                          <span className="font-bold text-amber-600 dark:text-amber-400">
                            {unshared} siap di-Share
                          </span>
                        ) : shared > 0 ? (
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {shared} sudah di-Share
                          </span>
                        ) : (
                          <span className="text-gray-400">Menunggu siswa</span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>

          {/* Kolom Kanan: Workbench Koreksi AI + Edit Manual + Share Nilai */}
          <div className="space-y-5 xl:col-span-8">
            {!selectedTaskId ? (
              <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
                <CardContent className="py-12">
                  <EmptyStateCard
                    title="Pilih Tugas Kelas"
                    description="Pilih tugas di daftar kiri untuk melihat seluruh siswa kelas yang sudah otomatis dikoreksi AI, mengedit manual, dan men-share nilai."
                    action={
                      <Button
                        type="button"
                        size="sm"
                        onClick={openCreateModal}
                        className="bg-royal-600 text-white hover:bg-royal-700"
                      >
                        Buat Tugas Baru
                      </Button>
                    }
                  />
                </CardContent>
              </Card>
            ) : detailLoading && !activeDetail ? (
              <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
                <CardContent className="space-y-3 py-6">
                  <Skeleton className="h-24 w-full rounded-xl" />
                  <Skeleton className="h-48 w-full rounded-xl" />
                </CardContent>
              </Card>
            ) : detailError ? (
              <ErrorStateCard
                title="Gagal memuat detail tugas"
                description={detailError}
                onRetry={() => setDetailNonce((n) => n + 1)}
              />
            ) : activeDetail ? (
              <>
                {/* Kartu Info Tugas + Tombol Konfirmasi & Share Semua Nilai Kelas */}
                <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
                  <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="light" color="primary" size="sm">
                          Kelas {activeDetail.task.className}
                        </Badge>
                        <Badge variant="light" color="info" size="sm">
                          {activeDetail.task.subjectName}
                        </Badge>
                        <Badge
                          variant="light"
                          color={
                            activeDetail.task.status === "aktif"
                              ? "success"
                              : "gray"
                          }
                          size="sm"
                        >
                          {activeDetail.task.status === "aktif"
                            ? "Live Sync (6 dtk)"
                            : "Ditutup"}
                        </Badge>
                      </div>
                      <CardTitle className="text-lg font-bold text-navy-900 dark:text-white">
                        {activeDetail.task.title}
                      </CardTitle>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Tenggat:{" "}
                        <strong>
                          {formatDateTimeId(activeDetail.task.dueDate)}
                        </strong>{" "}
                        · Skor Maksimal:{" "}
                        <strong>{activeDetail.task.maxScore}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="xs"
                        disabled={sharingAll || unsharedStudentsCount === 0}
                        onClick={() => void handleShareAllClassGrades()}
                        className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        {sharingAll ? (
                          <Spinner className="size-3.5 text-white" />
                        ) : (
                          <ShareIcon className="size-3.5" />
                        )}
                        <span>
                          {sharingAll
                            ? "Membagikan..."
                            : unsharedStudentsCount > 0
                              ? `Share Semua Nilai (${unsharedStudentsCount} Siswa)`
                              : "Semua Nilai Sudah Di-Share"}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={aiBatchRunning}
                        onClick={() => void handleRunAiAll()}
                        className="gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-indigo-300"
                      >
                        {aiBatchRunning ? (
                          <Spinner className="size-3.5" />
                        ) : (
                          <SparkIcon className="size-3.5" />
                        )}
                        <span>
                          {aiBatchRunning
                            ? "Mengoreksi..."
                            : "Koreksi Ulang AI Kelas"}
                        </span>
                      </Button>

                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        onClick={() => void handleToggleTaskStatus()}
                      >
                        {activeDetail.task.status === "aktif"
                          ? "Tutup Tugas"
                          : "Buka Kembali"}
                      </Button>

                      {selectedTaskSummary && (
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => setDeleteTarget(selectedTaskSummary)}
                          className="border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400"
                        >
                          <TrashBinIcon className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <div className="rounded-xl border border-gray-200/80 bg-gray-50/70 p-3.5 text-xs leading-relaxed text-gray-700 whitespace-pre-line dark:border-gray-800 dark:bg-white/3 dark:text-gray-300">
                      <p className="mb-1 text-[11px] font-bold tracking-wide text-gray-500 uppercase">
                        Instruksi / Soal Tugas
                      </p>
                      {activeDetail.task.description}
                    </div>

                    {activeDetail.task.answerKey && (
                      <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/50 p-3 text-xs dark:border-indigo-500/25 dark:bg-indigo-500/10">
                        <div className="flex items-center justify-between">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-indigo-800 dark:text-indigo-200">
                            <BrainIcon className="size-4" />
                            Kunci Jawaban &amp; Rubrik Otomatis AI
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAnswerKey((v) => !v)}
                            className="text-[11px] font-semibold text-royal-600 underline dark:text-brand-300"
                          >
                            {showAnswerKey ? "Sembunyikan" : "Lihat Kunci"}
                          </button>
                        </div>
                        {showAnswerKey && (
                          <p className="mt-2 whitespace-pre-line text-indigo-950/90 dark:text-indigo-100/90">
                            {activeDetail.task.answerKey}
                          </p>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Split: Daftar Siswa Kelas & Panel Koreksi AI + Manual + Share */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* Daftar Siswa Kelas */}
                  <Card className="rounded-2xl border-gray-200/90 shadow-card-soft lg:col-span-5 dark:border-gray-800">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-bold text-navy-900 dark:text-white">
                        Siswa Kelas {activeDetail.task.className} (
                        {activeDetail.students.length})
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Semua siswa yang mengumpulkan otomatis dikoreksi AI. Klik nama siswa untuk meninjau, edit manual, atau Share nilai.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {activeDetail.students.map((row) => {
                        const active = row.studentId === selectedStudentId;
                        const sub = row.submission;
                        const displayScore =
                          sub?.finalScore ?? sub?.aiGrading?.score ?? null;
                        return (
                          <button
                            key={row.studentId}
                            type="button"
                            onClick={() => handleSelectStudent(row)}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left transition-all",
                              active
                                ? "border-royal-500 bg-royal-50/70 dark:border-brand-400 dark:bg-brand-500/15"
                                : "border-gray-200/80 bg-white hover:border-royal-200 dark:border-gray-800 dark:bg-white/2",
                            )}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-navy-900 dark:text-white">
                                {row.studentName}
                              </p>
                              <p className="text-[11px] text-gray-500 tabular-nums dark:text-gray-400">
                                NIS {row.nis}
                                {sub
                                  ? ` · ${sub.gradingMode === "manual" ? "Manual" : "Auto-AI"}`
                                  : ""}
                              </p>
                            </div>
                            <div className="shrink-0 text-right">
                              {!sub ? (
                                <Badge variant="light" color="gray" size="sm">
                                  Belum Kumpul
                                </Badge>
                              ) : sub.isGradeShared ? (
                                <div className="flex flex-col items-end gap-0.5">
                                  <Badge
                                    variant="light"
                                    color="success"
                                    size="sm"
                                  >
                                    Di-Share · {displayScore}
                                  </Badge>
                                </div>
                              ) : (
                                <div className="flex flex-col items-end gap-0.5">
                                  <Badge
                                    variant="light"
                                    color="warning"
                                    size="sm"
                                  >
                                    Belum Di-Share
                                  </Badge>
                                  {displayScore !== null && (
                                    <span className="text-[10.5px] font-bold text-indigo-600 tabular-nums dark:text-indigo-300">
                                      {sub.gradingMode === "manual"
                                        ? "Manual"
                                        : "AI"}
                                      : {displayScore}/
                                      {activeDetail.task.maxScore}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </CardContent>
                  </Card>

                  {/* Panel Koreksi AI + Edit Manual + Share Nilai */}
                  <Card className="rounded-2xl border-gray-200/90 shadow-card-soft lg:col-span-7 dark:border-gray-800">
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <CardTitle className="text-sm font-bold text-navy-900 dark:text-white">
                            {selectedStudentRow
                              ? `Koreksi: ${selectedStudentRow.studentName}`
                              : "Panel AI Koreksi & Share Nilai"}
                          </CardTitle>
                          {selectedStudentRow?.submission && (
                            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400">
                              <ClockIcon className="size-3.5" />
                              Dikumpulkan{" "}
                              {formatDateTimeId(
                                selectedStudentRow.submission.submittedAt,
                              )}
                              {selectedStudentRow.submission.isLate ? (
                                <Badge variant="light" color="warning" size="sm">
                                  Terlambat
                                </Badge>
                              ) : (
                                <Badge variant="light" color="success" size="sm">
                                  Tepat Waktu
                                </Badge>
                              )}
                              {selectedStudentRow.submission.isGradeShared ? (
                                <Badge variant="solid" color="success" size="sm">
                                  Sudah Di-Share ke Siswa
                                </Badge>
                              ) : (
                                <Badge variant="light" color="warning" size="sm">
                                  Tersembunyi (Belum Di-Share)
                                </Badge>
                              )}
                            </p>
                          )}
                        </div>

                        {selectedStudentRow?.submission && (
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={
                              aiRunningStudentId ===
                              selectedStudentRow.studentId
                            }
                            onClick={() =>
                              void handleRunAiSingle(
                                selectedStudentRow.studentId,
                              )
                            }
                            className="gap-1.5 border-indigo-200 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-500/30 dark:text-indigo-300"
                          >
                            {aiRunningStudentId ===
                            selectedStudentRow.studentId ? (
                              <Spinner className="size-3.5" />
                            ) : (
                              <SparkIcon className="size-3.5" />
                            )}
                            <span>
                              {aiRunningStudentId ===
                              selectedStudentRow.studentId
                                ? "Menganalisis..."
                                : "Koreksi Ulang AI"}
                            </span>
                          </Button>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      {!selectedStudentRow ? (
                        <p className="text-xs text-gray-500">
                          Pilih siswa di sebelah kiri.
                        </p>
                      ) : !selectedStudentRow.submission ? (
                        <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center dark:border-gray-700">
                          <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                            {selectedStudentRow.studentName} Belum Mengumpulkan Tugas
                          </p>
                          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                            Begitu siswa mengirim jawaban lewat HP SIPSI Student, sistem akan langsung mengoreksinya otomatis dengan AI dan menampilkannya di sini.
                          </p>
                        </div>
                      ) : (
                        <>
                          {/* Isi Jawaban Siswa */}
                          <div className="space-y-2 rounded-xl border border-gray-200/80 bg-gray-50/70 p-3.5 dark:border-gray-800 dark:bg-white/3">
                            <p className="text-[11px] font-bold tracking-wide text-gray-500 uppercase">
                              Jawaban Siswa
                            </p>
                            <p className="text-xs leading-relaxed text-gray-800 whitespace-pre-line dark:text-gray-200">
                              {selectedStudentRow.submission.answerText ||
                                "(Siswa tidak mengisi teks jawaban, lihat tautan lampiran)"}
                            </p>
                            {selectedStudentRow.submission.attachmentUrl &&
                              (selectedStudentRow.submission.attachmentUrl.startsWith(
                                "data:image/",
                              ) ? (
                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-semibold text-gray-500">
                                    Foto Lampiran Tugas (dari Galeri HP Siswa)
                                  </p>
                                  <a
                                    href={
                                      selectedStudentRow.submission.attachmentUrl
                                    }
                                    target="_blank"
                                    rel="noreferrer"
                                    className="block overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-gray-700"
                                  >
                                    <img
                                      src={
                                        selectedStudentRow.submission
                                          .attachmentUrl
                                      }
                                      alt={`Lampiran tugas ${selectedStudentRow.studentName}`}
                                      className="max-h-64 w-full object-contain bg-gray-950/5"
                                    />
                                  </a>
                                </div>
                              ) : (
                                <a
                                  href={
                                    selectedStudentRow.submission.attachmentUrl
                                  }
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-royal-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-royal-700 hover:bg-royal-50 dark:border-brand-500/30 dark:bg-gray-900 dark:text-brand-300"
                                >
                                  <LinkIcon className="size-3.5" />
                                  <span className="max-w-xs truncate">
                                    Buka Lampiran Tugas
                                  </span>
                                </a>
                              ))}
                            {selectedStudentRow.submission.notes && (
                              <p className="text-[11px] italic text-gray-500 dark:text-gray-400">
                                Catatan siswa:{" "}
                                {selectedStudentRow.submission.notes}
                              </p>
                            )}
                          </div>

                          {/* Hasil Analisis Auto-AI Koreksi */}
                          {selectedStudentRow.submission.aiGrading && (
                            <div className="space-y-3 rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-royal-50/60 to-white p-4 dark:border-indigo-500/30 dark:from-indigo-950/40 dark:via-brand-950/25 dark:to-gray-900">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <div className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                                    <BrainIcon className="size-4.5" />
                                  </div>
                                  <div>
                                    <p className="text-xs font-bold text-indigo-950 dark:text-indigo-100">
                                      Hasil Auto-AI Koreksi
                                    </p>
                                    <p className="text-[10.5px] text-indigo-700/80 dark:text-indigo-300/80">
                                      Engine:{" "}
                                      {
                                        selectedStudentRow.submission.aiGrading
                                          .engine
                                      }{" "}
                                      · Keyakinan{" "}
                                      {
                                        selectedStudentRow.submission.aiGrading
                                          .confidence
                                      }
                                      %
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  <Badge
                                    variant="light"
                                    color={
                                      selectedStudentRow.submission.aiGrading
                                        .plagiarismRisk === "tinggi"
                                        ? "error"
                                        : selectedStudentRow.submission
                                              .aiGrading.plagiarismRisk ===
                                            "sedang"
                                          ? "warning"
                                          : "success"
                                    }
                                    size="sm"
                                  >
                                    Kemiripan:{" "}
                                    {
                                      selectedStudentRow.submission.aiGrading
                                        .similarityPercent
                                    }
                                    % (
                                    {
                                      selectedStudentRow.submission.aiGrading
                                        .plagiarismRisk
                                    }
                                    )
                                  </Badge>
                                  <div className="rounded-xl bg-indigo-600 px-3 py-1 text-center text-white">
                                    <span className="text-sm font-extrabold tabular-nums">
                                      {
                                        selectedStudentRow.submission.aiGrading
                                          .score
                                      }
                                      /
                                      {
                                        selectedStudentRow.submission.aiGrading
                                          .maxScore
                                      }
                                    </span>
                                    <span className="ml-1.5 text-xs font-bold text-indigo-100">
                                      (
                                      {
                                        selectedStudentRow.submission.aiGrading
                                          .gradeLetter
                                      }
                                      )
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <p className="text-xs leading-relaxed text-indigo-950 dark:text-indigo-100">
                                {
                                  selectedStudentRow.submission.aiGrading
                                    .summaryFeedback
                                }
                              </p>

                              {selectedStudentRow.submission.aiGrading
                                .rubricBreakdown.length > 0 && (
                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-bold text-indigo-900 uppercase dark:text-indigo-200">
                                    Rincian Checklist Rubrik
                                  </p>
                                  {selectedStudentRow.submission.aiGrading.rubricBreakdown.map(
                                    (item, idx) => (
                                      <div
                                        key={idx}
                                        className="flex items-start justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-2 text-[11.5px] dark:bg-gray-900/60"
                                      >
                                        <div className="space-y-0.5">
                                          <p className="font-semibold text-gray-800 dark:text-gray-100">
                                            {item.matched ? "✓ " : "• "}
                                            {item.criterion}
                                          </p>
                                          <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                            {item.note}
                                          </p>
                                        </div>
                                        <Badge
                                          variant="light"
                                          color={
                                            item.matched ? "success" : "warning"
                                          }
                                          size="sm"
                                        >
                                          {item.score}/{item.maxScore}
                                        </Badge>
                                      </div>
                                    ),
                                  )}
                                </div>
                              )}

                              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                <div className="rounded-xl bg-emerald-50/80 p-2.5 text-[11.5px] dark:bg-emerald-500/10">
                                  <p className="mb-1 font-bold text-emerald-800 dark:text-emerald-300">
                                    Kelebihan Jawaban
                                  </p>
                                  <ul className="list-disc space-y-0.5 pl-4 text-emerald-900/90 dark:text-emerald-100/90">
                                    {selectedStudentRow.submission.aiGrading.strengths.map(
                                      (s, idx) => (
                                        <li key={idx}>{s}</li>
                                      ),
                                    )}
                                  </ul>
                                </div>
                                <div className="rounded-xl bg-amber-50/80 p-2.5 text-[11.5px] dark:bg-amber-500/10">
                                  <p className="mb-1 font-bold text-amber-800 dark:text-amber-300">
                                    Saran Perbaikan
                                  </p>
                                  <ul className="list-disc space-y-0.5 pl-4 text-amber-900/90 dark:text-amber-100/90">
                                    {selectedStudentRow.submission.aiGrading.improvements.map(
                                      (s, idx) => (
                                        <li key={idx}>{s}</li>
                                      ),
                                    )}
                                  </ul>
                                </div>
                              </div>

                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                onClick={() => {
                                  const ai =
                                    selectedStudentRow.submission?.aiGrading;
                                  if (!ai) return;
                                  isEditingFormRef.current = true;
                                  setGradeScore(String(ai.score));
                                  setGradeFeedback(ai.summaryFeedback);
                                }}
                                className="border-indigo-300 bg-white text-indigo-700 hover:bg-indigo-50 dark:border-indigo-500/40 dark:bg-gray-900 dark:text-indigo-200"
                              >
                                Pakai Nilai &amp; Catatan AI
                              </Button>
                            </div>
                          )}

                          {/* Form Penilaian Manual & Konfirmasi Share ke Siswa */}
                          <div className="space-y-3 rounded-xl border border-gray-200/90 p-4 dark:border-gray-800">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-bold text-navy-900 dark:text-white">
                                  Konfirmasi Nilai Guru (Bisa Edit Manual) &amp; Share ke Siswa
                                </p>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                  Siswa hanya bisa melihat nilai di HP setelah Anda menekan tombol{" "}
                                  <strong>Konfirmasi &amp; Share Nilai</strong>.
                                </p>
                              </div>
                              {selectedStudentRow.submission.isGradeShared && (
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="outline"
                                  disabled={togglingShare}
                                  onClick={() =>
                                    void handleToggleSingleShare(false)
                                  }
                                  className="border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-500/30 dark:text-amber-300"
                                >
                                  {togglingShare
                                    ? "Memproses..."
                                    : "Tarik Kembali Share"}
                                </Button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                              <div>
                                <label className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-gray-300">
                                  Nilai (0–{activeDetail.task.maxScore})
                                </label>
                                <Input
                                  type="number"
                                  min={0}
                                  max={activeDetail.task.maxScore}
                                  value={gradeScore}
                                  onChange={(e) => {
                                    isEditingFormRef.current = true;
                                    setGradeScore(e.target.value);
                                  }}
                                  placeholder="85"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-gray-300">
                                  Catatan / Umpan Balik (Opsional Edit Manual)
                                </label>
                                <Textarea
                                  rows={2}
                                  value={gradeFeedback}
                                  onChange={(e) => {
                                    isEditingFormRef.current = true;
                                    setGradeFeedback(e.target.value);
                                  }}
                                  placeholder="Tulis catatan atau gunakan hasil analisis AI..."
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={savingDraft || savingAndSharing}
                                onClick={() => void handleSaveGrade(false)}
                                className="gap-1.5"
                              >
                                {savingDraft ? (
                                  <Spinner className="size-3.5" />
                                ) : (
                                  <CheckCircleIcon className="size-4" />
                                )}
                                <span>
                                  {savingDraft
                                    ? "Menyimpan..."
                                    : "Simpan Draft Manual"}
                                </span>
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                disabled={savingDraft || savingAndSharing}
                                onClick={() => void handleSaveGrade(true)}
                                className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
                              >
                                {savingAndSharing ? (
                                  <Spinner className="size-4 text-white" />
                                ) : (
                                  <SendIcon className="size-4" />
                                )}
                                <span>
                                  {savingAndSharing
                                    ? "Membagikan..."
                                    : selectedStudentRow.submission.isGradeShared
                                      ? "Perbarui & Share Ulang Nilai"
                                      : "Konfirmasi & Share Nilai ke Siswa"}
                                </span>
                              </Button>
                            </div>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {/* Modal Buat Tugas Baru */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Buat Tugas Baru + Auto-AI Koreksi</DialogTitle>
            <DialogDescription>
              Siswa di kelas terpilih akan otomatis dikoreksi AI begitu mengumpulkan jawaban. Nilai baru terlihat siswa setelah Anda Share.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Kelas Diampu <span className="text-red-500">*</span>
                </label>
                <select
                  value={createForm.classId}
                  onChange={(e) => {
                    const nextClassId = e.target.value;
                    const cls = classes.find((c) => c.id === nextClassId);
                    setCreateForm((p) => ({
                      ...p,
                      classId: nextClassId,
                      subjectId: cls?.subjectsTaught[0]?.id ?? "",
                    }));
                  }}
                  required
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="">-- Pilih Kelas --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.studentCount} siswa)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Mata Pelajaran <span className="text-red-500">*</span>
                </label>
                <select
                  value={createForm.subjectId}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, subjectId: e.target.value }))
                  }
                  required
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="">-- Pilih Mapel --</option>
                  {(selectedCreateClass?.subjectsTaught ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Judul Tugas <span className="text-red-500">*</span>
              </label>
              <Input
                value={createForm.title}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="Contoh: Latihan Persamaan Trigonometri Dasar"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Tenggat Pengumpulan <span className="text-red-500">*</span>
                </label>
                <Input
                  type="datetime-local"
                  value={createForm.dueDate}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, dueDate: e.target.value }))
                  }
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                  Skor Maksimal
                </label>
                <Input
                  type="number"
                  min={10}
                  max={100}
                  value={createForm.maxScore}
                  onChange={(e) =>
                    setCreateForm((p) => ({
                      ...p,
                      maxScore: Number(e.target.value),
                    }))
                  }
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300">
                Soal / Instruksi Tugas <span className="text-red-500">*</span>
              </label>
              <Textarea
                rows={3}
                value={createForm.description}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, description: e.target.value }))
                }
                placeholder="Tuliskan soal atau instruksi tugas yang jelas untuk siswa..."
                required
              />
            </div>

            <div className="space-y-1.5 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3 dark:border-indigo-500/25 dark:bg-indigo-500/10">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                <BrainIcon className="size-4" />
                <span>Kunci Jawaban / Rubrik Acuan Auto-AI Koreksi</span>
              </label>
              <Textarea
                rows={3}
                value={createForm.answerKey}
                onChange={(e) =>
                  setCreateForm((p) => ({ ...p, answerKey: e.target.value }))
                }
                placeholder={
                  "Tulis poin kunci per baris agar AI otomatis mengoreksi setiap jawaban siswa dengan akurat. Contoh:\n1. Menuliskan rumus identitas sin^2 x + cos^2 x = 1\n2. Menghitung nilai sin 30 = 1/2 dan cos 60 = 1/2\n3. Menyimpulkan hasil akhir = 1"
                }
                className="bg-white dark:bg-gray-900"
              />
              <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                Kunci jawaban rahasia — tidak pernah ditampilkan ke siswa.
              </p>
            </div>

            {createError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                <OctagonAlertIcon className="mt-0.5 size-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={creating}
                className="bg-royal-600 text-white hover:bg-royal-700"
              >
                {creating ? (
                  <>
                    <Spinner className="size-4 text-white" />
                    <span>Menerbitkan...</span>
                  </>
                ) : (
                  "Publikasikan Tugas"
                )}
              </Button>
            </DialogFooter>
          </form>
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
                <DialogTitle>Hapus Tugas "{deleteTarget.title}"?</DialogTitle>
                <DialogDescription>
                  Tugas beserta seluruh pengumpulan dan hasil koreksi AI di dalamnya akan dihapus permanen.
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
                  {deleting ? "Menghapus..." : "Ya, Hapus Tugas"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
