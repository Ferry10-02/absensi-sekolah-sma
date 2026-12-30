import { randomUUID } from "node:crypto";
import { getSupabaseAdmin } from "../config/supabase.js";
import { badRequest, forbidden, notFound } from "../utils/app-error.js";
import {
  evaluateSubmissionWithAi,
  type AiGradingEvaluation,
} from "./ai-grading.service.js";

export interface StoredTask {
  id: string;
  teacherId: string;
  teacherName: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  title: string;
  description: string;
  answerKey: string;
  dueDate: string;
  maxScore: number;
  status: "aktif" | "ditutup";
  createdAt: string;
  updatedAt: string;
}

export interface StoredSubmission {
  id: string;
  taskId: string;
  studentId: string;
  studentName: string;
  studentNis: string;
  answerText: string;
  attachmentUrl: string;
  notes: string;
  submittedAt: string;
  isLate: boolean;
  status: "dikumpulkan" | "dinilai";
  gradingMode: "ai" | "manual";
  aiGrading: AiGradingEvaluation | null;
  finalScore: number | null;
  teacherFeedback: string;
  gradedAt: string | null;
  isGradeShared: boolean;
  sharedAt: string | null;
  updatedAt: string;
}

function asSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function normalizeSubmission(raw: StoredSubmission): StoredSubmission {
  return {
    ...raw,
    gradingMode: raw.gradingMode ?? (raw.aiGrading ? "ai" : "manual"),
    isGradeShared: Boolean(raw.isGradeShared),
    sharedAt: raw.sharedAt ?? null,
  };
}

async function fetchAllTaskRows(): Promise<
  { logId: string; task: StoredTask }[]
> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, entity_id, metadata, created_at")
    .eq("action", "TASK_RECORD")
    .eq("entity_type", "task")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? [])
    .map((row) => ({
      logId: row.id as string,
      task: row.metadata as unknown as StoredTask,
    }))
    .filter((entry) => Boolean(entry.task && entry.task.id));
}

async function fetchTaskById(
  taskId: string,
): Promise<{ logId: string; task: StoredTask } | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, metadata")
    .eq("action", "TASK_RECORD")
    .eq("entity_type", "task")
    .eq("entity_id", taskId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return {
    logId: data.id as string,
    task: data.metadata as unknown as StoredTask,
  };
}

async function fetchSubmissionsForTask(
  taskId: string,
): Promise<{ logId: string; submission: StoredSubmission }[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, entity_id, metadata")
    .eq("action", "TASK_SUBMISSION")
    .eq("entity_type", "task_submission")
    .like("entity_id", `${taskId}:%`);

  if (error) throw error;
  return (data ?? [])
    .map((row) => ({
      logId: row.id as string,
      submission: normalizeSubmission(
        row.metadata as unknown as StoredSubmission,
      ),
    }))
    .filter((entry) => Boolean(entry.submission && entry.submission.studentId));
}

async function fetchSubmissionByKey(
  taskId: string,
  studentId: string,
): Promise<{ logId: string; submission: StoredSubmission } | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, metadata")
    .eq("action", "TASK_SUBMISSION")
    .eq("entity_type", "task_submission")
    .eq("entity_id", `${taskId}:${studentId}`)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return {
    logId: data.id as string,
    submission: normalizeSubmission(
      data.metadata as unknown as StoredSubmission,
    ),
  };
}

async function upsertSubmissionRow(
  actorProfileId: string,
  actorRole: string,
  submission: StoredSubmission,
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const key = `${submission.taskId}:${submission.studentId}`;
  const existing = await fetchSubmissionByKey(
    submission.taskId,
    submission.studentId,
  );

  if (existing) {
    const { error } = await supabase
      .from("audit_logs")
      .update({
        metadata: submission as unknown as Record<string, unknown>,
      })
      .eq("id", existing.logId);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("audit_logs").insert({
      actor_profile_id: actorProfileId,
      actor_role: actorRole,
      action: "TASK_SUBMISSION",
      entity_type: "task_submission",
      entity_id: key,
      metadata: submission as unknown as Record<string, unknown>,
    });
    if (error) throw error;
  }
}

