import { getSupabaseAdmin } from "../config/supabase.js";
import { badRequest, conflict, notFound } from "../utils/app-error.js";
import {
  addLocalDays,
  formatShortDate,
  formatTimeHHMM,
  getLocalIsoDate,
} from "../utils/date.js";
import { buildPaginationMeta } from "../utils/response.js";

function asSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

const DAY_NAME_TO_NUM: Record<string, number> = {
  Senin: 1,
  Selasa: 2,
  Rabu: 3,
  Kamis: 4,
  Jumat: 5,
  Sabtu: 6,
};

/**
 * Memastikan penugasan (teacher_id, class_id, subject_id, academic_year) aktif di tabel
 * `teacher_assignments` agar kelas/mapel/jadwal langsung muncul di Portal Web Guru.
 */
async function ensureTeacherAssignment(params: {
  teacherId: string;
  classId: string;
  subjectId: string;
  academicYear?: string;
}): Promise<string> {
  const supabase = getSupabaseAdmin();
  const year = params.academicYear || "2026/2027";

  const { data: existing, error: findErr } = await supabase
    .from("teacher_assignments")
    .select("id, is_active")
    .eq("teacher_id", params.teacherId)
    .eq("class_id", params.classId)
    .eq("subject_id", params.subjectId)
    .eq("academic_year", year)
    .maybeSingle();

  if (findErr) throw findErr;

  if (existing) {
    if (!existing.is_active) {
      const { error: updErr } = await supabase
        .from("teacher_assignments")
        .update({ is_active: true })
        .eq("id", existing.id);
      if (updErr) throw updErr;
    }
    return existing.id as string;
  }

  const { data: inserted, error: insErr } = await supabase
    .from("teacher_assignments")
    .insert({
      teacher_id: params.teacherId,
      class_id: params.classId,
      subject_id: params.subjectId,
      academic_year: year,
      is_active: true,
    })
    .select("id")
    .single();

  if (insErr) throw insErr;
  return inserted.id as string;
}

const ADMIN_DASHBOARD_CACHE_TTL_MS = 15_000;
const adminDashboardCache = new Map<
  string,
  { data: unknown; expiresAt: number }
>();

export function invalidateAdminDashboardCache(): void {
  adminDashboardCache.clear();
}

export async function getAdminDashboard(params: {
  range: "7d" | "30d" | "custom";
  startDate?: string;
  endDate?: string;
}) {
  const todayIso = getLocalIsoDate();
  const endDate =
    params.range === "custom" && params.endDate ? params.endDate : todayIso;
  const days = params.range === "30d" ? 30 : 7;
  const startDate =
    params.range === "custom" && params.startDate
      ? params.startDate
      : addLocalDays(endDate, -(days - 1));

  const cacheKey = `${params.range}:${startDate}:${endDate}`;
  const cached = adminDashboardCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data as Awaited<ReturnType<typeof buildAdminDashboardUncached>>;
  }

  const result = await buildAdminDashboardUncached(todayIso, startDate, endDate);
  adminDashboardCache.set(cacheKey, {
    data: result,
    expiresAt: Date.now() + ADMIN_DASHBOARD_CACHE_TTL_MS,
  });
  return result;
}

