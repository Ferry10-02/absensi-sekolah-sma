import { env } from "../config/env.js";
import { getSupabaseAdmin } from "../config/supabase.js";
import type {
  AttendanceSessionStatus,
  AttendanceStatus,
  VerificationMethod,
} from "../types/api.js";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
} from "../utils/app-error.js";
import { formatTimeHHMM, formatTimestampToHHMM } from "../utils/date.js";
import { buildPaginationMeta } from "../utils/response.js";
import { dispatchParentAttendanceNotification } from "./parent-notification.service.js";
import { getSchoolSettings } from "./settings.service.js";

function asSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export interface SessionStatsDto {
  totalStudents: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpa: number;
  attendanceRate: number;
}

export interface SessionStudentDto {
  studentId: string;
  nis: string;
  nisn: string;
  studentName: string;
  gender: "L" | "P";
  status: AttendanceStatus;
  checkInTime: string | null;
  gpsDistanceMeters: number | null;
  verificationMethod: VerificationMethod;
  notes: string;
  updatedAt: string;
}

export interface SessionDto {
  id: string;
  scheduleId: string | null;
  teacherId: string;
  teacherName: string;
  teacherNip: string;
  classId: string;
  className: string;
  grade: "X" | "XI" | "XII";
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  room: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  radiusMeters: number;
  schoolLat: number;
  schoolLng: number;
  status: AttendanceSessionStatus;
  startedAt: string | null;
  finishedAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  stats: SessionStatsDto;
  students: SessionStudentDto[];
}

export function computeSessionStats(
  students: { status: AttendanceStatus }[],
): SessionStatsDto {
  let hadir = 0;
  let terlambat = 0;
  let izin = 0;
  let sakit = 0;
  let alpa = 0;

  for (const s of students) {
    if (s.status === "hadir") hadir += 1;
    else if (s.status === "terlambat") terlambat += 1;
    else if (s.status === "izin") izin += 1;
    else if (s.status === "sakit") sakit += 1;
    else alpa += 1;
  }

  const totalStudents = students.length;
  const attendanceRate =
    totalStudents > 0
      ? Number((((hadir + terlambat) / totalStudents) * 100).toFixed(1))
      : 0;

  return {
    totalStudents,
    hadir,
    terlambat,
    izin,
    sakit,
    alpa,
    attendanceRate,
  };
}

export async function hydrateSessionRows(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rawSessions: any[],
): Promise<SessionDto[]> {
  if (rawSessions.length === 0) return [];
  const supabase = getSupabaseAdmin();
  const sessionIds = rawSessions.map((s) => s.id as string);

  const { data: rawRecords, error: recErr } = await supabase
    .from("attendance_records")
    .select(
      "session_id, student_id, status, check_in_at, gps_distance_meters, verification_method, notes, updated_at, students!inner(id, nis, nisn, gender, profiles!inner(full_name))",
    )
    .in("session_id", sessionIds);

  if (recErr) throw recErr;

  const recordsBySession = new Map<string, SessionStudentDto[]>();
  for (const rec of rawRecords ?? []) {
    const st = asSingle(
      rec.students as
        | {
            id: string;
            nis: string;
            nisn: string;
            gender: "L" | "P";
            profiles: { full_name: string } | { full_name: string }[];
          }
        | {
            id: string;
            nis: string;
            nisn: string;
            gender: "L" | "P";
            profiles: { full_name: string } | { full_name: string }[];
          }[],
    );
    const prof = asSingle(st?.profiles);
    const list = recordsBySession.get(rec.session_id as string) ?? [];
    list.push({
      studentId: rec.student_id as string,
      nis: st?.nis ?? "-",
      nisn: st?.nisn ?? "-",
      studentName: prof?.full_name ?? "-",
      gender: st?.gender ?? "L",
      status: rec.status as AttendanceStatus,
      checkInTime: formatTimestampToHHMM(rec.check_in_at as string | null),
      gpsDistanceMeters:
        rec.gps_distance_meters !== null &&
        rec.gps_distance_meters !== undefined
          ? Number(rec.gps_distance_meters)
          : null,
      verificationMethod: rec.verification_method as VerificationMethod,
      notes: (rec.notes as string) ?? "",
      updatedAt: rec.updated_at as string,
    });
    recordsBySession.set(rec.session_id as string, list);
  }

  return rawSessions.map((row) => {
    const cls = asSingle(
      row.classes as
        | { id: string; name: string; grade: "X" | "XI" | "XII"; room: string }
        | { id: string; name: string; grade: "X" | "XI" | "XII"; room: string }[],
    );
    const subj = asSingle(
      row.subjects as
        | { id: string; code: string; name: string }
        | { id: string; code: string; name: string }[],
    );
    const teacher = asSingle(
      row.teachers as
        | {
            id: string;
            nip: string;
            profiles: { full_name: string } | { full_name: string }[];
          }
        | {
            id: string;
            nip: string;
            profiles: { full_name: string } | { full_name: string }[];
          }[],
    );
    const tProf = asSingle(teacher?.profiles);
    const students = (recordsBySession.get(row.id as string) ?? []).sort(
      (a, b) => a.nis.localeCompare(b.nis),
    );

    return {
      id: row.id as string,
      scheduleId: (row.schedule_id as string | null) ?? null,
      teacherId: row.teacher_id as string,
      teacherName: tProf?.full_name ?? "-",
      teacherNip: teacher?.nip ?? "-",
      classId: row.class_id as string,
      className: cls?.name ?? "-",
      grade: cls?.grade ?? "X",
      subjectId: row.subject_id as string,
      subjectCode: subj?.code ?? "-",
      subjectName: subj?.name ?? "-",
      room: (row.room as string) || cls?.room || "",
      date: row.session_date as string,
      startTime: formatTimeHHMM(row.start_time as string),
      endTime: formatTimeHHMM(row.end_time as string),
      durationMinutes: Number(row.duration_minutes ?? 90),
      radiusMeters: Number(row.radius_meters ?? env.DEFAULT_ATTENDANCE_RADIUS_METERS),
      schoolLat: Number(row.school_lat ?? env.SCHOOL_LATITUDE),
      schoolLng: Number(row.school_lng ?? env.SCHOOL_LONGITUDE),
      status: row.status as AttendanceSessionStatus,
      startedAt: (row.started_at as string | null) ?? null,
      finishedAt: (row.finished_at as string | null) ?? null,
      notes: (row.notes as string) ?? "",
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
      stats: computeSessionStats(students),
      students,
    };
  });
}