async function notifyStudentGradeShared(params: {
  studentId: string;
  taskTitle: string;
  subjectName: string;
  score: number;
  maxScore: number;
}) {
  const supabase = getSupabaseAdmin();
  const { data: st } = await supabase
    .from("students")
    .select("profile_id")
    .eq("id", params.studentId)
    .maybeSingle();

  if (st?.profile_id) {
    await supabase.from("notifications").insert({
      recipient_profile_id: st.profile_id,
      title: `Nilai Tugas Dibagikan: ${params.taskTitle}`,
      message: `Guru telah membagikan nilai tugas ${params.subjectName} Anda: ${params.score}/${params.maxScore}. Buka menu Tugas untuk melihat rincian koreksi.`,
      category: "sistem",
      link_to: "/tasks",
    });
  }
}

// ============================================================================
// GURU SERVICES
// ============================================================================

export async function listGuruTasks(teacherId: string) {
  const supabase = getSupabaseAdmin();
  const allRows = await fetchAllTaskRows();
  const mine = allRows
    .map((r) => r.task)
    .filter((t) => t.teacherId === teacherId);

  if (mine.length === 0) return [];

  const classIds = Array.from(new Set(mine.map((t) => t.classId)));
  const [{ data: students }, { data: allSubRows }] = await Promise.all([
    supabase
      .from("students")
      .select("id, class_id")
      .in("class_id", classIds)
      .eq("is_active", true),
    supabase
      .from("audit_logs")
      .select("entity_id, metadata")
      .eq("action", "TASK_SUBMISSION")
      .eq("entity_type", "task_submission"),
  ]);

  const studentCountByClass = new Map<string, number>();
  for (const st of students ?? []) {
    studentCountByClass.set(
      st.class_id as string,
      (studentCountByClass.get(st.class_id as string) ?? 0) + 1,
    );
  }

  const subsByTask = new Map<string, StoredSubmission[]>();
  for (const row of allSubRows ?? []) {
    const raw = row.metadata as unknown as StoredSubmission;
    if (!raw?.taskId) continue;
    const sub = normalizeSubmission(raw);
    const list = subsByTask.get(sub.taskId) ?? [];
    list.push(sub);
    subsByTask.set(sub.taskId, list);
  }

  return mine.map((task) => {
    const subs = subsByTask.get(task.id) ?? [];
    const totalStudents = studentCountByClass.get(task.classId) ?? 0;
    const submittedCount = subs.length;
    const sharedCount = subs.filter((s) => s.isGradeShared).length;
    const unsharedCount = subs.filter((s) => !s.isGradeShared).length;
    const scoredSubs = subs.filter(
      (s) => s.finalScore !== null || s.aiGrading !== null,
    );
    const aiGradedCount = subs.filter((s) => s.aiGrading !== null).length;
    const averageScore =
      scoredSubs.length > 0
        ? Number(
            (
              scoredSubs.reduce(
                (sum, s) =>
                  sum + (s.finalScore ?? s.aiGrading?.score ?? 0),
                0,
              ) / scoredSubs.length
            ).toFixed(1),
          )
        : null;

    return {
      ...task,
      stats: {
        totalStudents,
        submittedCount,
        pendingGradeCount: unsharedCount,
        gradedCount: sharedCount,
        sharedCount,
        unsharedCount,
        aiGradedCount,
        averageScore,
      },
    };
  });
}