async function buildAdminDashboardUncached(
  todayIso: string,
  startDate: string,
  endDate: string,
) {
  const supabase = getSupabaseAdmin();

  const [
    studentsRes,
    teachersRes,
    classesRes,
    sessionsRes,
    recordsRes,
  ] = await Promise.all([
    supabase
      .from("students")
      .select("id, class_id", { count: "exact" })
      .eq("is_active", true),
    supabase
      .from("teachers")
      .select("id", { count: "exact" })
      .eq("status", "aktif"),
    supabase
      .from("classes")
      .select("id, name, grade")
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("attendance_sessions")
      .select("id, class_id, session_date, status")
      .gte("session_date", startDate)
      .lte("session_date", endDate),
    supabase
      .from("attendance_records")
      .select("session_id, status, attendance_sessions!inner(session_date, class_id, status)")
      .gte("attendance_sessions.session_date", startDate)
      .lte("attendance_sessions.session_date", endDate)
      .neq("attendance_sessions.status", "belum_dimulai"),
  ]);

  if (studentsRes.error) throw studentsRes.error;
  if (teachersRes.error) throw teachersRes.error;
  if (classesRes.error) throw classesRes.error;
  if (sessionsRes.error) throw sessionsRes.error;
  if (recordsRes.error) throw recordsRes.error;

  const totalSiswa = studentsRes.count ?? (studentsRes.data?.length ?? 0);
  const totalGuru = teachersRes.count ?? (teachersRes.data?.length ?? 0);
  const classes = classesRes.data ?? [];
  const sessions = sessionsRes.data ?? [];
  const records = recordsRes.data ?? [];

  const sesiAktifHariIni = sessions.filter(
    (s) => s.session_date === todayIso && s.status === "berlangsung",
  ).length;

  let hadirHariIni = 0;
  let terlambatHariIni = 0;
  let izinSakitHariIni = 0;
  let tidakHadirHariIni = 0;

  const trendByDate = new Map<
    string,
    { hadir: number; terlambat: number; tidakHadir: number; totalTarget: number }
  >();

  const classTodayMap = new Map<
    string,
    { hadir: number; terlambat: number; izinSakit: number; tidakHadir: number }
  >();

  for (const row of records) {
    const sess = asSingle(
      row.attendance_sessions as
        | { session_date: string; class_id: string; status: string }
        | { session_date: string; class_id: string; status: string }[],
    );
    if (!sess) continue;

    const bucket = trendByDate.get(sess.session_date) ?? {
      hadir: 0,
      terlambat: 0,
      tidakHadir: 0,
      totalTarget: 0,
    };
    bucket.totalTarget += 1;
    if (row.status === "hadir") bucket.hadir += 1;
    else if (row.status === "terlambat") bucket.terlambat += 1;
    else bucket.tidakHadir += 1;
    trendByDate.set(sess.session_date, bucket);

    if (sess.session_date === todayIso) {
      if (row.status === "hadir") hadirHariIni += 1;
      else if (row.status === "terlambat") terlambatHariIni += 1;
      else if (row.status === "izin" || row.status === "sakit")
        izinSakitHariIni += 1;
      else tidakHadirHariIni += 1;

      const cBucket = classTodayMap.get(sess.class_id) ?? {
        hadir: 0,
        terlambat: 0,
        izinSakit: 0,
        tidakHadir: 0,
      };
      if (row.status === "hadir") cBucket.hadir += 1;
      else if (row.status === "terlambat") cBucket.terlambat += 1;
      else if (row.status === "izin" || row.status === "sakit")
        cBucket.izinSakit += 1;
      else cBucket.tidakHadir += 1;
      classTodayMap.set(sess.class_id, cBucket);
    }
  }

  const studentCountByClass = new Map<string, number>();
  for (const st of studentsRes.data ?? []) {
    studentCountByClass.set(
      st.class_id as string,
      (studentCountByClass.get(st.class_id as string) ?? 0) + 1,
    );
  }

  const trend = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 62) {
    const t = trendByDate.get(cursor);
    trend.push({
      date: cursor,
      label: formatShortDate(cursor),
      hadir: t?.hadir ?? 0,
      terlambat: t?.terlambat ?? 0,
      tidakHadir: t?.tidakHadir ?? 0,
      totalTarget: t?.totalTarget ?? 0,
    });
    cursor = addLocalDays(cursor, 1);
    guard += 1;
  }

  const byClass = classes.map((cls) => {
    const cId = cls.id as string;
    const stats = classTodayMap.get(cId) ?? {
      hadir: 0,
      terlambat: 0,
      izinSakit: 0,
      tidakHadir: 0,
    };
    const totalClassStudents = studentCountByClass.get(cId) ?? 0;
    const totalRecorded =
      stats.hadir + stats.terlambat + stats.izinSakit + stats.tidakHadir;
    const denominator = totalRecorded > 0 ? totalRecorded : totalClassStudents;
    const attendanceRate =
      denominator > 0
        ? Number((((stats.hadir + stats.terlambat) / denominator) * 100).toFixed(1))
        : 0;

    return {
      id: cId,
      className: cls.name as string,
      grade: cls.grade as "X" | "XI" | "XII",
      hadir: stats.hadir,
      terlambat: stats.terlambat,
      izinSakit: stats.izinSakit,
      tidakHadir: stats.tidakHadir,
      totalSiswa: totalClassStudents,
      attendanceRate,
    };
  });

  return {
    summary: {
      totalSiswa,
      totalGuru,
      totalKelas: classes.length,
      hadirHariIni,
      terlambatHariIni,
      izinSakitHariIni,
      tidakHadirHariIni,
      sesiAktifHariIni,
    },
    trend,
    composition: {
      hadir: hadirHariIni,
      terlambat: terlambatHariIni,
      izinSakit: izinSakitHariIni,
      tidakHadir: tidakHadirHariIni,
    },
    byClass,
    updatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// 1. DATA GURU (TEACHERS)
// ============================================================================
export async function listAdminTeachers(query: {
  page: number;
  limit: number;
  search: string;
  status: "ALL" | "aktif" | "nonaktif";
}) {
  const supabase = getSupabaseAdmin();
  let dbQuery = supabase
    .from("teachers")
    .select(
      "id, profile_id, nip, nuptk, title, department, bio, join_year, status, created_at, profiles!inner(id, email, full_name, phone, address, is_active)",
    )
    .order("created_at", { ascending: false });

  if (query.status !== "ALL") {
    dbQuery = dbQuery.eq("status", query.status);
  }

  const [{ data, error }, { data: rawAssignments }] = await Promise.all([
    dbQuery,
    supabase
      .from("teacher_assignments")
      .select(
        "id, teacher_id, class_id, subject_id, academic_year, classes!inner(id, name), subjects!inner(id, code, name)",
      )
      .eq("is_active", true),
  ]);
  if (error) throw error;

  const assignmentsByTeacher = new Map<
    string,
    {
      assignmentId: string;
      classId: string;
      className: string;
      subjectId: string;
      subjectCode: string;
      subjectName: string;
    }[]
  >();

  for (const row of rawAssignments ?? []) {
    const cls = asSingle(
      row.classes as { id: string; name: string } | { id: string; name: string }[],
    );
    const subj = asSingle(
      row.subjects as
        | { id: string; code: string; name: string }
        | { id: string; code: string; name: string }[],
    );
    const tId = row.teacher_id as string;
    const list = assignmentsByTeacher.get(tId) ?? [];
    list.push({
      assignmentId: row.id as string,
      classId: row.class_id as string,
      className: cls?.name ?? "-",
      subjectId: row.subject_id as string,
      subjectCode: subj?.code ?? "-",
      subjectName: subj?.name ?? "-",
    });
    assignmentsByTeacher.set(tId, list);
  }

  const q = query.search.trim().toLowerCase();
  const mapped = (data ?? [])
    .map((row) => {
      const profile = asSingle(
        row.profiles as
          | {
              id: string;
              email: string;
              full_name: string;
              phone: string;
              address: string;
              is_active: boolean;
            }
          | {
              id: string;
              email: string;
              full_name: string;
              phone: string;
              address: string;
              is_active: boolean;
            }[],
      );
      const tId = row.id as string;
      return {
        id: tId,
        profileId: row.profile_id as string,
        name: profile?.full_name ?? "-",
        email: profile?.email ?? "-",
        phone: profile?.phone ?? "",
        address: profile?.address ?? "",
        nip: row.nip as string,
        nuptk: (row.nuptk as string) ?? "",
        title: row.title as string,
        department: (row.department as string) ?? "",
        bio: (row.bio as string) ?? "",
        joinYear: row.join_year as number,
        status: row.status as "aktif" | "nonaktif",
        isActive: Boolean(profile?.is_active),
        assignments: assignmentsByTeacher.get(tId) ?? [],
        createdAt: row.created_at as string,
      };
    })
    .filter((item) => {
      if (!q) return true;
      return `${item.name} ${item.email} ${item.nip} ${item.department} ${item.title}`
        .toLowerCase()
        .includes(q);
    });

  const total = mapped.length;
  const start = (query.page - 1) * query.limit;
  const items = mapped.slice(start, start + query.limit);

  return {
    items,
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createAdminTeacher(payload: {
  email: string;
  password: string;
  fullName: string;
  nip: string;
  nuptk?: string;
  title?: string;
  department?: string;
  phone?: string;
  address?: string;
  bio?: string;
  joinYear?: number;
  assignClassId?: string | null;
  assignSubjectId?: string | null;
}) {
  const supabase = getSupabaseAdmin();

  const { data: existingNip } = await supabase
    .from("teachers")
    .select("id")
    .eq("nip", payload.nip)
    .maybeSingle();

  if (existingNip) {
    throw conflict(`NIP ${payload.nip} sudah terdaftar pada guru lain.`);
  }

  const { data: createdAuth, error: authErr } =
    await supabase.auth.admin.createUser({
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      email_confirm: true,
      user_metadata: { full_name: payload.fullName },
    });

  if (authErr || !createdAuth?.user) {
    throw conflict(
      authErr?.message ?? "Gagal membuat akun autentikasi guru di Supabase Auth.",
    );
  }

  const userId = createdAuth.user.id;

  try {
    const { error: profileErr } = await supabase.from("profiles").upsert({
      id: userId,
      email: payload.email.trim().toLowerCase(),
      full_name: payload.fullName,
      role: "guru",
      phone: payload.phone ?? "",
      address: payload.address ?? "",
      is_active: true,
    });
    if (profileErr) throw profileErr;

    const { data: teacher, error: teacherErr } = await supabase
      .from("teachers")
      .insert({
        profile_id: userId,
        nip: payload.nip,
        nuptk: payload.nuptk ?? "",
        title: payload.title ?? "Guru Mata Pelajaran",
        department: payload.department ?? "Umum",
        bio: payload.bio ?? "",
        join_year: payload.joinYear ?? new Date().getFullYear(),
        status: "aktif",
      })
      .select("id, profile_id, nip, nuptk, title, department, bio, join_year, status")
      .single();

    if (teacherErr) throw teacherErr;

    if (payload.assignClassId && payload.assignSubjectId) {
      await ensureTeacherAssignment({
        teacherId: teacher.id as string,
        classId: payload.assignClassId,
        subjectId: payload.assignSubjectId,
      });
    }

    return {
      id: teacher.id as string,
      profileId: teacher.profile_id as string,
      name: payload.fullName,
      email: payload.email.trim().toLowerCase(),
      nip: teacher.nip as string,
      nuptk: (teacher.nuptk as string) ?? "",
      title: teacher.title as string,
      department: (teacher.department as string) ?? "",
      status: teacher.status as string,
    };
  } catch (err) {
    await supabase.auth.admin.deleteUser(userId).catch(() => undefined);
    throw err;
  }
}

export async function updateAdminTeacher(
  teacherId: string,
  payload: {
    fullName?: string;
    nip?: string;
    nuptk?: string;
    title?: string;
    department?: string;
    phone?: string;
    address?: string;
    bio?: string;
    status?: "aktif" | "nonaktif";
  },
) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("teachers")
    .select("id, profile_id")
    .eq("id", teacherId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!existing) throw notFound("Data guru tidak ditemukan.");

  const teacherUpdates: Record<string, unknown> = {};
  if (payload.nip !== undefined) teacherUpdates.nip = payload.nip;
  if (payload.nuptk !== undefined) teacherUpdates.nuptk = payload.nuptk;
  if (payload.title !== undefined) teacherUpdates.title = payload.title;
  if (payload.department !== undefined)
    teacherUpdates.department = payload.department;
  if (payload.bio !== undefined) teacherUpdates.bio = payload.bio;
  if (payload.status !== undefined) teacherUpdates.status = payload.status;

  if (Object.keys(teacherUpdates).length > 0) {
    const { error: updTeacherErr } = await supabase
      .from("teachers")
      .update(teacherUpdates)
      .eq("id", teacherId);
    if (updTeacherErr) throw updTeacherErr;
  }

  const profileUpdates: Record<string, unknown> = {};
  if (payload.fullName !== undefined) profileUpdates.full_name = payload.fullName;
  if (payload.phone !== undefined) profileUpdates.phone = payload.phone;
  if (payload.address !== undefined) profileUpdates.address = payload.address;
  if (payload.status !== undefined) {
    profileUpdates.is_active = payload.status === "aktif";
  }

  if (Object.keys(profileUpdates).length > 0) {
    const { error: updProfileErr } = await supabase
      .from("profiles")
      .update(profileUpdates)
      .eq("id", existing.profile_id);
    if (updProfileErr) throw updProfileErr;
  }

  const { data: refreshed, error: refreshErr } = await supabase
    .from("teachers")
    .select(
      "id, profile_id, nip, nuptk, title, department, bio, join_year, status, profiles!inner(email, full_name, phone, address, is_active)",
    )
    .eq("id", teacherId)
    .single();

  if (refreshErr) throw refreshErr;
  const prof = asSingle(
    refreshed.profiles as
      | { email: string; full_name: string; phone: string; address: string; is_active: boolean }
      | { email: string; full_name: string; phone: string; address: string; is_active: boolean }[],
  );

  return {
    id: refreshed.id as string,
    profileId: refreshed.profile_id as string,
    name: prof?.full_name ?? "-",
    email: prof?.email ?? "-",
    phone: prof?.phone ?? "",
    address: prof?.address ?? "",
    nip: refreshed.nip as string,
    nuptk: (refreshed.nuptk as string) ?? "",
    title: refreshed.title as string,
    department: (refreshed.department as string) ?? "",
    bio: (refreshed.bio as string) ?? "",
    status: refreshed.status as string,
  };
}

export async function deleteAdminTeacher(teacherId: string) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("teachers")
    .select("id, profile_id")
    .eq("id", teacherId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!existing) throw notFound("Data guru tidak ditemukan.");

  const { count: sessionCount } = await supabase
    .from("attendance_sessions")
    .select("id", { count: "exact", head: true })
    .eq("teacher_id", teacherId);

  if ((sessionCount ?? 0) > 0) {
    await supabase
      .from("teachers")
      .update({ status: "nonaktif" })
      .eq("id", teacherId);
    await supabase
      .from("profiles")
      .update({ is_active: false })
      .eq("id", existing.profile_id);

    return {
      id: teacherId,
      mode: "deactivated" as const,
      message:
        "Guru memiliki riwayat sesi absensi sehingga akun dinonaktifkan (arsip) untuk menjaga integritas laporan.",
    };
  }

  const { error: delTeacherErr } = await supabase
    .from("teachers")
    .delete()
    .eq("id", teacherId);
  if (delTeacherErr) throw delTeacherErr;

  await supabase.auth.admin
    .deleteUser(existing.profile_id as string)
    .catch(() => undefined);

  return {
    id: teacherId,
    mode: "deleted" as const,
    message: "Data guru berhasil dihapus.",
  };
}

// ============================================================================
// 2. DATA SISWA (STUDENTS)
// ============================================================================
export async function listAdminStudents(query: {
  page: number;
  limit: number;
  search: string;
  classId?: string;
  grade: "ALL" | "X" | "XI" | "XII";
}) {
  const supabase = getSupabaseAdmin();
  let dbQuery = supabase
    .from("students")
    .select(
      "id, profile_id, class_id, nis, nisn, gender, parent_name, parent_phone, mobile_account_status, face_enrollment_status, is_active, profiles!inner(email, full_name, phone, address), classes!inner(id, name, grade)",
    )
    .order("nis");

  if (query.classId && query.classId !== "ALL") {
    dbQuery = dbQuery.eq("class_id", query.classId);
  }

  const { data, error } = await dbQuery;
  if (error) throw error;

  const q = query.search.trim().toLowerCase();
  const mapped = (data ?? [])
    .map((row) => {
      const profile = asSingle(
        row.profiles as
          | { email: string; full_name: string; phone: string; address?: string }
          | { email: string; full_name: string; phone: string; address?: string }[],
      );
      const cls = asSingle(
        row.classes as
          | { id: string; name: string; grade: "X" | "XI" | "XII" }
          | { id: string; name: string; grade: "X" | "XI" | "XII" }[],
      );
      return {
        id: row.id as string,
        profileId: row.profile_id as string,
        nis: row.nis as string,
        nisn: row.nisn as string,
        name: profile?.full_name ?? "-",
        email: profile?.email ?? "-",
        phone: profile?.phone ?? "",
        address: profile?.address ?? "",
        gender: row.gender as "L" | "P",
        classId: row.class_id as string,
        className: cls?.name ?? "-",
        grade: cls?.grade ?? "X",
        parentName: (row.parent_name as string) ?? "",
        parentPhone: (row.parent_phone as string) ?? "",
        mobileAccountStatus: row.mobile_account_status as string,
        faceEnrollmentStatus: row.face_enrollment_status as string,
        isActive: Boolean(row.is_active),
      };
    })
    .filter((item) => {
      if (query.grade !== "ALL" && item.grade !== query.grade) return false;
      if (!q) return true;
      return `${item.name} ${item.nis} ${item.nisn} ${item.className} ${item.email}`
        .toLowerCase()
        .includes(q);
    });

  const total = mapped.length;
  const start = (query.page - 1) * query.limit;
  return {
    items: mapped.slice(start, start + query.limit),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createAdminStudent(payload: {
  email: string;
  password: string;
  fullName: string;
  nis: string;
  nisn: string;
  gender: "L" | "P";
  classId: string;
  phone?: string;
  address?: string;
  parentName?: string;
  parentPhone?: string;
}) {
  const supabase = getSupabaseAdmin();

  const [{ data: dupNis }, { data: dupNisn }, { data: cls }] = await Promise.all([
    supabase.from("students").select("id").eq("nis", payload.nis).maybeSingle(),
    supabase.from("students").select("id").eq("nisn", payload.nisn).maybeSingle(),
    supabase
      .from("classes")
      .select("id, name, grade, academic_year")
      .eq("id", payload.classId)
      .maybeSingle(),
  ]);

  if (dupNis) throw conflict(`NIS ${payload.nis} sudah terdaftar.`);
  if (dupNisn) throw conflict(`NISN ${payload.nisn} sudah terdaftar.`);
  if (!cls) throw badRequest("Kelas yang dipilih tidak ditemukan.");

  const normalizedEmail = payload.email.trim().toLowerCase();
  const { data: createdAuth, error: authErr } =
    await supabase.auth.admin.createUser({
      email: normalizedEmail,
      password: payload.password,
      email_confirm: true,
      user_metadata: { full_name: payload.fullName },
    });

  if (authErr || !createdAuth?.user) {
    throw conflict(
      authErr?.message ?? "Gagal membuat akun login siswa di Supabase Auth.",
    );
  }

  const userId = createdAuth.user.id;
  try {
    const { error: profErr } = await supabase.from("profiles").upsert({
      id: userId,
      email: normalizedEmail,
      full_name: payload.fullName,
      role: "siswa",
      phone: payload.phone ?? "",
      address: payload.address ?? "",
      is_active: true,
    });
    if (profErr) throw profErr;

    const { data: student, error: studErr } = await supabase
      .from("students")
      .insert({
        profile_id: userId,
        class_id: payload.classId,
        nis: payload.nis,
        nisn: payload.nisn,
        gender: payload.gender,
        parent_name: payload.parentName ?? "",
        parent_phone: payload.parentPhone ?? "",
        mobile_account_status: "aktif",
        face_enrollment_status: "belum_daftar",
        is_active: true,
      })
      .select("id")
      .single();

    if (studErr) throw studErr;

    await supabase.from("class_enrollments").upsert(
      {
        student_id: student.id,
        class_id: payload.classId,
        academic_year: (cls.academic_year as string) || "2026/2027",
        is_active: true,
      },
      { onConflict: "student_id,class_id,academic_year" },
    );

    return {
      id: student.id as string,
      profileId: userId,
      nis: payload.nis,
      nisn: payload.nisn,
      name: payload.fullName,
      email: normalizedEmail,
      phone: payload.phone ?? "",
      address: payload.address ?? "",
      gender: payload.gender,
      classId: payload.classId,
      className: cls.name as string,
      grade: cls.grade as "X" | "XI" | "XII",
      parentName: payload.parentName ?? "",
      parentPhone: payload.parentPhone ?? "",
      mobileAccountStatus: "aktif",
      faceEnrollmentStatus: "belum_daftar",
      isActive: true,
    };
  } catch (err) {
    await supabase.auth.admin.deleteUser(userId).catch(() => undefined);
    throw err;
  }
}

export async function updateAdminStudent(
  studentId: string,
  payload: {
    fullName?: string;
    nis?: string;
    nisn?: string;
    gender?: "L" | "P";
    classId?: string;
    phone?: string;
    address?: string;
    parentName?: string;
    parentPhone?: string;
    isActive?: boolean;
  },
) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("students")
    .select("id, profile_id, class_id")
    .eq("id", studentId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!existing) throw notFound("Data siswa tidak ditemukan.");

  const studentUpdates: Record<string, unknown> = {};
  if (payload.nis !== undefined) studentUpdates.nis = payload.nis;
  if (payload.nisn !== undefined) studentUpdates.nisn = payload.nisn;
  if (payload.gender !== undefined) studentUpdates.gender = payload.gender;
  if (payload.classId !== undefined) studentUpdates.class_id = payload.classId;
  if (payload.parentName !== undefined)
    studentUpdates.parent_name = payload.parentName;
  if (payload.parentPhone !== undefined)
    studentUpdates.parent_phone = payload.parentPhone;
  if (payload.isActive !== undefined) studentUpdates.is_active = payload.isActive;

  if (Object.keys(studentUpdates).length > 0) {
    const { error: updErr } = await supabase
      .from("students")
      .update(studentUpdates)
      .eq("id", studentId);
    if (updErr) throw updErr;
  }

  const profileUpdates: Record<string, unknown> = {};
  if (payload.fullName !== undefined) profileUpdates.full_name = payload.fullName;
  if (payload.phone !== undefined) profileUpdates.phone = payload.phone;
  if (payload.address !== undefined) profileUpdates.address = payload.address;
  if (payload.isActive !== undefined) profileUpdates.is_active = payload.isActive;

  if (Object.keys(profileUpdates).length > 0) {
    const { error: profErr } = await supabase
      .from("profiles")
      .update(profileUpdates)
      .eq("id", existing.profile_id);
    if (profErr) throw profErr;
  }

  if (payload.classId && payload.classId !== existing.class_id) {
    const { data: cls } = await supabase
      .from("classes")
      .select("academic_year")
      .eq("id", payload.classId)
      .maybeSingle();
    await supabase.from("class_enrollments").upsert(
      {
        student_id: studentId,
        class_id: payload.classId,
        academic_year: (cls?.academic_year as string) || "2026/2027",
        is_active: true,
      },
      { onConflict: "student_id,class_id,academic_year" },
    );
  }

  const { data: refreshed, error: refErr } = await supabase
    .from("students")
    .select(
      "id, profile_id, class_id, nis, nisn, gender, parent_name, parent_phone, mobile_account_status, face_enrollment_status, is_active, profiles!inner(email, full_name, phone, address), classes!inner(id, name, grade)",
    )
    .eq("id", studentId)
    .single();
  if (refErr) throw refErr;

  const prof = asSingle(
    refreshed.profiles as
      | { email: string; full_name: string; phone: string; address?: string }
      | { email: string; full_name: string; phone: string; address?: string }[],
  );
  const cls = asSingle(
    refreshed.classes as
      | { id: string; name: string; grade: "X" | "XI" | "XII" }
      | { id: string; name: string; grade: "X" | "XI" | "XII" }[],
  );

  return {
    id: refreshed.id as string,
    profileId: refreshed.profile_id as string,
    nis: refreshed.nis as string,
    nisn: refreshed.nisn as string,
    name: prof?.full_name ?? "-",
    email: prof?.email ?? "-",
    phone: prof?.phone ?? "",
    address: prof?.address ?? "",
    gender: refreshed.gender as "L" | "P",
    classId: refreshed.class_id as string,
    className: cls?.name ?? "-",
    grade: cls?.grade ?? "X",
    parentName: (refreshed.parent_name as string) ?? "",
    parentPhone: (refreshed.parent_phone as string) ?? "",
    mobileAccountStatus: refreshed.mobile_account_status as string,
    faceEnrollmentStatus: refreshed.face_enrollment_status as string,
    isActive: Boolean(refreshed.is_active),
  };
}

export async function deleteAdminStudent(studentId: string) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("students")
    .select("id, profile_id")
    .eq("id", studentId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!existing) throw notFound("Data siswa tidak ditemukan.");

  const { count: recordCount } = await supabase
    .from("attendance_records")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId);

  if ((recordCount ?? 0) > 0) {
    await supabase
      .from("students")
      .update({ is_active: false })
      .eq("id", studentId);
    await supabase
      .from("profiles")
      .update({ is_active: false })
      .eq("id", existing.profile_id);
    return {
      id: studentId,
      mode: "deactivated" as const,
      message:
        "Siswa memiliki riwayat presensi sehingga status dinonaktifkan (arsip) untuk menjaga integritas laporan.",
    };
  }

  const { error: delErr } = await supabase
    .from("students")
    .delete()
    .eq("id", studentId);
  if (delErr) throw delErr;

  await supabase.auth.admin
    .deleteUser(existing.profile_id as string)
    .catch(() => undefined);

  return {
    id: studentId,
    mode: "deleted" as const,
    message: "Data siswa berhasil dihapus.",
  };
}

