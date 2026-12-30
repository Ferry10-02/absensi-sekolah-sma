import { env } from "../config/env.js";
import { getSupabaseAdmin } from "../config/supabase.js";
import { invalidateAuthCacheByProfileId } from "../middleware/auth.js";
import type { AttendanceStatus } from "../types/api.js";
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
} from "../utils/app-error.js";
import {
  addLocalDays,
  formatTimeHHMM,
  formatTimestampToHHMM,
  getIndonesianDayName,
  getLocalIsoDate,
} from "../utils/date.js";
import { calculateHaversineMeters } from "../utils/geo.js";
import { buildPaginationMeta } from "../utils/response.js";
import {
  detectFaceEmbeddingModel,
  l2NormalizeEmbedding,
  notifyMlEnrollmentLog,
  verifyFaceEmbeddingWithMl,
} from "../ml/face-matcher.js";
import { dispatchParentAttendanceNotification } from "./parent-notification.service.js";
import { getSchoolSettings } from "./settings.service.js";

function asSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

const MONTH_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return yearMonth;
  return `${MONTH_SHORT_ID[m - 1]} ${y}`;
}

export async function getSiswaProfile(studentId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("students")
    .select(
      "id, nis, nisn, gender, parent_name, parent_phone, mobile_account_status, face_enrollment_status, class_id, profiles!inner(id, email, full_name, phone, address, avatar_url), classes!inner(id, name, grade, major, room, academic_year)",
    )
    .eq("id", studentId)
    .maybeSingle();

  if (error) throw error;
  if (!data) throw notFound("Profil siswa tidak ditemukan.");

  const prof = asSingle(
    data.profiles as {
      id: string;
      email: string;
      full_name: string;
      phone: string;
      address: string;
      avatar_url?: string;
    }[],
  );
  const cls = asSingle(
    data.classes as {
      id: string;
      name: string;
      grade: string;
      major: string;
      room: string;
      academic_year?: string;
    }[],
  );

  return {
    id: data.id as string,
    profileId: prof?.id ?? "",
    name: prof?.full_name ?? "-",
    email: prof?.email ?? "-",
    phone: prof?.phone ?? "",
    address: prof?.address ?? "",
    avatarUrl: prof?.avatar_url ?? "",
    nis: data.nis as string,
    nisn: data.nisn as string,
    gender: data.gender as "L" | "P",
    classId: data.class_id as string,
    className: cls?.name ?? "-",
    grade: cls?.grade ?? "X",
    major: cls?.major ?? "",
    room: cls?.room ?? "",
    academicYear: cls?.academic_year ?? "2026/2027",
    parentName: (data.parent_name as string) ?? "",
    parentPhone: (data.parent_phone as string) ?? "",
    mobileAccountStatus: data.mobile_account_status as string,
    faceEnrollmentStatus: data.face_enrollment_status as string,
  };
}

export async function updateSiswaProfile(
  profileId: string,
  studentId: string,
  payload: {
    phone?: string;
    address?: string;
    parentName?: string;
    parentPhone?: string;
    avatarUrl?: string;
  },
) {
  const supabase = getSupabaseAdmin();

  const profilePatch: Record<string, unknown> = {};
  if (payload.phone !== undefined) profilePatch.phone = payload.phone;
  if (payload.address !== undefined) profilePatch.address = payload.address;
  if (payload.avatarUrl !== undefined) profilePatch.avatar_url = payload.avatarUrl;

  if (Object.keys(profilePatch).length > 0) {
    const { error: profErr } = await supabase
      .from("profiles")
      .update(profilePatch)
      .eq("id", profileId);
    if (profErr) throw profErr;
  }

  const studentPatch: Record<string, unknown> = {};
  if (payload.parentName !== undefined) {
    studentPatch.parent_name = payload.parentName;
  }
  if (payload.parentPhone !== undefined) {
    studentPatch.parent_phone = payload.parentPhone;
  }

  if (Object.keys(studentPatch).length > 0) {
    const { error: stErr } = await supabase
      .from("students")
      .update(studentPatch)
      .eq("id", studentId)
      .eq("profile_id", profileId);
    if (stErr) throw stErr;
  }

  invalidateAuthCacheByProfileId(profileId);
  invalidateSiswaDashboardCache(studentId);
  invalidateFaceEnrollmentCache(studentId);
  return getSiswaProfile(studentId);
}