export async function createGuruTask(
  teacherId: string,
  actorProfileId: string,
  payload: {
    classId: string;
    subjectId: string;
    title: string;
    description: string;
    answerKey?: string;
    dueDate: string;
    maxScore: number;
  },
) {
  const supabase = getSupabaseAdmin();

  const { data: assignment, error: assignErr } = await supabase
    .from("teacher_assignments")
    .select(
      "id, classes!inner(id, name), subjects!inner(id, code, name), teachers!inner(id, profiles!inner(full_name))",
    )
    .eq("teacher_id", teacherId)
    .eq("class_id", payload.classId)
    .eq("subject_id", payload.subjectId)
    .eq("is_active", true)
    .maybeSingle();

  if (assignErr) throw assignErr;
  if (!assignment) {
    throw forbidden(
      "Anda tidak ditugaskan mengajar mata pelajaran ini pada kelas yang dipilih.",
    );
  }

  const cls = asSingle(
    assignment.classes as { id: string; name: string } | { id: string; name: string }[],
  );
  const subj = asSingle(
    assignment.subjects as
      | { id: string; code: string; name: string }
      | { id: string; code: string; name: string }[],
  );
  const teacher = asSingle(
    assignment.teachers as
      | { id: string; profiles: { full_name: string } | { full_name: string }[] }
      | { id: string; profiles: { full_name: string } | { full_name: string }[] }[],
  );
  const tProf = asSingle(teacher?.profiles);

  const now = new Date().toISOString();
  const task: StoredTask = {
    id: randomUUID(),
    teacherId,
    teacherName: tProf?.full_name ?? "Guru SIPSI",
    classId: payload.classId,
    className: cls?.name ?? "-",
    subjectId: payload.subjectId,
    subjectCode: subj?.code ?? "-",
    subjectName: subj?.name ?? "-",
    title: payload.title.trim(),
    description: payload.description.trim(),
    answerKey: payload.answerKey?.trim() ?? "",
    dueDate: payload.dueDate,
    maxScore: payload.maxScore || 100,
    status: "aktif",
    createdAt: now,
    updatedAt: now,
  };

  const { error: insertErr } = await supabase.from("audit_logs").insert({
    actor_profile_id: actorProfileId,
    actor_role: "guru",
    action: "TASK_RECORD",
    entity_type: "task",
    entity_id: task.id,
    metadata: task as unknown as Record<string, unknown>,
  });
  if (insertErr) throw insertErr;

  // Kirim notifikasi ke seluruh siswa kelas tersebut
  const { data: classStudents } = await supabase
    .from("students")
    .select("profile_id")
    .eq("class_id", payload.classId)
    .eq("is_active", true);

  if (classStudents && classStudents.length > 0) {
    await supabase.from("notifications").insert(
      classStudents.map((st) => ({
        recipient_profile_id: st.profile_id,
        title: `Tugas Baru: ${task.title}`,
        message: `${task.teacherName} memberikan tugas ${task.subjectName} untuk kelas ${task.className}. Kumpulkan melalui menu Tugas di SIPSI Student.`,
        category: "sistem",
        link_to: "/tasks",
      })),
    );
  }

  return task;
}

export async function updateGuruTask(
  teacherId: string,
  taskId: string,
  payload: {
    title?: string;
    description?: string;
    answerKey?: string;
    dueDate?: string;
    maxScore?: number;
    status?: "aktif" | "ditutup";
  },
) {
  const supabase = getSupabaseAdmin();
  const found = await fetchTaskById(taskId);
  if (!found) throw notFound("Tugas tidak ditemukan.");
  if (found.task.teacherId !== teacherId) {
    throw forbidden("Anda tidak memiliki izin mengubah tugas guru lain.");
  }

  const updated: StoredTask = {
    ...found.task,
    ...(payload.title !== undefined ? { title: payload.title.trim() } : {}),
    ...(payload.description !== undefined
      ? { description: payload.description.trim() }
      : {}),
    ...(payload.answerKey !== undefined
      ? { answerKey: payload.answerKey.trim() }
      : {}),
    ...(payload.dueDate !== undefined ? { dueDate: payload.dueDate } : {}),
    ...(payload.maxScore !== undefined ? { maxScore: payload.maxScore } : {}),
    ...(payload.status !== undefined ? { status: payload.status } : {}),
    updatedAt: new Date().toISOString(),
  };

  const { error } = await supabase
    .from("audit_logs")
    .update({ metadata: updated as unknown as Record<string, unknown> })
    .eq("id", found.logId);
  if (error) throw error;

  return updated;
}