async function fetchRawOwnedSession(teacherId: string, sessionId: string) {
  const supabase = getSupabaseAdmin();
  const { data: session, error } = await supabase
    .from("attendance_sessions")
    .select(
      "id, schedule_id, teacher_id, class_id, subject_id, session_date, start_time, end_time, room, duration_minutes, radius_meters, school_lat, school_lng, status, started_at, finished_at, notes, created_at, updated_at, classes!inner(id, name, grade, room), subjects!inner(id, code, name), teachers!inner(id, nip, profiles!inner(full_name))",
    )
    .eq("id", sessionId)
    .maybeSingle();

  if (error) throw error;
  if (!session) {
    throw notFound("Sesi absensi tidak ditemukan.");
  }

  if (session.teacher_id !== teacherId) {
    throw forbidden(
      "Anda tidak memiliki izin mengelola sesi absensi milik guru lain.",
    );
  }

  return session;
}

export async function listGuruSessions(
  teacherId: string,
  filter: {
    page: number;
    limit: number;
    startDate?: string;
    endDate?: string;
    classId?: string;
    subjectId?: string;
    status: "ALL" | AttendanceSessionStatus;
    search: string;
  },
) {
  const supabase = getSupabaseAdmin();
  let query = supabase
    .from("attendance_sessions")
    .select(
      "id, schedule_id, teacher_id, class_id, subject_id, session_date, start_time, end_time, room, duration_minutes, radius_meters, school_lat, school_lng, status, started_at, finished_at, notes, created_at, updated_at, classes!inner(id, name, grade, room), subjects!inner(id, code, name), teachers!inner(id, nip, profiles!inner(full_name))",
    )
    .eq("teacher_id", teacherId)
    .order("session_date", { ascending: false })
    .order("start_time", { ascending: false });

  if (filter.startDate) query = query.gte("session_date", filter.startDate);
  if (filter.endDate) query = query.lte("session_date", filter.endDate);
  if (filter.classId && filter.classId !== "ALL")
    query = query.eq("class_id", filter.classId);
  if (filter.subjectId && filter.subjectId !== "ALL")
    query = query.eq("subject_id", filter.subjectId);
  if (filter.status !== "ALL") query = query.eq("status", filter.status);

  const { data, error } = await query;
  if (error) throw error;

  const hydrated = await hydrateSessionRows(data ?? []);
  const q = filter.search.trim().toLowerCase();
  const filtered = q
    ? hydrated.filter((s) =>
        `${s.className} ${s.subjectName} ${s.subjectCode} ${s.room} ${s.date} ${s.notes}`
          .toLowerCase()
          .includes(q),
      )
    : hydrated;

  const total = filtered.length;
  const start = (filter.page - 1) * filter.limit;
  return {
    items: filtered.slice(start, start + filter.limit),
    meta: buildPaginationMeta(filter.page, filter.limit, total),
  };
}