export async function getSiswaActiveSessions(
  studentId: string,
  studentClassId: string,
) {
  const supabase = getSupabaseAdmin();
  const todayIso = getLocalIsoDate();

  const { data: sessions, error } = await supabase
    .from("attendance_sessions")
    .select(
      "id, session_date, start_time, end_time, room, duration_minutes, radius_meters, school_lat, school_lng, status, started_at, classes!inner(name), subjects!inner(code, name), teachers!inner(profiles!inner(full_name))",
    )
    .eq("class_id", studentClassId)
    .eq("session_date", todayIso)
    .eq("status", "berlangsung")
    .order("start_time");

  if (error) throw error;

  const sessionIds = (sessions ?? []).map((s) => s.id as string);
  const recordBySession = new Map<
    string,
    { status: string; check_in_at: string | null; gps_distance_meters: number | null }
  >();
  if (sessionIds.length > 0) {
    const { data: recs } = await supabase
      .from("attendance_records")
      .select("session_id, status, check_in_at, gps_distance_meters")
      .eq("student_id", studentId)
      .in("session_id", sessionIds);

    for (const r of recs ?? []) {
      recordBySession.set(r.session_id as string, {
        status: r.status as string,
        check_in_at: (r.check_in_at as string | null) ?? null,
        gps_distance_meters:
          r.gps_distance_meters !== null && r.gps_distance_meters !== undefined
            ? Number(r.gps_distance_meters)
            : null,
      });
    }
  }

  const schoolCfg = await getSchoolSettings().catch(() => null);
  return (sessions ?? []).map((s) => {
    const cls = asSingle(s.classes as { name: string }[]);
    const subj = asSingle(s.subjects as { code: string; name: string }[]);
    const teacher = asSingle(
      s.teachers as {
        profiles: { full_name: string } | { full_name: string }[];
      }[],
    );
    const tProf = asSingle(teacher?.profiles);
    const myRec = recordBySession.get(s.id as string);
    const alreadyCheckedIn =
      Boolean(myRec?.check_in_at) ||
      myRec?.status === "hadir" ||
      myRec?.status === "terlambat";

    return {
      id: s.id as string,
      className: cls?.name ?? "-",
      date: s.session_date as string,
      startTime: formatTimeHHMM(s.start_time as string),
      endTime: formatTimeHHMM(s.end_time as string),
      room: (s.room as string) ?? "",
      durationMinutes: Number(s.duration_minutes ?? 90),
      radiusMeters: Number(
        s.radius_meters ??
          schoolCfg?.defaultRadiusMeters ??
          env.DEFAULT_ATTENDANCE_RADIUS_METERS,
      ),
      schoolName: schoolCfg?.schoolName ?? "SMAN 1 Bojonegara",
      schoolLatitude: Number(
        s.school_lat ?? schoolCfg?.schoolLat ?? env.SCHOOL_LATITUDE,
      ),
      schoolLongitude: Number(
        s.school_lng ?? schoolCfg?.schoolLng ?? env.SCHOOL_LONGITUDE,
      ),
      subjectCode: subj?.code ?? "-",
      subjectName: subj?.name ?? "-",
      teacherName: tProf?.full_name ?? "-",
      status: s.status as string,
      alreadyCheckedIn,
      myAttendanceStatus: myRec?.status ?? "tidak_hadir",
      checkInAt: myRec?.check_in_at ?? null,
      gpsDistanceMeters: myRec?.gps_distance_meters ?? null,
    };
  });
}

const FACE_CACHE_TTL_MS = 5 * 60_000;
const faceEnrollmentCache = new Map<
  string,
  {
    faceEnrollmentStatus: string | null;
    descriptor: number[] | null;
    studentName?: string;
    className?: string;
    expiresAt: number;
  }
>();

export function invalidateFaceEnrollmentCache(studentId?: string) {
  if (!studentId) {
    faceEnrollmentCache.clear();
    return;
  }
  faceEnrollmentCache.delete(studentId);
}