export async function deleteGuruTask(teacherId: string, taskId: string) {
  const supabase = getSupabaseAdmin();
  const found = await fetchTaskById(taskId);
  if (!found) throw notFound("Tugas tidak ditemukan.");
  if (found.task.teacherId !== teacherId) {
    throw forbidden("Anda tidak memiliki izin menghapus tugas guru lain.");
  }

  await supabase
    .from("audit_logs")
    .delete()
    .eq("action", "TASK_SUBMISSION")
    .like("entity_id", `${taskId}:%`);

  const { error } = await supabase
    .from("audit_logs")
    .delete()
    .eq("id", found.logId);
  if (error) throw error;

  return { id: taskId, message: "Tugas dan pengumpulannya berhasil dihapus." };
}

export async function getGuruTaskSubmissions(teacherId: string, taskId: string) {
  const supabase = getSupabaseAdmin();
  const found = await fetchTaskById(taskId);
  if (!found) throw notFound("Tugas tidak ditemukan.");
  if (found.task.teacherId !== teacherId) {
    throw forbidden("Anda tidak memiliki akses melihat tugas milik guru lain.");
  }

  const [{ data: classStudents, error: stErr }, subRows] = await Promise.all([
    supabase
      .from("students")
      .select("id, profile_id, nis, profiles!inner(full_name, email)")
      .eq("class_id", found.task.classId)
      .eq("is_active", true)
      .order("nis"),
    fetchSubmissionsForTask(taskId),
  ]);
  if (stErr) throw stErr;

  const subByStudent = new Map<string, StoredSubmission>();
  for (const row of subRows) {
    subByStudent.set(row.submission.studentId, row.submission);
  }

  const students = (classStudents ?? []).map((st) => {
    const prof = asSingle(
      st.profiles as
        | { full_name: string; email: string }
        | { full_name: string; email: string }[],
    );
    const sub = subByStudent.get(st.id as string) ?? null;

    return {
      studentId: st.id as string,
      profileId: st.profile_id as string,
      nis: st.nis as string,
      studentName: prof?.full_name ?? "-",
      studentEmail: prof?.email ?? "-",
      submissionStatus: !sub
        ? ("belum_dikumpulkan" as const)
        : sub.isGradeShared
          ? ("dinilai" as const)
          : ("dikumpulkan" as const),
      submission: sub,
    };
  });

  return {
    task: found.task,
    students,
  };
}

export async function aiGradeSingleSubmission(
  teacherId: string,
  actorProfileId: string,
  taskId: string,
  studentId: string,
) {
  const found = await fetchTaskById(taskId);
  if (!found) throw notFound("Tugas tidak ditemukan.");
  if (found.task.teacherId !== teacherId) {
    throw forbidden("Anda tidak memiliki izin mengoreksi tugas guru lain.");
  }

  const allSubs = await fetchSubmissionsForTask(taskId);
  const targetEntry = allSubs.find((s) => s.submission.studentId === studentId);
  if (!targetEntry) {
    throw badRequest("Siswa ini belum mengumpulkan tugas.");
  }

  const peerAnswers = allSubs
    .filter((s) => s.submission.studentId !== studentId)
    .map((s) => s.submission.answerText)
    .filter((txt) => txt.trim().length > 0);

  const aiResult = await evaluateSubmissionWithAi({
    taskTitle: found.task.title,
    subjectName: found.task.subjectName,
    taskDescription: found.task.description,
    answerKey: found.task.answerKey,
    maxScore: found.task.maxScore,
    studentName: targetEntry.submission.studentName,
    answerText: targetEntry.submission.answerText,
    attachmentUrl: targetEntry.submission.attachmentUrl,
    isLate: targetEntry.submission.isLate,
    peerAnswers,
  });

  const updated: StoredSubmission = {
    ...targetEntry.submission,
    gradingMode: "ai",
    aiGrading: aiResult,
    finalScore: aiResult.score,
    teacherFeedback: aiResult.summaryFeedback,
    updatedAt: new Date().toISOString(),
  };

  await upsertSubmissionRow(actorProfileId, "guru", updated);
  return updated;
}