// ============================================================================
// 3. DATA KELAS (CLASSES) + AUTO-SYNC PENUGASAN GURU
// ============================================================================
export async function listAdminClasses(query: {
  page: number;
  limit: number;
  search: string;
  grade: "ALL" | "X" | "XI" | "XII";
  academicYear?: string;
}) {
  const supabase = getSupabaseAdmin();
  let dbQuery = supabase
    .from("classes")
    .select(
      "id, code, name, grade, major, room, academic_year, is_active, homeroom_teacher_id, teachers(id, profiles(full_name))",
    )
    .order("name");

  if (query.grade !== "ALL") {
    dbQuery = dbQuery.eq("grade", query.grade);
  }
  if (query.academicYear) {
    dbQuery = dbQuery.eq("academic_year", query.academicYear);
  }

  const [
    { data: classes, error },
    { data: students },
    { data: rawAssignments },
  ] = await Promise.all([
    dbQuery,
    supabase.from("students").select("class_id").eq("is_active", true),
    supabase
      .from("teacher_assignments")
      .select(
        "id, class_id, teacher_id, subject_id, teachers!inner(id, profiles!inner(full_name)), subjects!inner(id, code, name)",
      )
      .eq("is_active", true),
  ]);
  if (error) throw error;

  const countMap = new Map<string, number>();
  for (const st of students ?? []) {
    countMap.set(
      st.class_id as string,
      (countMap.get(st.class_id as string) ?? 0) + 1,
    );
  }

  const assignmentsByClass = new Map<
    string,
    {
      assignmentId: string;
      teacherId: string;
      teacherName: string;
      subjectId: string;
      subjectCode: string;
      subjectName: string;
    }[]
  >();

  for (const row of rawAssignments ?? []) {
    const teacher = asSingle(
      row.teachers as
        | { id: string; profiles: { full_name: string } | { full_name: string }[] }
        | { id: string; profiles: { full_name: string } | { full_name: string }[] }[],
    );
    const tProf = asSingle(teacher?.profiles);
    const subj = asSingle(
      row.subjects as
        | { id: string; code: string; name: string }
        | { id: string; code: string; name: string }[],
    );
    const cId = row.class_id as string;
    const list = assignmentsByClass.get(cId) ?? [];
    list.push({
      assignmentId: row.id as string,
      teacherId: row.teacher_id as string,
      teacherName: tProf?.full_name ?? "-",
      subjectId: row.subject_id as string,
      subjectCode: subj?.code ?? "-",
      subjectName: subj?.name ?? "-",
    });
    assignmentsByClass.set(cId, list);
  }

  const q = query.search.trim().toLowerCase();
  const mapped = (classes ?? [])
    .map((row) => {
      const teacher = asSingle(
        row.teachers as
          | { id: string; profiles: { full_name: string } | { full_name: string }[] }
          | { id: string; profiles: { full_name: string } | { full_name: string }[] }[],
      );
      const tProfile = asSingle(teacher?.profiles);
      const cId = row.id as string;
      return {
        id: cId,
        code: row.code as string,
        name: row.name as string,
        grade: row.grade as "X" | "XI" | "XII",
        major: row.major as string,
        room: row.room as string,
        academicYear: row.academic_year as string,
        homeroomTeacherId: (row.homeroom_teacher_id as string | null) ?? null,
        homeroomTeacher: tProfile?.full_name ?? "-",
        studentCount: countMap.get(cId) ?? 0,
        assignments: assignmentsByClass.get(cId) ?? [],
        isActive: Boolean(row.is_active),
      };
    })
    .filter((item) => {
      if (!q) return true;
      return `${item.name} ${item.code} ${item.major} ${item.room} ${item.homeroomTeacher}`
        .toLowerCase()
        .includes(q);
    });

  const total = mapped.length;
  const start = (query.page - 1) * query.limit;
  return {
    items: mapped.slice(start, start + query.limit),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createAdminClass(payload: {
  code: string;
  name: string;
  grade: "X" | "XI" | "XII";
  major: string;
  room?: string;
  academicYear: string;
  homeroomTeacherId?: string | null;
  assignTeacherId?: string | null;
  assignSubjectId?: string | null;
}) {
  const supabase = getSupabaseAdmin();
  const normalizedCode = payload.code.trim().toUpperCase();
  const normalizedName = payload.name.trim();

  const [{ data: dupCode }, { data: dupName }] = await Promise.all([
    supabase.from("classes").select("id").eq("code", normalizedCode).maybeSingle(),
    supabase.from("classes").select("id").eq("name", normalizedName).maybeSingle(),
  ]);

  if (dupCode) throw conflict(`Kode kelas ${normalizedCode} sudah digunakan.`);
  if (dupName) throw conflict(`Nama kelas ${normalizedName} sudah terdaftar.`);

  const { data: created, error } = await supabase
    .from("classes")
    .insert({
      code: normalizedCode,
      name: normalizedName,
      grade: payload.grade,
      major: payload.major.trim(),
      room: payload.room?.trim() ?? "",
      academic_year: payload.academicYear.trim(),
      homeroom_teacher_id: payload.homeroomTeacherId ?? null,
      is_active: true,
    })
    .select("id, code, name, grade, major, room, academic_year, homeroom_teacher_id, is_active")
    .single();

  if (error) throw error;

  // Otomatis tugaskan ke guru jika dipilih agar langsung muncul di portal Web Guru
  const teacherForAssign =
    payload.assignTeacherId ?? payload.homeroomTeacherId ?? null;
  if (teacherForAssign && payload.assignSubjectId) {
    await ensureTeacherAssignment({
      teacherId: teacherForAssign,
      classId: created.id as string,
      subjectId: payload.assignSubjectId,
      academicYear: payload.academicYear.trim(),
    });
  }

  return {
    id: created.id as string,
    code: created.code as string,
    name: created.name as string,
    grade: created.grade as "X" | "XI" | "XII",
    major: created.major as string,
    room: created.room as string,
    academicYear: created.academic_year as string,
    homeroomTeacherId: (created.homeroom_teacher_id as string | null) ?? null,
    isActive: Boolean(created.is_active),
  };
}

export async function updateAdminClass(
  classId: string,
  payload: {
    code?: string;
    name?: string;
    grade?: "X" | "XI" | "XII";
    major?: string;
    room?: string;
    academicYear?: string;
    homeroomTeacherId?: string | null;
    isActive?: boolean;
  },
) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("classes")
    .select("id")
    .eq("id", classId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!existing) throw notFound("Data kelas tidak ditemukan.");

  const updates: Record<string, unknown> = {};
  if (payload.code !== undefined) updates.code = payload.code.trim().toUpperCase();
  if (payload.name !== undefined) updates.name = payload.name.trim();
  if (payload.grade !== undefined) updates.grade = payload.grade;
  if (payload.major !== undefined) updates.major = payload.major.trim();
  if (payload.room !== undefined) updates.room = payload.room.trim();
  if (payload.academicYear !== undefined)
    updates.academic_year = payload.academicYear.trim();
  if (payload.homeroomTeacherId !== undefined)
    updates.homeroom_teacher_id = payload.homeroomTeacherId;
  if (payload.isActive !== undefined) updates.is_active = payload.isActive;

  if (Object.keys(updates).length > 0) {
    const { error } = await supabase
      .from("classes")
      .update(updates)
      .eq("id", classId);
    if (error) throw error;
  }

  const { data: refreshed, error: refErr } = await supabase
    .from("classes")
    .select("id, code, name, grade, major, room, academic_year, homeroom_teacher_id, is_active")
    .eq("id", classId)
    .single();
  if (refErr) throw refErr;

  return {
    id: refreshed.id as string,
    code: refreshed.code as string,
    name: refreshed.name as string,
    grade: refreshed.grade as "X" | "XI" | "XII",
    major: refreshed.major as string,
    room: refreshed.room as string,
    academicYear: refreshed.academic_year as string,
    homeroomTeacherId: (refreshed.homeroom_teacher_id as string | null) ?? null,
    isActive: Boolean(refreshed.is_active),
  };
}

export async function deleteAdminClass(classId: string) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("classes")
    .select("id")
    .eq("id", classId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!existing) throw notFound("Data kelas tidak ditemukan.");

  const [{ count: studentCount }, { count: sessionCount }] = await Promise.all([
    supabase
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("class_id", classId),
    supabase
      .from("attendance_sessions")
      .select("id", { count: "exact", head: true })
      .eq("class_id", classId),
  ]);

  if ((studentCount ?? 0) > 0 || (sessionCount ?? 0) > 0) {
    await supabase
      .from("classes")
      .update({ is_active: false })
      .eq("id", classId);
    return {
      id: classId,
      mode: "deactivated" as const,
      message:
        "Kelas masih memiliki siswa atau riwayat sesi absensi sehingga dinonaktifkan (arsip).",
    };
  }

  const { error: delErr } = await supabase
    .from("classes")
    .delete()
    .eq("id", classId);
  if (delErr) throw delErr;

  return {
    id: classId,
    mode: "deleted" as const,
    message: "Data kelas berhasil dihapus.",
  };
}