export async function enrollSiswaFace(
  profileId: string,
  studentId: string,
  payload: {
    descriptor: number[];
    livenessPassed: boolean;
    qualityScore: number;
  },
) {
  const supabase = getSupabaseAdmin();

  const { error: updErr } = await supabase
    .from("students")
    .update({ face_enrollment_status: "terdaftar" })
    .eq("id", studentId)
    .eq("profile_id", profileId);

  if (updErr) throw updErr;

  const modelType = detectFaceEmbeddingModel(payload.descriptor);
  const normalizedDescriptor =
    modelType === "mobilefacenet_tflite_192d"
      ? l2NormalizeEmbedding(payload.descriptor)
      : payload.descriptor;

  const enrolledAt = new Date().toISOString();
  const { error: logErr } = await supabase.from("audit_logs").insert({
    actor_profile_id: profileId,
    actor_role: "siswa",
    action: "SISWA_FACE_ENROLL",
    entity_type: "students",
    entity_id: studentId,
    metadata: {
      descriptor: normalizedDescriptor,
      embeddingDim: normalizedDescriptor.length,
      modelType,
      qualityScore: payload.qualityScore,
      livenessPassed: payload.livenessPassed,
      version: modelType === "mobilefacenet_tflite_192d" ? 2 : 1,
      enrolledAt,
    },
  });

  if (logErr) throw logErr;

  invalidateSiswaDashboardCache(studentId);
  invalidateFaceEnrollmentCache(studentId);

  // Kirim notifikasi live ke Terminal & Grafik Dashboard ML (non-blocking)
  const { data: stInfo } = await supabase
    .from("students")
    .select("profiles(full_name), classes(name)")
    .eq("id", studentId)
    .maybeSingle();
  const stProf = asSingle(
    stInfo?.profiles as { full_name?: string } | { full_name?: string }[] | null,
  );
  const stCls = asSingle(
    stInfo?.classes as { name?: string } | { name?: string }[] | null,
  );
  void notifyMlEnrollmentLog({
    studentName: stProf?.full_name ?? "Siswa SIPSI",
    className: stCls?.name ?? "SMAN 1 Bojonegara",
    embeddingDim: normalizedDescriptor.length,
    qualityScore: payload.qualityScore,
  });

  return {
    enrolled: true,
    faceEnrollmentStatus: "terdaftar" as const,
    modelType,
    embeddingDim: normalizedDescriptor.length,
    enrolledAt,
    qualityScore: payload.qualityScore,
  };
}