export async function getGuruSessionDetail(
  teacherId: string,
  sessionId: string,
): Promise<SessionDto> {
  const raw = await fetchRawOwnedSession(teacherId, sessionId);
  const [hydrated] = await hydrateSessionRows([raw]);
  return hydrated;
}

export async function getGuruSessionStudents(
  teacherId: string,
  sessionId: string,
): Promise<SessionStudentDto[]> {
  const detail = await getGuruSessionDetail(teacherId, sessionId);
  return detail.students;
}

export async function createGuruSession(
  teacherId: string,
  actorProfileId: string,
  payload: {
    scheduleId?: string | null;
    classId: string;
    subjectId: string;
    date: string;
    startTime: string;
    endTime: string;
    room?: string;
    durationMinutes: number;
    radiusMeters: number;
    schoolLat?: number;
    schoolLng?: number;
    notes?: string;
  },
): Promise<SessionDto> {
  const supabase = getSupabaseAdmin();

  // 1. Validasi penugasan: Guru HANYA boleh membuka sesi untuk kelas & mapel yang ditugaskan
  const { data: assignment, error: assignErr } = await supabase
    .from("teacher_assignments")
    .select("id")
    .eq("teacher_id", teacherId)
    .eq("class_id", payload.classId)
    .eq("subject_id", payload.subjectId)
    .eq("is_active", true)
    .maybeSingle();

  if (assignErr) throw assignErr;
  if (!assignment) {
    throw forbidden(
      "Anda tidak ditugaskan mengajar mata pelajaran tersebut pada kelas yang dipilih.",
    );
  }

  // 2. Cek duplikasi sesi (jadwal sama atau slot kelas+mapel+tanggal+jam mulai sama)
  let dupQuery = supabase
    .from("attendance_sessions")
    .select("id, status")
    .eq("session_date", payload.date)
    .eq("class_id", payload.classId)
    .eq("subject_id", payload.subjectId)
    .eq("start_time", `${payload.startTime}:00`);

  const { data: existingSlot } = await dupQuery.maybeSingle();
  if (existingSlot) {
    throw conflict(
      "Sesi absensi untuk kelas, mata pelajaran, dan jam tersebut pada tanggal ini sudah dibuat.",
      { existingSessionId: existingSlot.id },
    );
  }

  if (payload.scheduleId) {
    const { data: existingScheduleSession } = await supabase
      .from("attendance_sessions")
      .select("id, status")
      .eq("schedule_id", payload.scheduleId)
      .eq("session_date", payload.date)
      .maybeSingle();

    if (existingScheduleSession) {
      throw conflict(
        "Sesi absensi untuk jadwal mengajar ini pada tanggal tersebut sudah tersedia.",
        { existingSessionId: existingScheduleSession.id },
      );
    }
  }

  // 3. Buat sesi absensi baru dengan status awal "belum_dimulai" (sinkron dengan Pengaturan Sekolah)
  const schoolCfg = await getSchoolSettings().catch(() => null);
  const { data: created, error: createErr } = await supabase
    .from("attendance_sessions")
    .insert({
      schedule_id: payload.scheduleId ?? null,
      teacher_id: teacherId,
      class_id: payload.classId,
      subject_id: payload.subjectId,
      session_date: payload.date,
      start_time: `${payload.startTime}:00`,
      end_time: `${payload.endTime}:00`,
      room: payload.room ?? "",
      duration_minutes: payload.durationMinutes,
      radius_meters:
        payload.radiusMeters ??
        schoolCfg?.defaultRadiusMeters ??
        env.DEFAULT_ATTENDANCE_RADIUS_METERS,
      school_lat: payload.schoolLat ?? schoolCfg?.schoolLat ?? env.SCHOOL_LATITUDE,
      school_lng: payload.schoolLng ?? schoolCfg?.schoolLng ?? env.SCHOOL_LONGITUDE,
      status: "belum_dimulai",
      notes: payload.notes ?? "",
    })
    .select("id")
    .single();

  if (createErr) throw createErr;

  // 4. Inisialisasi daftar siswa kelas sebagai record awal (tidak_hadir / belum_absen)
  const { data: classStudents } = await supabase
    .from("students")
    .select("id")
    .eq("class_id", payload.classId)
    .eq("is_active", true);

  if (classStudents && classStudents.length > 0) {
    const seedRecords = classStudents.map((st) => ({
      session_id: created.id,
      student_id: st.id,
      status: "tidak_hadir",
      verification_method: "belum_absen",
      notes: "Menunggu sesi dimulai",
      recorded_by: actorProfileId,
    }));

    const { error: initRecErr } = await supabase
      .from("attendance_records")
      .upsert(seedRecords, { onConflict: "session_id,student_id" });
    if (initRecErr) throw initRecErr;
  }

  return getGuruSessionDetail(teacherId, created.id as string);
}