// ============================================================================
// 4. MATA PELAJARAN (SUBJECTS)
// ============================================================================
export async function listAdminSubjects(query: {
  page: number;
  limit: number;
  search: string;
  category: "ALL" | "Wajib" | "Peminatan" | "Muatan Lokal";
}) {
  const supabase = getSupabaseAdmin();
  let dbQuery = supabase
    .from("subjects")
    .select(
      "id, code, name, category, hours_per_week, kkm, semester, description, is_active",
    )
    .order("name");

  if (query.category !== "ALL") {
    dbQuery = dbQuery.eq("category", query.category);
  }

  const [{ data: subjects, error }, { data: rawAssignments }] = await Promise.all([
    dbQuery,
    supabase
      .from("teacher_assignments")
      .select(
        "id, subject_id, teacher_id, class_id, teachers!inner(id, profiles!inner(full_name)), classes!inner(id, name)",
      )
      .eq("is_active", true),
  ]);
  if (error) throw error;

  const assignBySubject = new Map<
    string,
    {
      assignmentId: string;
      teacherId: string;
      teacherName: string;
      classId: string;
      className: string;
    }[]
  >();

  for (const row of rawAssignments ?? []) {
    const teacher = asSingle(
      row.teachers as
        | { id: string; profiles: { full_name: string } | { full_name: string }[] }
        | { id: string; profiles: { full_name: string } | { full_name: string }[] }[],
    );
    const tProf = asSingle(teacher?.profiles);
    const cls = asSingle(
      row.classes as { id: string; name: string } | { id: string; name: string }[],
    );
    const sId = row.subject_id as string;
    const list = assignBySubject.get(sId) ?? [];
    list.push({
      assignmentId: row.id as string,
      teacherId: row.teacher_id as string,
      teacherName: tProf?.full_name ?? "-",
      classId: row.class_id as string,
      className: cls?.name ?? "-",
    });
    assignBySubject.set(sId, list);
  }

  const q = query.search.trim().toLowerCase();
  const mapped = (subjects ?? [])
    .map((row) => ({
      id: row.id as string,
      code: row.code as string,
      name: row.name as string,
      category: row.category as "Wajib" | "Peminatan" | "Muatan Lokal",
      hoursPerWeek: Number(row.hours_per_week ?? 2),
      kkm: Number(row.kkm ?? 75),
      semester: (row.semester as string) ?? "Ganjil 2026/2027",
      description: (row.description as string) ?? "",
      isActive: Boolean(row.is_active),
      assignments: assignBySubject.get(row.id as string) ?? [],
    }))
    .filter((item) => {
      if (!q) return true;
      return `${item.code} ${item.name} ${item.category} ${item.description}`
        .toLowerCase()
        .includes(q);
    });

  const total = mapped.length;
  const start = (query.page - 1) * query.limit;
  return {
    items: mapped.slice(start, start + query.limit),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createAdminSubject(payload: {
  code: string;
  name: string;
  category: "Wajib" | "Peminatan" | "Muatan Lokal";
  hoursPerWeek: number;
  kkm: number;
  semester?: string;
  description?: string;
  assignTeacherId?: string | null;
  assignClassId?: string | null;
}) {
  const supabase = getSupabaseAdmin();
  const normalizedCode = payload.code.trim().toUpperCase();

  const { data: dup } = await supabase
    .from("subjects")
    .select("id")
    .eq("code", normalizedCode)
    .maybeSingle();
  if (dup) throw conflict(`Kode mata pelajaran ${normalizedCode} sudah terdaftar.`);

  const { data: created, error } = await supabase
    .from("subjects")
    .insert({
      code: normalizedCode,
      name: payload.name.trim(),
      category: payload.category,
      hours_per_week: payload.hoursPerWeek,
      kkm: payload.kkm,
      semester: payload.semester?.trim() || "Ganjil 2026/2027",
      description: payload.description?.trim() ?? "",
      is_active: true,
    })
    .select("id, code, name, category, hours_per_week, kkm, semester, description, is_active")
    .single();

  if (error) throw error;

  if (payload.assignTeacherId && payload.assignClassId) {
    await ensureTeacherAssignment({
      teacherId: payload.assignTeacherId,
      classId: payload.assignClassId,
      subjectId: created.id as string,
    });
  }

  return {
    id: created.id as string,
    code: created.code as string,
    name: created.name as string,
    category: created.category as "Wajib" | "Peminatan" | "Muatan Lokal",
    hoursPerWeek: Number(created.hours_per_week),
    kkm: Number(created.kkm),
    semester: created.semester as string,
    description: (created.description as string) ?? "",
    isActive: Boolean(created.is_active),
  };
}

export async function updateAdminSubject(
  subjectId: string,
  payload: {
    code?: string;
    name?: string;
    category?: "Wajib" | "Peminatan" | "Muatan Lokal";
    hoursPerWeek?: number;
    kkm?: number;
    semester?: string;
    description?: string;
    isActive?: boolean;
  },
) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("subjects")
    .select("id")
    .eq("id", subjectId)
    .maybeSingle();
  if (findErr) throw findErr;
  if (!existing) throw notFound("Mata pelajaran tidak ditemukan.");

  const updates: Record<string, unknown> = {};
  if (payload.code !== undefined) updates.code = payload.code.trim().toUpperCase();
  if (payload.name !== undefined) updates.name = payload.name.trim();
  if (payload.category !== undefined) updates.category = payload.category;
  if (payload.hoursPerWeek !== undefined)
    updates.hours_per_week = payload.hoursPerWeek;
  if (payload.kkm !== undefined) updates.kkm = payload.kkm;
  if (payload.semester !== undefined) updates.semester = payload.semester.trim();
  if (payload.description !== undefined)
    updates.description = payload.description.trim();
  if (payload.isActive !== undefined) updates.is_active = payload.isActive;

  if (Object.keys(updates).length > 0) {
    const { error } = await supabase
      .from("subjects")
      .update(updates)
      .eq("id", subjectId);
    if (error) throw error;
  }

  const { data: refreshed, error: refErr } = await supabase
    .from("subjects")
    .select("id, code, name, category, hours_per_week, kkm, semester, description, is_active")
    .eq("id", subjectId)
    .single();
  if (refErr) throw refErr;

  return {
    id: refreshed.id as string,
    code: refreshed.code as string,
    name: refreshed.name as string,
    category: refreshed.category as "Wajib" | "Peminatan" | "Muatan Lokal",
    hoursPerWeek: Number(refreshed.hours_per_week),
    kkm: Number(refreshed.kkm),
    semester: refreshed.semester as string,
    description: (refreshed.description as string) ?? "",
    isActive: Boolean(refreshed.is_active),
  };
}

export async function deleteAdminSubject(subjectId: string) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("subjects")
    .select("id")
    .eq("id", subjectId)
    .maybeSingle();
  if (findErr) throw findErr;
  if (!existing) throw notFound("Mata pelajaran tidak ditemukan.");

  const { count: sessionCount } = await supabase
    .from("attendance_sessions")
    .select("id", { count: "exact", head: true })
    .eq("subject_id", subjectId);

  if ((sessionCount ?? 0) > 0) {
    await supabase
      .from("subjects")
      .update({ is_active: false })
      .eq("id", subjectId);
    return {
      id: subjectId,
      mode: "deactivated" as const,
      message:
        "Mata pelajaran memiliki riwayat sesi absensi sehingga dinonaktifkan (arsip).",
    };
  }

  const { error: delErr } = await supabase
    .from("subjects")
    .delete()
    .eq("id", subjectId);
  if (delErr) throw delErr;

  return {
    id: subjectId,
    mode: "deleted" as const,
    message: "Mata pelajaran berhasil dihapus.",
  };
}