export async function submitSiswaCheckIn(
  studentId: string,
  studentClassId: string,
  actorProfileId: string,
  payload: {
    sessionId: string;
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
    faceVerified?: boolean;
    faceConfidence?: number;
    livenessPassed?: boolean;
    faceDescriptor?: number[];
  },
) {
  const supabase = getSupabaseAdmin();

  const [
    { data: session, error: sessErr },
    { data: existingRec },
    schoolCfg,
  ] = await Promise.all([
    supabase
      .from("attendance_sessions")
      .select(
        "id, class_id, session_date, start_time, end_time, radius_meters, school_lat, school_lng, status, started_at, subjects(name)",
      )
      .eq("id", payload.sessionId)
      .maybeSingle(),
    supabase
      .from("attendance_records")
      .select("id, status, check_in_at")
      .eq("session_id", payload.sessionId)
      .eq("student_id", studentId)
      .maybeSingle(),
    getSchoolSettings().catch(() => null),
  ]);

  if (sessErr) throw sessErr;
  if (!session) throw notFound("Sesi absensi tidak ditemukan.");

  if (session.class_id !== studentClassId) {
    throw forbidden("Sesi absensi ini bukan untuk kelas Anda.");
  }

  if (session.status !== "berlangsung") {
    throw badRequest(
      "Sesi absensi belum dimulai atau sudah ditutup oleh guru.",
    );
  }

  if (
    existingRec &&
    (existingRec.check_in_at ||
      existingRec.status === "hadir" ||
      existingRec.status === "terlambat")
  ) {
    throw conflict("Anda sudah tercatat hadir pada sesi absensi ini.");
  }

  // Validasi Wajah Server-Side bila faceDescriptor dikirim dari kamera mobile
  let computedFaceVerified = Boolean(payload.faceVerified);
  let computedFaceConfidence: number | null = payload.faceConfidence ?? null;

  if (payload.faceDescriptor && payload.faceDescriptor.length >= 6) {
    if (!payload.livenessPassed) {
      throw badRequest(
        "Pemeriksaan liveness wajah belum lulus. Silakan tersenyum langsung di depan kamera.",
      );
    }

    let enrolledInfo = faceEnrollmentCache.get(studentId);
    if (!enrolledInfo || enrolledInfo.expiresAt <= Date.now()) {
      const [{ data: studentRow }, { data: enrollLogs }] = await Promise.all([
        supabase
          .from("students")
          .select("face_enrollment_status, profiles(full_name), classes(name)")
          .eq("id", studentId)
          .maybeSingle(),
        supabase
          .from("audit_logs")
          .select("metadata, created_at")
          .eq("entity_id", studentId)
          .eq("action", "SISWA_FACE_ENROLL")
          .order("created_at", { ascending: false })
          .limit(1),
      ]);

      const latestEnroll = (enrollLogs ?? [])[0] as
        | { metadata?: { descriptor?: number[] } }
        | undefined;
      const verifyProf = asSingle(
        studentRow?.profiles as { full_name?: string } | { full_name?: string }[] | null,
      );
      const verifyCls = asSingle(
        studentRow?.classes as { name?: string } | { name?: string }[] | null,
      );

      enrolledInfo = {
        faceEnrollmentStatus: (studentRow?.face_enrollment_status as string | null) ?? null,
        descriptor: Array.isArray(latestEnroll?.metadata?.descriptor)
          ? latestEnroll.metadata.descriptor
          : null,
        studentName: verifyProf?.full_name,
        className: verifyCls?.name,
        expiresAt: Date.now() + FACE_CACHE_TTL_MS,
      };
      if (
        enrolledInfo.faceEnrollmentStatus === "terdaftar" &&
        enrolledInfo.descriptor &&
        enrolledInfo.descriptor.length >= 6
      ) {
        faceEnrollmentCache.set(studentId, enrolledInfo);
      }
    }

    const enrolledDescriptor = enrolledInfo.descriptor;

    if (
      enrolledInfo.faceEnrollmentStatus !== "terdaftar" ||
      !Array.isArray(enrolledDescriptor) ||
      enrolledDescriptor.length < 6
    ) {
      throw badRequest(
        "Wajah Anda belum terdaftar di sistem SIPSI. Lakukan pendaftaran wajah terlebih dahulu.",
      );
    }

    const verifySubj = asSingle(
      session.subjects as { name?: string } | { name?: string }[] | null,
    );

    const mlResult = await verifyFaceEmbeddingWithMl(
      payload.faceDescriptor,
      enrolledDescriptor,
      {
        studentName: enrolledInfo.studentName,
        className: enrolledInfo.className,
        subjectName: verifySubj?.name,
      },
    );

    if (!mlResult.matched) {
      throw badRequest(mlResult.reason, {
        faceSimilarity: mlResult.confidence,
        cosineSimilarity: mlResult.cosineSimilarity,
        euclideanDistance: mlResult.euclideanDistance,
        minSimilarity: mlResult.threshold,
        modelType: mlResult.modelType,
        dimensionMismatch: mlResult.dimensionMismatch,
      });
    }

    computedFaceVerified = true;
    computedFaceConfidence = mlResult.confidence;
  }

  // Validasi GPS server-side (Haversine) berdasarkan koordinat & radius sesi dari Web Guru / Pengaturan Sekolah
  const targetLat = Number(
    session.school_lat ?? schoolCfg?.schoolLat ?? env.SCHOOL_LATITUDE,
  );
  const targetLng = Number(
    session.school_lng ?? schoolCfg?.schoolLng ?? env.SCHOOL_LONGITUDE,
  );
  const maxRadius = Number(
    session.radius_meters ??
      schoolCfg?.defaultRadiusMeters ??
      env.DEFAULT_ATTENDANCE_RADIUS_METERS,
  );
  const distanceMeters = calculateHaversineMeters(
    payload.latitude,
    payload.longitude,
    targetLat,
    targetLng,
  );

  if (distanceMeters > maxRadius) {
    throw badRequest(
      `Lokasi Anda berada di luar radius sesi yang ditetapkan guru (${Math.round(distanceMeters)} m dari batas ${maxRadius} m).`,
      { distanceMeters, maxRadius },
    );
  }

  // Tentukan status tepat waktu vs terlambat berdasarkan jam server & toleransi di Pengaturan Sekolah
  const now = new Date();
  const [startH, startM] = String(session.start_time).split(":").map(Number);
  const sessionStart = new Date(now);
  sessionStart.setHours(startH || 0, startM || 0, 0, 0);
  const lateTolerance =
    schoolCfg?.lateToleranceMinutes ?? env.LATE_TOLERANCE_MINUTES;
  const lateThresholdMs = sessionStart.getTime() + lateTolerance * 60 * 1000;
  const computedStatus = now.getTime() > lateThresholdMs ? "terlambat" : "hadir";

  const { data: saved, error: saveErr } = await supabase
    .from("attendance_records")
    .upsert(
      {
        session_id: payload.sessionId,
        student_id: studentId,
        status: computedStatus,
        check_in_at: now.toISOString(),
        check_in_lat: payload.latitude,
        check_in_lng: payload.longitude,
        gps_accuracy_meters: payload.accuracyMeters ?? null,
        gps_distance_meters: distanceMeters,
        verification_method: "gps_wajah",
        face_verified: computedFaceVerified,
        face_confidence: computedFaceConfidence,
        notes: computedFaceVerified
          ? computedStatus === "terlambat"
            ? "Presensi mobile GPS + Wajah (terlambat)"
            : "Presensi mobile GPS + Wajah tepat waktu"
          : computedStatus === "terlambat"
            ? "Presensi mobile GPS (terlambat)"
            : "Presensi mobile GPS tepat waktu",
        recorded_by: actorProfileId,
      },
      { onConflict: "session_id,student_id" },
    )
    .select(
      "id, session_id, status, check_in_at, gps_distance_meters, face_verified, face_confidence",
    )
    .single();

  if (saveErr) throw saveErr;

  invalidateSiswaDashboardCache(studentId);
  invalidateFaceEnrollmentCache(studentId);

  // Catat & kirim notifikasi orang tua + WhatsApp di latar belakang (non-blocking)
  // agar respon presensi ke HP siswa langsung instan tanpa menunggu pengiriman WA.
  const subjObj = asSingle(
    (session as { subjects?: { name: string } | { name: string }[] }).subjects,
  );
  void dispatchParentAttendanceNotification({
    actorProfileId,
    actorRole: "siswa",
    studentId,
    attendanceStatus: computedStatus,
    subjectName: subjObj?.name ?? "Presensi Kelas",
    date: (session.session_date as string) || getLocalIsoDate(),
    timeLabel: formatTimestampToHHMM(now.toISOString()) || undefined,
    notes: `Jarak ${Math.round(distanceMeters)} m${computedFaceVerified ? " · Wajah terverifikasi" : ""}`,
    sessionId: payload.sessionId,
    triggerSource: "check_in_mobile",
  }).catch(() => {
    // Jangan ganggu proses check-in siswa apabila pengiriman notifikasi orang tua gagal
  });

  return {
    recordId: saved.id as string,
    sessionId: saved.session_id as string,
    status: saved.status as string,
    checkInAt: saved.check_in_at as string,
    distanceMeters: Number(saved.gps_distance_meters),
    faceVerified: Boolean(saved.face_verified),
    faceConfidence:
      saved.face_confidence !== null && saved.face_confidence !== undefined
        ? Number(saved.face_confidence)
        : null,
  };
}