export async function aiGradeAllSubmissions(
  teacherId: string,
  actorProfileId: string,
  taskId: string,
) {
  const found = await fetchTaskById(taskId);
  if (!found) throw notFound("Tugas tidak ditemukan.");
  if (found.task.teacherId !== teacherId) {
    throw forbidden("Anda tidak memiliki izin mengoreksi tugas guru lain.");
  }

  const allSubs = await fetchSubmissionsForTask(taskId);
  const targets = allSubs.filter((s) => !s.submission.isGradeShared);

  if (targets.length === 0) {
    return {
      gradedCount: 0,
      results: [] as StoredSubmission[],
    };
  }

  const results: StoredSubmission[] = [];
  for (const entry of targets) {
    const peerAnswers = allSubs
      .filter((s) => s.submission.studentId !== entry.submission.studentId)
      .map((s) => s.submission.answerText)
      .filter((txt) => txt.trim().length > 0);

    const aiResult = await evaluateSubmissionWithAi({
      taskTitle: found.task.title,
      subjectName: found.task.subjectName,
      taskDescription: found.task.description,
      answerKey: found.task.answerKey,
      maxScore: found.task.maxScore,
      studentName: entry.submission.studentName,
      answerText: entry.submission.answerText,
      attachmentUrl: entry.submission.attachmentUrl,
      isLate: entry.submission.isLate,
      peerAnswers,
    });

    const updated: StoredSubmission = {
      ...entry.submission,
      gradingMode: "ai",
      aiGrading: aiResult,
      finalScore:
        entry.submission.gradingMode === "manual" &&
        entry.submission.finalScore !== null
          ? entry.submission.finalScore
          : aiResult.score,
      teacherFeedback:
        entry.submission.gradingMode === "manual" &&
        entry.submission.teacherFeedback.trim().length > 0
          ? entry.submission.teacherFeedback
          : aiResult.summaryFeedback,
      updatedAt: new Date().toISOString(),
    };
    await upsertSubmissionRow(actorProfileId, "guru", updated);
    results.push(updated);
  }

  return {
    gradedCount: results.length,
    results,
  };
}

/**
 * Guru menyimpan nilai manual / hasil konfirmasi AI.
 * - Jika `shareToStudent = true`: langsung dibagikan ke HP siswa + kirim notifikasi.
 * - Jika `shareToStudent = false`: tersimpan sebagai draft konfirmasi guru (belum tampil di HP siswa).
 */
export async function finalizeGuruGrade(
  teacherId: string,
  actorProfileId: string,
  taskId: string,
  studentId: string,
  payload: {
    score: number;
    teacherFeedback?: string;
    gradingMode?: "ai" | "manual";
    shareToStudent?: boolean;
  },
) {
  const found = await fetchTaskById(taskId);
  if (!found) throw notFound("Tugas tidak ditemukan.");
  if (found.task.teacherId !== teacherId) {
    throw forbidden("Anda tidak memiliki izin menilai tugas guru lain.");
  }

  const targetEntry = await fetchSubmissionByKey(taskId, studentId);
  if (!targetEntry) {
    throw badRequest("Siswa ini belum mengumpulkan tugas.");
  }

  const clampedScore = Math.max(
    0,
    Math.min(found.task.maxScore, Math.round(payload.score)),
  );
  const now = new Date().toISOString();
  const shouldShare = Boolean(payload.shareToStudent);
  const wasShared = targetEntry.submission.isGradeShared;

  const updated: StoredSubmission = {
    ...targetEntry.submission,
    status: shouldShare ? "dinilai" : targetEntry.submission.status,
    gradingMode: payload.gradingMode ?? "manual",
    finalScore: clampedScore,
    teacherFeedback:
      payload.teacherFeedback?.trim() ||
      targetEntry.submission.aiGrading?.summaryFeedback ||
      "",
    gradedAt: now,
    isGradeShared: shouldShare ? true : wasShared,
    sharedAt: shouldShare
      ? now
      : targetEntry.submission.sharedAt,
    updatedAt: now,
  };

  await upsertSubmissionRow(actorProfileId, "guru", updated);

  if (shouldShare) {
    await notifyStudentGradeShared({
      studentId,
      taskTitle: found.task.title,
      subjectName: found.task.subjectName,
      score: clampedScore,
      maxScore: found.task.maxScore,
    });
  }

  return updated;
}

