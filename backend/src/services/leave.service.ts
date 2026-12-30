import { randomUUID } from "node:crypto";
import { getSupabaseAdmin } from "../config/supabase.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/app-error.js";
import { dispatchParentAttendanceNotification } from "./parent-notification.service.js";

export type LeaveRequestType = "izin" | "sakit";
export type LeaveRequestStatus = "menunggu" | "disetujui" | "ditolak";

export interface LeaveRequestDto {
  id: string;
  studentId: string;
  studentProfileId: string;
  studentName: string;
  studentNis: string;
  classId: string;
  className: string;
  type: LeaveRequestType;
  date: string; // YYYY-MM-DD
  reason: string;
  attachmentUrl: string;
  status: LeaveRequestStatus;
  reviewedByName: string | null;
  reviewedByProfileId: string | null;
  reviewNotes: string;
  reviewedAt: string | null;
  syncedSessionCount: number;
  createdAt: string;
  updatedAt: string;
}

function asSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

async function fetchAllLeaveRows(): Promise<
  { logId: string; leave: LeaveRequestDto }[]
> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, entity_id, metadata, created_at, updated_at")
    .eq("action", "LEAVE_REQUEST")
    .eq("entity_type", "leave_request")
    .order("created_at", { ascending: false });

  if (error) throw error;

  const seen = new Set<string>();
  const results: { logId: string; leave: LeaveRequestDto }[] = [];
  for (const row of data ?? []) {
    const meta = row.metadata as unknown as LeaveRequestDto | null;
    if (!meta || !meta.id) continue;
    if (seen.has(meta.id)) continue;
    seen.add(meta.id);
    results.push({
      logId: row.id as string,
      leave: {
        ...meta,
        attachmentUrl: meta.attachmentUrl ?? "",
        reviewNotes: meta.reviewNotes ?? "",
        syncedSessionCount: Number(meta.syncedSessionCount ?? 0),
        createdAt: meta.createdAt || (row.created_at as string),
        updatedAt: meta.updatedAt || (row.updated_at as string),
      },
    });
  }
  return results;
}