export async function getSiswaAttendanceHistory(
  studentId: string,
  query: {
    page: number;
    limit: number;
    period?: "all" | "harian" | "mingguan" | "bulanan" | "kustom";
    startDate?: string;
    endDate?: string;
    status?: "ALL" | AttendanceStatus;
  },
) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("attendance_records")
    .select(
      "id, session_id, status, check_in_at, gps_distance_meters, verification_method, notes, created_at, attendance_sessions!inner(session_date, start_time, end_time, subjects!inner(code, name), teachers!inner(profiles!inner(full_name)))",
    )
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(150);

  if (error) throw error;

  const todayIso = getLocalIsoDate();
  let effectiveStart = query.startDate;
  let effectiveEnd = query.endDate;

  if (query.period === "harian") {
    effectiveStart = todayIso;
    effectiveEnd = todayIso;
  } else if (query.period === "mingguan") {
    effectiveStart = addLocalDays(todayIso, -6);
    effectiveEnd = todayIso;
  } else if (query.period === "bulanan") {
    effectiveStart = `${todayIso.slice(0, 7)}-01`;
    effectiveEnd = todayIso;
  }

  const mapped = (data ?? []).map((row) => {
    const sess = asSingle(
      row.attendance_sessions as {
        session_date: string;
        start_time: string;
        end_time: string;
        subjects: { code: string; name: string } | { code: string; name: string }[];
        teachers?:
          | { profiles: { full_name: string } | { full_name: string }[] }
          | { profiles: { full_name: string } | { full_name: string }[] }[];
      }[],
    );
    const subj = asSingle(sess?.subjects);
    const teacher = asSingle(sess?.teachers);
    const tProf = asSingle(teacher?.profiles);

    return {
      id: row.id as string,
      sessionId: row.session_id as string,
      date: sess?.session_date ?? "-",
      startTime: sess ? formatTimeHHMM(sess.start_time) : "-",
      endTime: sess ? formatTimeHHMM(sess.end_time) : "-",
      sessionTime: sess
        ? `${formatTimeHHMM(sess.start_time)} - ${formatTimeHHMM(sess.end_time)}`
        : "-",
      subjectCode: subj?.code ?? "-",
      subjectName: subj?.name ?? "-",
      teacherName: tProf?.full_name ?? "-",
      status: row.status as string,
      checkInAt: (row.check_in_at as string | null) ?? null,
      gpsDistanceMeters:
        row.gps_distance_meters !== null && row.gps_distance_meters !== undefined
          ? Number(row.gps_distance_meters)
          : null,
      verificationMethod: row.verification_method as string,
      notes: (row.notes as string) ?? "",
    };
  });

  const filtered = mapped
    .filter((item) => {
      if (query.status && query.status !== "ALL" && item.status !== query.status) {
        return false;
      }
      if (effectiveStart && item.date !== "-" && item.date < effectiveStart) {
        return false;
      }
      if (effectiveEnd && item.date !== "-" && item.date > effectiveEnd) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.startTime.localeCompare(a.startTime);
    });

  const total = filtered.length;
  const start = (query.page - 1) * query.limit;
  return {
    items: filtered.slice(start, start + query.limit),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getSiswaSchedules(
  studentId: string,
  studentClassId: string,
  dayFilter: string = "ALL",
) {
  const supabase = getSupabaseAdmin();
  const todayIso = getLocalIsoDate();
  const todayDayName = getIndonesianDayName();
  const now = new Date();
  const nowHHMM = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;

  const [schedRes, todaySessRes] = await Promise.all([
    supabase
      .from("schedules")
      .select(
        "id, day_of_week, day_name, start_time, end_time, room, subject_id, class_id, classes!inner(id, name, room), subjects!inner(id, code, name), teachers!inner(id, profiles!inner(full_name))",
      )
      .eq("class_id", studentClassId)
      .eq("is_active", true)
      .order("day_of_week")
      .order("start_time"),
    supabase
      .from("attendance_sessions")
      .select("id, schedule_id, subject_id, start_time, status")
      .eq("class_id", studentClassId)
      .eq("session_date", todayIso),
  ]);

  if (schedRes.error) throw schedRes.error;
  if (todaySessRes.error) throw todaySessRes.error;

  const todaySessions = todaySessRes.data ?? [];
  const todaySessionIds = todaySessions.map((s) => s.id as string);
  const myRecBySession = new Map<string, string>();
  if (todaySessionIds.length > 0) {
    const { data: recs } = await supabase
      .from("attendance_records")
      .select("session_id, status")
      .eq("student_id", studentId)
      .in("session_id", todaySessionIds);

    for (const r of recs ?? []) {
      myRecBySession.set(r.session_id as string, r.status as string);
    }
  }

  let resolvedClassName = "-";
  const allItems = (schedRes.data ?? []).map((row) => {
    const cls = asSingle(row.classes as { id: string; name: string; room: string }[]);
    const subj = asSingle(row.subjects as { id: string; code: string; name: string }[]);
    const teacher = asSingle(
      row.teachers as {
        id: string;
        profiles: { full_name: string } | { full_name: string }[];
      }[],
    );
    const tProf = asSingle(teacher?.profiles);

    if (cls?.name) resolvedClassName = cls.name;

    const startTime = formatTimeHHMM(row.start_time as string);
    const endTime = formatTimeHHMM(row.end_time as string);
    const isToday = (row.day_name as string) === todayDayName;

    const matchedSession = isToday
      ? todaySessions.find(
          (s) =>
            s.schedule_id === row.id ||
            (s.subject_id === row.subject_id &&
              formatTimeHHMM(s.start_time as string) === startTime),
        )
      : undefined;

    let scheduleStatus: "berlangsung" | "selesai" | "akan_datang" | "terjadwal" =
      "terjadwal";
    if (matchedSession) {
      if (matchedSession.status === "berlangsung") {
        scheduleStatus = "berlangsung";
      } else if (matchedSession.status === "selesai") {
        scheduleStatus = "selesai";
      } else {
        scheduleStatus = "akan_datang";
      }
    } else if (isToday) {
      if (nowHHMM >= startTime && nowHHMM <= endTime) {
        scheduleStatus = "berlangsung";
      } else if (nowHHMM > endTime) {
        scheduleStatus = "selesai";
      } else {
        scheduleStatus = "akan_datang";
      }
    }

    return {
      id: row.id as string,
      dayOfWeek: Number(row.day_of_week),
      dayName: row.day_name as string,
      startTime,
      endTime,
      room: (row.room as string) || cls?.room || "-",
      className: cls?.name ?? "-",
      subjectId: row.subject_id as string,
      subjectCode: subj?.code ?? "-",
      subjectName: subj?.name ?? "-",
      teacherName: tProf?.full_name ?? "-",
      isToday,
      status: scheduleStatus,
      activeSessionId:
        matchedSession?.status === "berlangsung"
          ? (matchedSession.id as string)
          : null,
      sessionStatus: (matchedSession?.status as string | undefined) ?? null,
      myAttendanceStatus: matchedSession
        ? (myRecBySession.get(matchedSession.id as string) ?? null)
        : null,
    };
  });

  const todaySchedules = allItems.filter((item) => item.isToday);
  const filteredSchedules =
    dayFilter && dayFilter !== "ALL"
      ? allItems.filter((item) => item.dayName === dayFilter)
      : allItems;

  return {
    todayDayName,
    todayDate: todayIso,
    className: resolvedClassName,
    todaySchedules,
    schedules: filteredSchedules,
  };
}

export async function getSiswaStatistics(studentId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("attendance_records")
    .select("status, attendance_sessions!inner(session_date)")
    .eq("student_id", studentId);

  if (error) throw error;

  let hadir = 0;
  let terlambat = 0;
  let izin = 0;
  let sakit = 0;
  let alpa = 0;

  const monthlyMap = new Map<
    string,
    {
      hadir: number;
      terlambat: number;
      izin: number;
      sakit: number;
      alpa: number;
    }
  >();

  for (const row of data ?? []) {
    const status = row.status as AttendanceStatus;
    const sess = asSingle(
      row.attendance_sessions as { session_date: string }[],
    );
    const monthKey = sess?.session_date ? sess.session_date.slice(0, 7) : null;

    if (status === "hadir") hadir += 1;
    else if (status === "terlambat") terlambat += 1;
    else if (status === "izin") izin += 1;
    else if (status === "sakit") sakit += 1;
    else alpa += 1;

    if (monthKey) {
      const bucket = monthlyMap.get(monthKey) ?? {
        hadir: 0,
        terlambat: 0,
        izin: 0,
        sakit: 0,
        alpa: 0,
      };
      if (status === "hadir") bucket.hadir += 1;
      else if (status === "terlambat") bucket.terlambat += 1;
      else if (status === "izin") bucket.izin += 1;
      else if (status === "sakit") bucket.sakit += 1;
      else bucket.alpa += 1;
      monthlyMap.set(monthKey, bucket);
    }
  }

  const totalRecords = hadir + terlambat + izin + sakit + alpa;
  const attendancePercentage =
    totalRecords > 0
      ? Number((((hadir + terlambat) / totalRecords) * 100).toFixed(1))
      : 0;

  const monthly = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([month, counts]) => {
      const total =
        counts.hadir +
        counts.terlambat +
        counts.izin +
        counts.sakit +
        counts.alpa;
      const pct =
        total > 0
          ? Number((((counts.hadir + counts.terlambat) / total) * 100).toFixed(1))
          : 0;
      return {
        month,
        label: formatMonthLabel(month),
        total,
        ...counts,
        attendancePercentage: pct,
      };
    });

  return {
    totalRecords,
    hadir,
    terlambat,
    izin,
    sakit,
    alpa,
    attendancePercentage,
    monthly,
  };
}