/**
 * Konfirmasi & Share (atau Tarik Kembali Share) nilai 1 siswa ke HP Siswa.
 */
export async function toggleShareSingleGrade(
  teacherId: string,
  actorProfileId: string,
  taskId: string,
  studentId: string,
  share: boolean,
) {
  const found = await fetchTaskById(taskId);
  if (!found) throw notFound("Tugas tidak ditemukan.");
  if (found.task.teacherId !== teacherId) {
    throw forbidden("Anda tidak memiliki izin membagikan nilai tugas guru lain.");
  }

  const targetEntry = await fetchSubmissionByKey(taskId, studentId);
  if (!targetEntry) {
    throw badRequest("Siswa ini belum mengumpulkan tugas.");
  }

  const resolvedScore =
    targetEntry.submission.finalScore ??
    targetEntry.submission.aiGrading?.score ??
    null;
  if (share && resolvedScore === null) {
    throw badRequest(
      "Siswa ini belum memiliki nilai (jalankan AI Koreksi atau isi nilai manual terlebih dahulu).",
    );
  }

  const now = new Date().toISOString();
  const updated: StoredSubmission = {
    ...targetEntry.submission,
    finalScore: resolvedScore,
    teacherFeedback:
      targetEntry.submission.teacherFeedback ||
      targetEntry.submission.aiGrading?.summaryFeedback ||
      "",
    status: share ? "dinilai" : "dikumpulkan",
    isGradeShared: share,
    sharedAt: share ? now : null,
    gradedAt: targetEntry.submission.gradedAt ?? now,
    updatedAt: now,
  };

  await upsertSubmissionRow(actorProfileId, "guru", updated);

  if (share && resolvedScore !== null) {
    await notifyStudentGradeShared({
      studentId,
      taskTitle: found.task.title,
      subjectName: found.task.subjectName,
      score: resolvedScore,
      maxScore: found.task.maxScore,
    });
  }

  return updated;
}

/**
 * Konfirmasi & Share Semua Nilai untuk seluruh siswa yang sudah mengumpulkan di kelas tugas ini!
 */