export async function listSiswaLeaveRequests(
  studentId: string,
): Promise<LeaveRequestDto[]> {
  const rows = await fetchAllLeaveRows();
  return rows
    .map((r) => r.leave)
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function submitSiswaLeaveRequest(
  studentId: string,
  studentProfileId: string,
  studentClassId: string,
  payload: {
    type: LeaveRequestType;
    date: string;
    reason: string;
    attachmentUrl?: string;
  },
): Promise<LeaveRequestDto> {
  const existingRows = await fetchAllLeaveRows();
  const duplicate = existingRows.find(
    (r) =>
      r.leave.studentId === studentId &&
      r.leave.date === payload.date &&
      (r.leave.status === "menunggu" || r.leave.status === "disetujui"),
  );
  if (duplicate) {
    throw conflict(
      `Anda sudah memiliki pengajuan ${duplicate.leave.type} berstatus "${duplicate.leave.status}" untuk tanggal ${payload.date}.`,
    );
  }

  const supabase = getSupabaseAdmin();
  const [{ data: student }, { data: cls }] = await Promise.all([
    supabase
      .from("students")
      .select("id, nis, profiles!inner(full_name)")
      .eq("id", studentId)
      .maybeSingle(),
    supabase
      .from("classes")
      .select("id, name, homeroom_teacher_id")
      .eq("id", studentClassId)
      .maybeSingle(),
  ]);

  if (!student || !cls) {
    throw notFound("Data siswa atau kelas tidak ditemukan.");
  }

  const stProf = asSingle(
    student.profiles as { full_name: string } | { full_name: string }[],
  );
  const nowIso = new Date().toISOString();
  const leave: LeaveRequestDto = {
    id: randomUUID(),
    studentId,
    studentProfileId,
    studentName: stProf?.full_name ?? "Siswa",
    studentNis: (student.nis as string) ?? "-",
    classId: cls.id as string,
    className: cls.name as string,
    type: payload.type,
    date: payload.date,
    reason: payload.reason.trim(),
    attachmentUrl: payload.attachmentUrl?.trim() ?? "",
    status: "menunggu",
    reviewedByName: null,
    reviewedByProfileId: null,
    reviewNotes: "",
    reviewedAt: null,
    syncedSessionCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const { error: insertErr } = await supabase.from("audit_logs").insert({
    actor_profile_id: studentProfileId,
    actor_role: "siswa",
    action: "LEAVE_REQUEST",
    entity_type: "leave_request",
    entity_id: leave.id,
    metadata: leave as unknown as Record<string, unknown>,
  });
  if (insertErr) throw insertErr;

  // Kirim notifikasi ke guru pengampu kelas (dan wali kelas) agar segera ditinjau
  try {
    const { data: assignments } = await supabase
      .from("teacher_assignments")
      .select("teacher_id, teachers!inner(profile_id)")
      .eq("class_id", studentClassId)
      .eq("is_active", true);

    const teacherProfileIds = new Set<string>();
    for (const a of assignments ?? []) {
      const t = asSingle(
        a.teachers as { profile_id: string } | { profile_id: string }[],
      );
      if (t?.profile_id) teacherProfileIds.add(t.profile_id);
    }

    if (cls.homeroom_teacher_id) {
      const { data: homeroom } = await supabase
        .from("teachers")
        .select("profile_id")
        .eq("id", cls.homeroom_teacher_id)
        .maybeSingle();
      if (homeroom?.profile_id) {
        teacherProfileIds.add(homeroom.profile_id as string);
      }
    }

    const typeLabel = leave.type === "sakit" ? "Sakit" : "Izin";
    const { data: adminProfiles } = await supabase
      .from("profiles")
      .select("id")
      .eq("role", "admin")
      .eq("is_active", true);
    for (const adm of adminProfiles ?? []) {
      if (adm.id) teacherProfileIds.add(adm.id as string);
    }

    if (teacherProfileIds.size > 0) {
      await supabase.from("notifications").insert(
        Array.from(teacherProfileIds).map((recipientId) => ({
          recipient_profile_id: recipientId,
          title: `Pengajuan ${typeLabel}: ${leave.studentName} (${leave.className})`,
          message: `${leave.studentName} mengajukan ${typeLabel.toLowerCase()} tanggal ${leave.date}: "${leave.reason}". Tinjau di menu Rekap Absensi.`,
          category: "izin",
          link_to: "/rekap-absensi",
          is_read: false,
        })),
      );
    }
  } catch {
    // Jangan gagalkan pengajuan siswa jika penulisan notifikasi guru gagal
  }

  return leave;
}

async function getTeacherManagedClassIds(teacherId: string): Promise<Set<string>> {
  const supabase = getSupabaseAdmin();
  const [{ data: assignments }, { data: homerooms }] = await Promise.all([
    supabase
      .from("teacher_assignments")
      .select("class_id")
      .eq("teacher_id", teacherId)
      .eq("is_active", true),
    supabase
      .from("classes")
      .select("id")
      .eq("homeroom_teacher_id", teacherId)
      .eq("is_active", true),
  ]);

  const classIds = new Set<string>();
  for (const row of assignments ?? []) {
    if (row.class_id) classIds.add(row.class_id as string);
  }
  for (const row of homerooms ?? []) {
    if (row.id) classIds.add(row.id as string);
  }
  return classIds;
}

export async function listGuruLeaveRequests(
  teacherId: string,
  statusFilter: "ALL" | LeaveRequestStatus = "ALL",
): Promise<LeaveRequestDto[]> {
  const [classIds, rows] = await Promise.all([
    getTeacherManagedClassIds(teacherId),
    fetchAllLeaveRows(),
  ]);

  return rows
    .map((r) => r.leave)
    .filter((item) => {
      if (!classIds.has(item.classId)) return false;
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      return true;
    })
    .sort((a, b) => {
      // Prioritaskan yang masih 'menunggu' di paling atas
      if (a.status === "menunggu" && b.status !== "menunggu") return -1;
      if (a.status !== "menunggu" && b.status === "menunggu") return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export async function listAdminLeaveRequests(
  statusFilter: "ALL" | LeaveRequestStatus = "ALL",
): Promise<LeaveRequestDto[]> {
  const rows = await fetchAllLeaveRows();
  return rows
    .map((r) => r.leave)
    .filter((item) =>
      statusFilter === "ALL" ? true : item.status === statusFilter,
    )
    .sort((a, b) => {
      if (a.status === "menunggu" && b.status !== "menunggu") return -1;
      if (a.status !== "menunggu" && b.status === "menunggu") return 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

async function applyLeaveReviewDecision(params: {
  found: { logId: string; leave: LeaveRequestDto };
  reviewerProfileId: string;
  reviewerName: string;
  reviewerRole: "guru" | "admin";
  decision: "disetujui" | "ditolak";
  reviewNotes?: string;
}): Promise<LeaveRequestDto> {
  const { found, reviewerProfileId, reviewerName, reviewerRole, decision } = params;
  if (found.leave.status !== "menunggu") {
    throw badRequest(
      `Pengajuan ini sudah diproses sebelumnya dengan status "${found.leave.status}".`,
    );
  }

  const supabase = getSupabaseAdmin();
  let syncedSessionCount = 0;

  // Jika disetujui, sinkronkan otomatis ke attendance_records sesi yang belum dikunci ('belum_dimulai' / 'berlangsung') pada tanggal tsb
  if (decision === "disetujui") {
    const { data: matchingSessions } = await supabase
      .from("attendance_sessions")
      .select("id, status")
      .eq("class_id", found.leave.classId)
      .eq("session_date", found.leave.date)
      .in("status", ["belum_dimulai", "berlangsung"]);

    const typeLabel = found.leave.type === "sakit" ? "Sakit" : "Izin";
    for (const sess of matchingSessions ?? []) {
      const { error: upsertErr } = await supabase
        .from("attendance_records")
        .upsert(
          {
            session_id: sess.id as string,
            student_id: found.leave.studentId,
            status: found.leave.type,
            verification_method: "manual_guru",
            notes: `${typeLabel} disetujui ${reviewerName}: ${found.leave.reason}`,
            recorded_by: reviewerProfileId,
          },
          { onConflict: "session_id,student_id" },
        );
      if (!upsertErr) {
        syncedSessionCount += 1;
      }
    }
  }

  const nowIso = new Date().toISOString();
  const updated: LeaveRequestDto = {
    ...found.leave,
    status: decision,
    reviewedByName: reviewerName,
    reviewedByProfileId: reviewerProfileId,
    reviewNotes: params.reviewNotes?.trim() ?? "",
    reviewedAt: nowIso,
    syncedSessionCount,
    updatedAt: nowIso,
  };

  const { error: updateErr } = await supabase
    .from("audit_logs")
    .update({
      metadata: updated as unknown as Record<string, unknown>,
    })
    .eq("id", found.logId);
  if (updateErr) throw updateErr;

  // Kirim notifikasi ke HP siswa agar langsung muncul banner status pengajuan
  try {
    const typeLabel = updated.type === "sakit" ? "Sakit" : "Izin";
    const approved = decision === "disetujui";
    const noteSuffix = updated.reviewNotes
      ? ` Catatan ${reviewerRole === "admin" ? "admin" : "guru"}: "${updated.reviewNotes}".`
      : "";
    const syncSuffix =
      approved && syncedSessionCount > 0
        ? ` Status kehadiran pada ${syncedSessionCount} sesi hari tersebut sudah otomatis diperbarui.`
        : "";

    await supabase.from("notifications").insert({
      recipient_profile_id: updated.studentProfileId,
      title: `Pengajuan ${typeLabel} ${approved ? "Disetujui" : "Ditolak"}`,
      message: `${reviewerName} telah ${approved ? "menyetujui" : "menolak"} pengajuan ${typeLabel.toLowerCase()} Anda untuk tanggal ${updated.date}.${syncSuffix}${noteSuffix}`,
      category: "izin",
      link_to: "/leave-requests",
      is_read: false,
    });
  } catch {
    // Jangan gagalkan review jika notifikasi gagal ditulis
  }

  if (decision === "disetujui") {
    try {
      await dispatchParentAttendanceNotification({
        actorProfileId: reviewerProfileId,
        actorRole: reviewerRole,
        studentId: updated.studentId,
        attendanceStatus: updated.type,
        subjectName: "Konfirmasi Izin / Sakit Sekolah",
        date: updated.date,
        notes: updated.reason,
        triggerSource: "persetujuan_izin",
      });
    } catch {
      // Abaikan bila notifikasi orang tua gagal
    }
  }

  return updated;
}

export async function reviewGuruLeaveRequest(
  teacherId: string,
  reviewerProfileId: string,
  reviewerName: string,
  leaveId: string,
  payload: {
    decision: "disetujui" | "ditolak";
    reviewNotes?: string;
  },
): Promise<LeaveRequestDto> {
  const [classIds, rows] = await Promise.all([
    getTeacherManagedClassIds(teacherId),
    fetchAllLeaveRows(),
  ]);

  const found = rows.find((r) => r.leave.id === leaveId);
  if (!found) {
    throw notFound("Pengajuan izin/sakit tidak ditemukan.");
  }

  if (!classIds.has(found.leave.classId)) {
    throw forbidden(
      "Anda tidak memiliki izin meninjau pengajuan siswa di luar kelas yang Anda ampu.",
    );
  }

  return applyLeaveReviewDecision({
    found,
    reviewerProfileId,
    reviewerName,
    reviewerRole: "guru",
    decision: payload.decision,
    reviewNotes: payload.reviewNotes,
  });
}

export async function reviewAdminLeaveRequest(
  reviewerProfileId: string,
  reviewerName: string,
  leaveId: string,
  payload: {
    decision: "disetujui" | "ditolak";
    reviewNotes?: string;
  },
): Promise<LeaveRequestDto> {
  const rows = await fetchAllLeaveRows();
  const found = rows.find((r) => r.leave.id === leaveId);
  if (!found) {
    throw notFound("Pengajuan izin/sakit tidak ditemukan.");
  }

  return applyLeaveReviewDecision({
    found,
    reviewerProfileId,
    reviewerName,
    reviewerRole: "admin",
    decision: payload.decision,
    reviewNotes: payload.reviewNotes,
  });
}