export async function getSiswaNotifications(profileId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("notifications")
    .select(
      "id, title, message, category, link_to, is_read, read_at, created_at",
    )
    .eq("recipient_profile_id", profileId)
    .order("created_at", { ascending: false })
    .limit(40);

  if (error) throw error;

  const items = (data ?? []).map((n) => ({
    id: n.id as string,
    title: n.title as string,
    message: n.message as string,
    category: n.category as "jadwal" | "sesi" | "izin" | "sistem",
    linkTo: (n.link_to as string) ?? "",
    isRead: Boolean(n.is_read),
    readAt: (n.read_at as string | null) ?? null,
    createdAt: n.created_at as string,
  }));

  const unreadCount = items.filter((n) => !n.isRead).length;
  return { items, unreadCount };
}

export async function markSiswaNotificationRead(
  profileId: string,
  notificationId: string,
) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: fetchErr } = await supabase
    .from("notifications")
    .select("id, recipient_profile_id, is_read")
    .eq("id", notificationId)
    .eq("recipient_profile_id", profileId)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) {
    throw notFound("Notifikasi tidak ditemukan.");
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error: updErr } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: nowIso })
    .eq("id", notificationId)
    .eq("recipient_profile_id", profileId)
    .select(
      "id, title, message, category, link_to, is_read, read_at, created_at",
    )
    .single();

  if (updErr) throw updErr;

  invalidateSiswaDashboardCache();
  return {
    id: updated.id as string,
    title: updated.title as string,
    message: updated.message as string,
    category: updated.category as string,
    linkTo: (updated.link_to as string) ?? "",
    isRead: Boolean(updated.is_read),
    readAt: (updated.read_at as string | null) ?? null,
    createdAt: updated.created_at as string,
  };
}