export async function shareAllTaskGrades(
  teacherId: string,
  actorProfileId: string,
  taskId: string,
) {
  const found = await fetchTaskById(taskId);
  if (!found) throw notFound("Tugas tidak ditemukan.");
  if (found.task.teacherId !== teacherId) {
    throw forbidden("Anda tidak memiliki izin membagikan nilai tugas guru lain.");
  }

  const allSubs = await fetchSubmissionsForTask(taskId);
  const toShare = allSubs.filter((s) => !s.submission.isGradeShared);

  if (toShare.length === 0) {
    return { sharedCount: 0 };
  }

  const now = new Date().toISOString();
  let sharedCount = 0;

  for (const entry of toShare) {
    let sub = entry.submission;

    // Jika kebetulan belum punya nilai AI maupun manual, jalankan AI Koreksi otomatis dulu
    if (sub.finalScore === null && !sub.aiGrading) {
      const peerAnswers = allSubs
        .filter((s) => s.submission.studentId !== sub.studentId)
        .map((s) => s.submission.answerText)
        .filter((txt) => txt.trim().length > 0);
      const aiResult = await evaluateSubmissionWithAi({
        taskTitle: found.task.title,
        subjectName: found.task.subjectName,
        taskDescription: found.task.description,
        answerKey: found.task.answerKey,
        maxScore: found.task.maxScore,
        studentName: sub.studentName,
        answerText: sub.answerText,
        attachmentUrl: sub.attachmentUrl,
        isLate: sub.isLate,
        peerAnswers,
      });
      sub = {
        ...sub,
        gradingMode: "ai",
        aiGrading: aiResult,
        finalScore: aiResult.score,
        teacherFeedback: aiResult.summaryFeedback,
      };
    }

    const score = sub.finalScore ?? sub.aiGrading?.score ?? 0;
    const updated: StoredSubmission = {
      ...sub,
      finalScore: score,
      teacherFeedback:
        sub.teacherFeedback || sub.aiGrading?.summaryFeedback || "",
      status: "dinilai",
      isGradeShared: true,
      sharedAt: now,
      gradedAt: sub.gradedAt ?? now,
      updatedAt: now,
    };

    await upsertSubmissionRow(actorProfileId, "guru", updated);
    await notifyStudentGradeShared({
      studentId: sub.studentId,
      taskTitle: found.task.title,
      subjectName: found.task.subjectName,
      score,
      maxScore: found.task.maxScore,
    });
    sharedCount += 1;
  }

  return { sharedCount };
}

// ============================================================================
// SISWA (MOBILE) SERVICES
// ============================================================================

export async function listSiswaTasks(studentId: string, classId: string) {
  const allRows = await fetchAllTaskRows();
  const classTasks = allRows
    .map((r) => r.task)
    .filter((t) => t.classId === classId);

  if (classTasks.length === 0) return [];

  const supabase = getSupabaseAdmin();
  const { data: mySubRows, error } = await supabase
    .from("audit_logs")
    .select("entity_id, metadata")
    .eq("action", "TASK_SUBMISSION")
    .eq("entity_type", "task_submission")
    .like("entity_id", `%:${studentId}`);

  if (error) throw error;

  const mySubMap = new Map<string, StoredSubmission>();
  for (const row of mySubRows ?? []) {
    const raw = row.metadata as unknown as StoredSubmission;
    if (raw?.taskId) mySubMap.set(raw.taskId, normalizeSubmission(raw));
  }

  return classTasks.map((task) => {
    const sub = mySubMap.get(task.id) ?? null;
    const shared = Boolean(sub?.isGradeShared);

    // KEAMANAN: Nilai & hasil koreksi AI HANYA dibuka ke siswa setelah Guru mengonfirmasi & men-share nilai!
    return {
      id: task.id,
      classId: task.classId,
      className: task.className,
      subjectId: task.subjectId,
      subjectCode: task.subjectCode,
      subjectName: task.subjectName,
      teacherName: task.teacherName,
      title: task.title,
      description: task.description,
      dueDate: task.dueDate,
      maxScore: task.maxScore,
      status: task.status,
      createdAt: task.createdAt,
      submissionStatus: !sub
        ? ("belum_dikumpulkan" as const)
        : shared
          ? ("dinilai" as const)
          : ("dikumpulkan" as const),
      mySubmission: sub
        ? {
            id: sub.id,
            answerText: sub.answerText,
            attachmentUrl: sub.attachmentUrl,
            notes: sub.notes,
            submittedAt: sub.submittedAt,
            isLate: sub.isLate,
            status: shared ? "dinilai" : "dikumpulkan",
            isGradeShared: shared,
            sharedAt: shared ? sub.sharedAt : null,
            finalScore: shared ? sub.finalScore : null,
            teacherFeedback: shared ? sub.teacherFeedback : "",
            gradedAt: shared ? sub.gradedAt : null,
            aiSummary:
              shared && sub.aiGrading
                ? {
                    gradeLetter: sub.aiGrading.gradeLetter,
                    summaryFeedback: sub.aiGrading.summaryFeedback,
                    strengths: sub.aiGrading.strengths,
                    improvements: sub.aiGrading.improvements,
                  }
                : null,
          }
        : null,
    };
  });
}