export async function startGuruSession(
  teacherId: string,
  sessionId: string,
  locationOverride?: {
    schoolLat?: number;
    schoolLng?: number;
    radiusMeters?: number;
  },
): Promise<SessionDto> {
  const raw = await fetchRawOwnedSession(teacherId, sessionId);
  if (raw.status === "selesai") {
    throw conflict("Sesi yang sudah selesai tidak dapat dimulai ulang.");
  }
  if (raw.status === "berlangsung") {
    return getGuruSessionDetail(teacherId, sessionId);
  }

  const supabase = getSupabaseAdmin();
  const { data: activeConflict } = await supabase
    .from("attendance_sessions")
    .select("id")
    .eq("class_id", raw.class_id)
    .eq("session_date", raw.session_date)
    .eq("status", "berlangsung")
    .neq("id", sessionId)
    .maybeSingle();

  if (activeConflict) {
    throw conflict(
      "Masih ada sesi lain yang sedang berlangsung di kelas ini. Akhiri sesi tersebut terlebih dahulu.",
    );
  }

  const updatePayload: Record<string, unknown> = {
    status: "berlangsung",
    started_at: new Date().toISOString(),
  };
  if (typeof locationOverride?.schoolLat === "number") {
    updatePayload.school_lat = locationOverride.schoolLat;
  }
  if (typeof locationOverride?.schoolLng === "number") {
    updatePayload.school_lng = locationOverride.schoolLng;
  }
  if (typeof locationOverride?.radiusMeters === "number") {
    updatePayload.radius_meters = locationOverride.radiusMeters;
  }

  const { error: updErr } = await supabase
    .from("attendance_sessions")
    .update(updatePayload)
    .eq("id", sessionId)
    .eq("teacher_id", teacherId);

  if (updErr) throw updErr;

  const detail = await getGuruSessionDetail(teacherId, sessionId);

  // Kirim notifikasi sesi aktif ke seluruh siswa kelas terkait secara non-blocking
  try {
    const { data: classStudents } = await supabase
      .from("students")
      .select("profile_id")
      .eq("class_id", raw.class_id)
      .eq("is_active", true);

    if (classStudents && classStudents.length > 0) {
      const notifRows = classStudents
        .filter((s) => Boolean(s.profile_id))
        .map((s) => ({
          recipient_profile_id: s.profile_id as string,
          title: `Sesi Presensi ${detail.subjectName} Dibuka`,
          message: `${detail.teacherName} telah membuka sesi presensi ${detail.subjectName} (${detail.startTime}–${detail.endTime}) di ${detail.room || detail.className}. Silakan lakukan check-in sekarang.`,
          category: "sesi",
          link_to: "/attendance",
          is_read: false,
        }));

      if (notifRows.length > 0) {
        await supabase.from("notifications").insert(notifRows);
      }
    }
  } catch {
    // Jangan gagalkan pembukaan sesi bila penulisan notifikasi gagal
  }

  return detail;
}