// ============================================================================
// 5. JADWAL PELAJARAN (SCHEDULES) — OTOMATIS SYNC KE GURU & MOBILE SISWA
// ============================================================================
export async function listAdminSchedules(query: {
  page: number;
  limit: number;
  search: string;
  dayName: "ALL" | "Senin" | "Selasa" | "Rabu" | "Kamis" | "Jumat" | "Sabtu";
  classId?: string;
  teacherId?: string;
}) {
  const supabase = getSupabaseAdmin();
  let dbQuery = supabase
    .from("schedules")
    .select(
      "id, assignment_id, teacher_id, class_id, subject_id, day_of_week, day_name, start_time, end_time, room, is_active, classes!inner(id, name, grade, room), subjects!inner(id, code, name), teachers!inner(id, nip, profiles!inner(full_name))",
    )
    .eq("is_active", true)
    .order("day_of_week")
    .order("start_time");

  if (query.dayName !== "ALL") {
    dbQuery = dbQuery.eq("day_name", query.dayName);
  }
  if (query.classId && query.classId !== "ALL") {
    dbQuery = dbQuery.eq("class_id", query.classId);
  }
  if (query.teacherId && query.teacherId !== "ALL") {
    dbQuery = dbQuery.eq("teacher_id", query.teacherId);
  }

  const { data, error } = await dbQuery;
  if (error) throw error;

  const q = query.search.trim().toLowerCase();
  const mapped = (data ?? [])
    .map((row) => {
      const cls = asSingle(
        row.classes as
          | { id: string; name: string; grade: string; room: string }
          | { id: string; name: string; grade: string; room: string }[],
      );
      const subj = asSingle(
        row.subjects as
          | { id: string; code: string; name: string }
          | { id: string; code: string; name: string }[],
      );
      const teacher = asSingle(
        row.teachers as
          | { id: string; nip: string; profiles: { full_name: string } | { full_name: string }[] }
          | { id: string; nip: string; profiles: { full_name: string } | { full_name: string }[] }[],
      );
      const tProf = asSingle(teacher?.profiles);

      return {
        id: row.id as string,
        assignmentId: (row.assignment_id as string | null) ?? null,
        teacherId: row.teacher_id as string,
        teacherName: tProf?.full_name ?? "-",
        classId: row.class_id as string,
        className: cls?.name ?? "-",
        subjectId: row.subject_id as string,
        subjectCode: subj?.code ?? "-",
        subjectName: subj?.name ?? "-",
        dayOfWeek: Number(row.day_of_week),
        dayName: row.day_name as "Senin" | "Selasa" | "Rabu" | "Kamis" | "Jumat" | "Sabtu",
        startTime: formatTimeHHMM(row.start_time as string),
        endTime: formatTimeHHMM(row.end_time as string),
        room: (row.room as string) || cls?.room || "",
        isActive: Boolean(row.is_active),
      };
    })
    .filter((item) => {
      if (!q) return true;
      return `${item.className} ${item.subjectName} ${item.subjectCode} ${item.teacherName} ${item.dayName} ${item.room}`
        .toLowerCase()
        .includes(q);
    });

  const total = mapped.length;
  const start = (query.page - 1) * query.limit;
  return {
    items: mapped.slice(start, start + query.limit),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createAdminSchedule(payload: {
  teacherId: string;
  classId: string;
  subjectId: string;
  dayName: "Senin" | "Selasa" | "Rabu" | "Kamis" | "Jumat" | "Sabtu";
  startTime: string;
  endTime: string;
  room?: string;
}) {
  const supabase = getSupabaseAdmin();
  const dayOfWeek = DAY_NAME_TO_NUM[payload.dayName];

  const { data: cls } = await supabase
    .from("classes")
    .select("id, room, academic_year")
    .eq("id", payload.classId)
    .maybeSingle();
  if (!cls) throw badRequest("Kelas yang dipilih tidak ditemukan.");

  // Pastikan penugasan guru <-> kelas <-> mapel otomatis terbuat agar langsung muncul di Web Guru
  const assignmentId = await ensureTeacherAssignment({
    teacherId: payload.teacherId,
    classId: payload.classId,
    subjectId: payload.subjectId,
    academicYear: (cls.academic_year as string) || "2026/2027",
  });

  const { data: created, error } = await supabase
    .from("schedules")
    .insert({
      assignment_id: assignmentId,
      teacher_id: payload.teacherId,
      class_id: payload.classId,
      subject_id: payload.subjectId,
      day_of_week: dayOfWeek,
      day_name: payload.dayName,
      start_time: `${payload.startTime}:00`,
      end_time: `${payload.endTime}:00`,
      room: payload.room?.trim() || (cls.room as string) || "",
      is_active: true,
    })
    .select("id")
    .single();

  if (error) throw error;
  return { id: created.id as string, assignmentId };
}

export async function updateAdminSchedule(
  scheduleId: string,
  payload: {
    teacherId?: string;
    classId?: string;
    subjectId?: string;
    dayName?: "Senin" | "Selasa" | "Rabu" | "Kamis" | "Jumat" | "Sabtu";
    startTime?: string;
    endTime?: string;
    room?: string;
    isActive?: boolean;
  },
) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("schedules")
    .select("id, teacher_id, class_id, subject_id")
    .eq("id", scheduleId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!existing) throw notFound("Jadwal pelajaran tidak ditemukan.");

  const nextTeacherId = payload.teacherId ?? (existing.teacher_id as string);
  const nextClassId = payload.classId ?? (existing.class_id as string);
  const nextSubjectId = payload.subjectId ?? (existing.subject_id as string);

  const assignmentId = await ensureTeacherAssignment({
    teacherId: nextTeacherId,
    classId: nextClassId,
    subjectId: nextSubjectId,
  });

  const updates: Record<string, unknown> = {
    assignment_id: assignmentId,
    teacher_id: nextTeacherId,
    class_id: nextClassId,
    subject_id: nextSubjectId,
  };
  if (payload.dayName !== undefined) {
    updates.day_name = payload.dayName;
    updates.day_of_week = DAY_NAME_TO_NUM[payload.dayName];
  }
  if (payload.startTime !== undefined)
    updates.start_time = `${payload.startTime}:00`;
  if (payload.endTime !== undefined) updates.end_time = `${payload.endTime}:00`;
  if (payload.room !== undefined) updates.room = payload.room.trim();
  if (payload.isActive !== undefined) updates.is_active = payload.isActive;

  const { error } = await supabase
    .from("schedules")
    .update(updates)
    .eq("id", scheduleId);
  if (error) throw error;

  return { id: scheduleId, assignmentId };
}

export async function deleteAdminSchedule(scheduleId: string) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("schedules")
    .select("id")
    .eq("id", scheduleId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!existing) throw notFound("Jadwal pelajaran tidak ditemukan.");

  const { error } = await supabase
    .from("schedules")
    .delete()
    .eq("id", scheduleId);
  if (error) throw error;

  return { id: scheduleId, message: "Jadwal pelajaran berhasil dihapus." };
}