/**
 * Siswa mengumpulkan tugas → OTOMATIS dikoreksi AI di server sesuai kelas & rubrik tugas,
 * namun hasilnya disimpan sebagai draft (isGradeShared = false) sampai Guru mengonfirmasi & men-share nilai!
 */
export async function submitSiswaTask(
  studentId: string,
  profileId: string,
  classId: string,
  taskId: string,
  payload: {
    answerText?: string;
    attachmentUrl?: string;
    notes?: string;
  },
) {
  const supabase = getSupabaseAdmin();
  const found = await fetchTaskById(taskId);
  if (!found) throw notFound("Tugas tidak ditemukan.");
  if (found.task.classId !== classId) {
    throw forbidden("Tugas ini bukan untuk kelas Anda.");
  }
  if (found.task.status !== "aktif") {
    throw badRequest("Pengumpulan untuk tugas ini sudah ditutup oleh guru.");
  }

  const allSubs = await fetchSubmissionsForTask(taskId);
  const existing = allSubs.find((s) => s.submission.studentId === studentId);
  if (existing?.submission.isGradeShared) {
    throw badRequest(
      "Nilai tugas ini sudah dikonfirmasi & dibagikan oleh guru sehingga jawaban tidak dapat diubah lagi.",
    );
  }

  const { data: student } = await supabase
    .from("students")
    .select("id, nis, profiles!inner(full_name)")
    .eq("id", studentId)
    .single();
  const sProf = asSingle(
    student?.profiles as { full_name: string } | { full_name: string }[],
  );

  const now = new Date();
  const dueParsed = new Date(found.task.dueDate);
  const isLate = !Number.isNaN(dueParsed.getTime()) && now > dueParsed;
  const studentName = sProf?.full_name ?? "Siswa";
  const answerText = payload.answerText?.trim() ?? "";
  const attachmentUrl = payload.attachmentUrl?.trim() ?? "";

  // OTOMATIS JALANKAN AI KOREKSI SAAT SISWA MENGUMPULKAN TUGAS
  const peerAnswers = allSubs
    .filter((s) => s.submission.studentId !== studentId)
    .map((s) => s.submission.answerText)
    .filter((txt) => txt.trim().length > 0);

  const aiResult = await evaluateSubmissionWithAi({
    taskTitle: found.task.title,
    subjectName: found.task.subjectName,
    taskDescription: found.task.description,
    answerKey: found.task.answerKey,
    maxScore: found.task.maxScore,
    studentName,
    answerText,
    attachmentUrl,
    isLate,
    peerAnswers,
  });

  const submission: StoredSubmission = {
    id: existing?.submission.id ?? randomUUID(),
    taskId,
    studentId,
    studentName,
    studentNis: (student?.nis as string) ?? "-",
    answerText,
    attachmentUrl,
    notes: payload.notes?.trim() ?? "",
    submittedAt: now.toISOString(),
    isLate,
    status: "dikumpulkan",
    gradingMode: "ai",
    aiGrading: aiResult,
    finalScore: aiResult.score,
    teacherFeedback: aiResult.summaryFeedback,
    gradedAt: now.toISOString(),
    isGradeShared: false, // Tersembunyi dari siswa sampai Guru konfirmasi & Share!
    sharedAt: null,
    updatedAt: now.toISOString(),
  };

  await upsertSubmissionRow(profileId, "siswa", submission);

  // Kembalikan konfirmasi aman ke siswa TANPA membocorkan nilai sebelum di-share guru
  return {
    id: submission.id,
    taskId: submission.taskId,
    studentId: submission.studentId,
    submittedAt: submission.submittedAt,
    isLate: submission.isLate,
    status: "dikumpulkan" as const,
    isGradeShared: false,
    aiAutoChecked: true,
  };
}