export async function markAllSiswaNotificationsRead(profileId: string) {
  const supabase = getSupabaseAdmin();
  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: nowIso })
    .eq("recipient_profile_id", profileId)
    .eq("is_read", false);

  if (error) throw error;
  invalidateSiswaDashboardCache();
  return { updatedAll: true };
}

const DASHBOARD_CACHE_TTL_MS = 15_000;
const siswaDashboardCache = new Map<
  string,
  { data: Awaited<ReturnType<typeof buildSiswaDashboardUncached>>; expiresAt: number }
>();

export function invalidateSiswaDashboardCache(studentId?: string) {
  if (!studentId) {
    siswaDashboardCache.clear();
    return;
  }
  siswaDashboardCache.delete(studentId);
}

export async function getSiswaDashboard(
  profileId: string,
  studentId: string,
  studentClassId: string,
) {
  const cached = siswaDashboardCache.get(studentId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  const fresh = await buildSiswaDashboardUncached(
    profileId,
    studentId,
    studentClassId,
  );
  siswaDashboardCache.set(studentId, {
    data: fresh,
    expiresAt: Date.now() + DASHBOARD_CACHE_TTL_MS,
  });
  return fresh;
}

async function buildSiswaDashboardUncached(
  profileId: string,
  studentId: string,
  studentClassId: string,
) {
  const [profile, statistics, scheduleBundle, activeSessions, recentHistory, notifBundle] =
    await Promise.all([
      getSiswaProfile(studentId),
      getSiswaStatistics(studentId),
      getSiswaSchedules(studentId, studentClassId, "ALL"),
      getSiswaActiveSessions(studentId, studentClassId),
      getSiswaAttendanceHistory(studentId, {
        page: 1,
        limit: 5,
        period: "all",
        status: "ALL",
      }),
      getSiswaNotifications(profileId),
    ]);

  const todayIso = getLocalIsoDate();
  const todayRecords = recentHistory.items.filter((item) => item.date === todayIso);
  const latestToday = todayRecords[0] ?? null;

  let todayAttendanceStatus: string = "belum_ada_sesi";
  let todayAttendanceLabel = "Belum ada presensi hari ini";

  if (latestToday) {
    todayAttendanceStatus = latestToday.status;
    if (latestToday.status === "hadir") {
      todayAttendanceLabel = `Hadir (${latestToday.subjectName})`;
    } else if (latestToday.status === "terlambat") {
      todayAttendanceLabel = `Terlambat (${latestToday.subjectName})`;
    } else if (latestToday.status === "izin") {
      todayAttendanceLabel = `Izin (${latestToday.subjectName})`;
    } else if (latestToday.status === "sakit") {
      todayAttendanceLabel = `Sakit (${latestToday.subjectName})`;
    } else {
      todayAttendanceLabel = `Belum Presensi (${latestToday.subjectName})`;
    }
  } else if (activeSessions.length > 0) {
    const pendingSession = activeSessions.find((s) => !s.alreadyCheckedIn);
    if (pendingSession) {
      todayAttendanceStatus = "menunggu_presensi";
      todayAttendanceLabel = `Sesi ${pendingSession.subjectName} sedang dibuka`;
    } else {
      todayAttendanceStatus = activeSessions[0].myAttendanceStatus;
      todayAttendanceLabel = `Sudah presensi (${activeSessions[0].subjectName})`;
    }
  }

  return {
    student: {
      id: profile.id,
      profileId: profile.profileId,
      name: profile.name,
      email: profile.email,
      avatarUrl: profile.avatarUrl,
      nis: profile.nis,
      nisn: profile.nisn,
      classId: profile.classId,
      className: profile.className,
      grade: profile.grade,
      major: profile.major,
      room: profile.room,
      academicYear: profile.academicYear,
      faceEnrollmentStatus: profile.faceEnrollmentStatus,
    },
    unreadNotifications: notifBundle.unreadCount,
    todayDate: todayIso,
    todayDayName: scheduleBundle.todayDayName,
    todayStatus: {
      status: todayAttendanceStatus,
      label: todayAttendanceLabel,
      activeSessionsCount: activeSessions.length,
      checkedInTodayCount: todayRecords.filter(
        (r) => r.status === "hadir" || r.status === "terlambat",
      ).length,
      lastCheckInAt: latestToday?.checkInAt ?? null,
    },
    summary: {
      totalRecords: statistics.totalRecords,
      hadir: statistics.hadir,
      terlambat: statistics.terlambat,
      izin: statistics.izin,
      sakit: statistics.sakit,
      alpa: statistics.alpa,
      attendancePercentage: statistics.attendancePercentage,
    },
    todaySchedules: scheduleBundle.todaySchedules,
    activeSessions,
    recentActivities: recentHistory.items,
  };
}