// ============================================================================
// 6. PENUGASAN GURU (TEACHER ASSIGNMENTS) — LANGSUNG SINKRON KE WEB GURU
// ============================================================================
export async function createAdminAssignment(payload: {
  teacherId: string;
  classId: string;
  subjectId: string;
  academicYear?: string;
}) {
  const id = await ensureTeacherAssignment(payload);
  return { id, ...payload };
}

export async function deleteAdminAssignment(assignmentId: string) {
  const supabase = getSupabaseAdmin();
  const { data: existing, error: findErr } = await supabase
    .from("teacher_assignments")
    .select("id")
    .eq("id", assignmentId)
    .maybeSingle();
  if (findErr) throw findErr;
  if (!existing) throw notFound("Penugasan guru tidak ditemukan.");

  const { error } = await supabase
    .from("teacher_assignments")
    .update({ is_active: false })
    .eq("id", assignmentId);
  if (error) throw error;

  return { id: assignmentId, message: "Penugasan guru berhasil dilepas." };
}

// ============================================================================
// 7. PROFIL ADMIN & RESET KATA SANDI SISWA / GURU OLEH ADMIN
// ============================================================================
export async function getAdminProfile(profileId: string) {
  const supabase = getSupabaseAdmin();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select(
      "id, email, full_name, role, phone, address, avatar_url, is_active, created_at, updated_at",
    )
    .eq("id", profileId)
    .maybeSingle();

  if (error) throw error;
  if (!profile) throw notFound("Profil administrator tidak ditemukan.");

  const [{ count: totalStudents }, { count: totalTeachers }, { count: totalClasses }] =
    await Promise.all([
      supabase
        .from("students")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
      supabase
        .from("teachers")
        .select("id", { count: "exact", head: true })
        .eq("status", "aktif"),
      supabase
        .from("classes")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
    ]);

  return {
    id: profile.id as string,
    email: profile.email as string,
    name: profile.full_name as string,
    role: profile.role as string,
    title: "Admin Tata Usaha",
    phone: (profile.phone as string) ?? "",
    address: (profile.address as string) ?? "",
    avatarUrl: (profile.avatar_url as string) ?? "",
    isActive: Boolean(profile.is_active),
    createdAt: profile.created_at as string,
    updatedAt: profile.updated_at as string,
    stats: {
      totalStudents: totalStudents ?? 0,
      totalTeachers: totalTeachers ?? 0,
      totalClasses: totalClasses ?? 0,
    },
  };
}