export async function saveGuruSessionAttendance(
  teacherId: string,
  actorProfileId: string,
  sessionId: string,
  payload: {
    records: {
      studentId: string;
      status: AttendanceStatus;
      notes: string;
    }[];
  },
): Promise<SessionDto> {
  const raw = await fetchRawOwnedSession(teacherId, sessionId);

  if (raw.status === "selesai") {
    throw conflict(
      "Sesi absensi sudah selesai dan terkunci. Perubahan kehadiran tidak diizinkan.",
    );
  }

  if (raw.status !== "berlangsung") {
    throw badRequest(
      "Sesi absensi belum dimulai. Mulai sesi terlebih dahulu sebelum menyimpan presensi.",
    );
  }

  const supabase = getSupabaseAdmin();
  const { data: validStudents, error: stErr } = await supabase
    .from("students")
    .select("id")
    .eq("class_id", raw.class_id)
    .eq("is_active", true);

  if (stErr) throw stErr;
  const allowedStudentIds = new Set((validStudents ?? []).map((s) => s.id as string));

  for (const rec of payload.records) {
    if (!allowedStudentIds.has(rec.studentId)) {
      throw forbidden(
        `Siswa ${rec.studentId} tidak terdaftar pada kelas sesi ini.`,
      );
    }
  }

  // Ambil record eksisting agar data check-in mobile (GPS + Wajah) tidak hilang
  // bila status siswa tetap sama atau hanya catatan yang diperbarui oleh guru.
  const { data: existingRows } = await supabase
    .from("attendance_records")
    .select(
      "student_id, status, check_in_at, check_in_lat, check_in_lng, gps_accuracy_meters, gps_distance_meters, verification_method, face_verified, face_confidence",
    )
    .eq("session_id", sessionId);

  const existingMap = new Map(
    (existingRows ?? []).map((r) => [r.student_id as string, r]),
  );

  const nowIso = new Date().toISOString();
  const rowsToUpsert = payload.records.map((rec) => {
    const prev = existingMap.get(rec.studentId);
    const isPresent = rec.status === "hadir" || rec.status === "terlambat";
    const keepMobileMeta =
      prev?.verification_method === "gps_wajah" && isPresent;

    return {
      session_id: sessionId,
      student_id: rec.studentId,
      status: rec.status,
      check_in_at: keepMobileMeta
        ? (prev.check_in_at as string | null) ?? nowIso
        : isPresent
          ? nowIso
          : null,
      verification_method: keepMobileMeta
        ? "gps_wajah"
        : rec.status === "tidak_hadir"
          ? "belum_absen"
          : "manual_guru",
      notes: rec.notes.trim(),
      recorded_by: actorProfileId,
    };
  });

  const { error: upsertErr } = await supabase
    .from("attendance_records")
    .upsert(rowsToUpsert, { onConflict: "session_id,student_id" });

  if (upsertErr) throw upsertErr;

  const detail = await getGuruSessionDetail(teacherId, sessionId);

  // Kirim/catat notifikasi orang tua untuk siswa yang statusnya diubah guru secara manual
  try {
    for (const rec of payload.records) {
      const prev = existingMap.get(rec.studentId);
      if (prev && prev.status === rec.status) continue;
      if (rec.status === "tidak_hadir") continue; // Alpa dinotifikasi saat sesi ditutup agar tidak prematur
      await dispatchParentAttendanceNotification({
        actorProfileId,
        actorRole: "guru",
        studentId: rec.studentId,
        attendanceStatus: rec.status,
        subjectName: detail.subjectName,
        date: detail.date,
        notes: rec.notes.trim(),
        sessionId: detail.id,
        triggerSource: "manual_guru",
      });
    }
  } catch {
    // Jangan gagalkan penyimpanan presensi jika notifikasi orang tua bermasalah
  }

  return detail;
}

export async function finishGuruSession(
  teacherId: string,
  sessionId: string,
): Promise<SessionDto> {
  const raw = await fetchRawOwnedSession(teacherId, sessionId);

  if (raw.status === "selesai") {
    return getGuruSessionDetail(teacherId, sessionId);
  }

  if (raw.status !== "berlangsung") {
    throw badRequest(
      "Hanya sesi yang sedang berlangsung yang dapat diakhiri.",
    );
  }

  const supabase = getSupabaseAdmin();
  const { error: updErr } = await supabase
    .from("attendance_sessions")
    .update({
      status: "selesai",
      finished_at: new Date().toISOString(),
    })
    .eq("id", sessionId)
    .eq("teacher_id", teacherId);

  if (updErr) throw updErr;

  const detail = await getGuruSessionDetail(teacherId, sessionId);

  // Saat sesi ditutup, kirim notifikasi orang tua (khususnya bagi siswa Alpa / yang belum ternotifikasi)
  try {
    const { data: teacherRow } = await supabase
      .from("teachers")
      .select("profile_id")
      .eq("id", teacherId)
      .maybeSingle();
    const actorProfileId = (teacherRow?.profile_id as string) || teacherId;

    for (const st of detail.students) {
      await dispatchParentAttendanceNotification({
        actorProfileId,
        actorRole: "guru",
        studentId: st.studentId,
        attendanceStatus: st.status,
        subjectName: detail.subjectName,
        date: detail.date,
        timeLabel: st.checkInTime || detail.endTime,
        notes: st.notes,
        sessionId: detail.id,
        triggerSource: "sesi_selesai",
      });
    }
  } catch {
    // Jangan gagalkan penutupan sesi bila notifikasi orang tua gagal
  }

  return detail;
}