export async function updateAdminProfile(
  profileId: string,
  payload: {
    fullName?: string;
    phone?: string;
    address?: string;
    avatarUrl?: string;
  },
) {
  const supabase = getSupabaseAdmin();
  const patch: Record<string, unknown> = {};
  if (payload.fullName !== undefined) patch.full_name = payload.fullName.trim();
  if (payload.phone !== undefined) patch.phone = payload.phone.trim();
  if (payload.address !== undefined) patch.address = payload.address.trim();
  if (payload.avatarUrl !== undefined) patch.avatar_url = payload.avatarUrl;

  if (Object.keys(patch).length > 0) {
    const { error } = await supabase
      .from("profiles")
      .update(patch)
      .eq("id", profileId);
    if (error) throw error;
  }
  return getAdminProfile(profileId);
}

export async function resetAdminStudentPassword(
  studentId: string,
  newPassword: string,
) {
  const supabase = getSupabaseAdmin();
  const { data: student, error } = await supabase
    .from("students")
    .select("id, profile_id, nis, profiles!inner(full_name, email)")
    .eq("id", studentId)
    .maybeSingle();

  if (error) throw error;
  if (!student) throw notFound("Data siswa tidak ditemukan.");

  const prof = Array.isArray(student.profiles)
    ? student.profiles[0]
    : student.profiles;

  const { error: resetErr } = await supabase.auth.admin.updateUserById(
    student.profile_id as string,
    { password: newPassword },
  );
  if (resetErr) {
    throw new Error(resetErr.message || "Gagal mereset kata sandi siswa.");
  }

  return {
    studentId,
    studentName: (prof?.full_name as string) ?? "Siswa",
    email: (prof?.email as string) ?? "-",
    message: `Kata sandi siswa ${(prof?.full_name as string) ?? ""} berhasil direset.`,
  };
}

export async function resetAdminTeacherPassword(
  teacherId: string,
  newPassword: string,
) {
  const supabase = getSupabaseAdmin();
  const { data: teacher, error } = await supabase
    .from("teachers")
    .select("id, profile_id, nip, profiles!inner(full_name, email)")
    .eq("id", teacherId)
    .maybeSingle();

  if (error) throw error;
  if (!teacher) throw notFound("Data guru tidak ditemukan.");

  const prof = Array.isArray(teacher.profiles)
    ? teacher.profiles[0]
    : teacher.profiles;

  const { error: resetErr } = await supabase.auth.admin.updateUserById(
    teacher.profile_id as string,
    { password: newPassword },
  );
  if (resetErr) {
    throw new Error(resetErr.message || "Gagal mereset kata sandi guru.");
  }

  return {
    teacherId,
    teacherName: (prof?.full_name as string) ?? "Guru",
    email: (prof?.email as string) ?? "-",
    message: `Kata sandi guru ${(prof?.full_name as string) ?? ""} berhasil direset.`,
  };
}
