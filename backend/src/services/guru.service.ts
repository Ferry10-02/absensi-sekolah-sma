import { getSupabaseAdmin } from "../config/supabase.js";
import type { AttendanceStatus } from "../types/api.js";
import { notFound } from "../utils/app-error.js";
import {
  addLocalDays,
  formatShortDate,
  formatTimeHHMM,
  formatTimestampToHHMM,
  getIndonesianDayName,
  getLocalIsoDate,
} from "../utils/date.js";
import { buildPaginationMeta } from "../utils/response.js";
import { listGuruSessions } from "./session.service.js";

function asSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

const TEACHER_SCOPE_CACHE_TTL_MS = 30_000;
const teacherScopeCache = new Map<
  string,
  { data: Awaited<ReturnType<typeof fetchTeacherAssignmentScope>>; expiresAt: number }
>();

const GURU_DASHBOARD_CACHE_TTL_MS = 15_000;
const guruDashboardCache = new Map<
  string,
  { data: unknown; expiresAt: number }
>();

async function fetchTeacherAssignmentScope(teacherId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("teacher_assignments")
    .select(
      "id, class_id, subject_id, academic_year, classes!inner(id, code, name, grade, major, room, academic_year, homeroom_teacher_id, teachers(profiles(full_name))), subjects!inner(id, code, name, category, hours_per_week, kkm, semester, description, is_active)",
    )
    .eq("teacher_id", teacherId)
    .eq("is_active", true);

  if (error) throw error;
  return data ?? [];
}

async function getTeacherAssignmentScope(teacherId: string) {
  const cached = teacherScopeCache.get(teacherId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }
  const data = await fetchTeacherAssignmentScope(teacherId);
  teacherScopeCache.set(teacherId, {
    data,
    expiresAt: Date.now() + TEACHER_SCOPE_CACHE_TTL_MS,
  });
  return data;
}

export async function getGuruProfile(profileId: string, teacherId: string) {
  const supabase = getSupabaseAdmin();
  const [{ data: teacher, error }, assignments] = await Promise.all([
    supabase
      .from("teachers")
      .select(
        "id, profile_id, nip, nuptk, title, department, bio, join_year, status, session_reminder_enabled, email_digest_enabled, profiles!inner(id, email, full_name, phone, address, avatar_url)",
      )
      .eq("id", teacherId)
      .maybeSingle(),
    getTeacherAssignmentScope(teacherId),
  ]);

  if (error) throw error;
  if (!teacher) throw notFound("Profil guru tidak ditemukan.");

  const prof = asSingle(
    teacher.profiles as
      | {
          id: string;
          email: string;
          full_name: string;
          phone: string;
          address: string;
          avatar_url?: string;
        }
      | {
          id: string;
          email: string;
          full_name: string;
          phone: string;
          address: string;
          avatar_url?: string;
        }[],
  );

  const classMap = new Map<string, { id: string; name: string; grade: "X" | "XI" | "XII" }>();
  const subjectMap = new Map<string, { id: string; code: string; name: string; hours: number }>();

  for (const row of assignments) {
    const cls = asSingle(row.classes as { id: string; name: string; grade: "X" | "XI" | "XII" }[]);
    const subj = asSingle(row.subjects as { id: string; code: string; name: string; hours_per_week: number }[]);
    if (cls) classMap.set(cls.id, { id: cls.id, name: cls.name, grade: cls.grade });
    if (subj) {
      subjectMap.set(subj.id, {
        id: subj.id,
        code: subj.code,
        name: subj.name,
        hours: subj.hours_per_week,
      });
    }
  }

  const classIds = Array.from(classMap.keys());
  let studentsCount = 0;
  if (classIds.length > 0) {
    const { count } = await supabase
      .from("students")
      .select("id", { count: "exact", head: true })
      .in("class_id", classIds)
      .eq("is_active", true);
    studentsCount = count ?? 0;
  }

  const { data: homeroom } = await supabase
    .from("classes")
    .select("name")
    .eq("homeroom_teacher_id", teacherId)
    .maybeSingle();

  const totalWeeklyHours = Array.from(subjectMap.values()).reduce(
    (sum, s) => sum + s.hours,
    0,
  );

  return {
    id: profileId,
    name: prof?.full_name ?? "-",
    email: prof?.email ?? "-",
    nip: teacher.nip as string,
    nuptk: (teacher.nuptk as string) ?? "",
    title: teacher.title as string,
    department: (teacher.department as string) ?? "",
    phone: prof?.phone ?? "",
    address: prof?.address ?? "",
    avatarUrl: prof?.avatar_url ?? "",
    bio: (teacher.bio as string) ?? "",
    joinYear: teacher.join_year as number,
    status: teacher.status as "aktif" | "nonaktif",
    totalWeeklyHours,
    classesCount: classMap.size,
    subjectsCount: subjectMap.size,
    studentsCount,
    homeroomClass: (homeroom?.name as string | undefined) ?? undefined,
    assignedSubjects: Array.from(subjectMap.values()).map(({ id, code, name }) => ({
      id,
      code,
      name,
    })),
    assignedClasses: Array.from(classMap.values()),
    sessionReminderEnabled: Boolean(teacher.session_reminder_enabled),
    emailDigestEnabled: Boolean(teacher.email_digest_enabled),
  };
}

export async function updateGuruProfile(
  profileId: string,
  teacherId: string,
  payload: {
    name?: string;
    title?: string;
    phone?: string;
    address?: string;
    bio?: string;
    sessionReminderEnabled?: boolean;
    emailDigestEnabled?: boolean;
    avatarUrl?: string;
  },
) {
  const supabase = getSupabaseAdmin();

  const profileUpdates: Record<string, unknown> = {};
  if (payload.name !== undefined) profileUpdates.full_name = payload.name;
  if (payload.phone !== undefined) profileUpdates.phone = payload.phone;
  if (payload.address !== undefined) profileUpdates.address = payload.address;
  if (payload.avatarUrl !== undefined) {
    profileUpdates.avatar_url = payload.avatarUrl;
  }

  if (Object.keys(profileUpdates).length > 0) {
    const { error } = await supabase
      .from("profiles")
      .update(profileUpdates)
      .eq("id", profileId);
    if (error) throw error;
  }

  const teacherUpdates: Record<string, unknown> = {};
  if (payload.title !== undefined) teacherUpdates.title = payload.title;
  if (payload.bio !== undefined) teacherUpdates.bio = payload.bio;
  if (payload.sessionReminderEnabled !== undefined) {
    teacherUpdates.session_reminder_enabled = payload.sessionReminderEnabled;
  }
  if (payload.emailDigestEnabled !== undefined) {
    teacherUpdates.email_digest_enabled = payload.emailDigestEnabled;
  }

  if (Object.keys(teacherUpdates).length > 0) {
    const { error } = await supabase
      .from("teachers")
      .update(teacherUpdates)
      .eq("id", teacherId);
    if (error) throw error;
  }

  return getGuruProfile(profileId, teacherId);
}

export async function getGuruClasses(teacherId: string) {
  const supabase = getSupabaseAdmin();
  const assignments = await getTeacherAssignmentScope(teacherId);
  const classMap = new Map<
    string,
    {
      id: string;
      name: string;
      grade: "X" | "XI" | "XII";
      major: string;
      homeroomTeacher: string;
      room: string;
      academicYear: string;
      subjectsTaught: { id: string; code: string; name: string }[];
    }
  >();

  for (const row of assignments) {
    type TeacherRel = {
      profiles?: { full_name?: string } | { full_name?: string }[] | null;
    };
    const cls = asSingle(
      row.classes as unknown as {
        id: string;
        name: string;
        grade: "X" | "XI" | "XII";
        major: string;
        room: string;
        academic_year: string;
        teachers?: TeacherRel | TeacherRel[] | null;
      }[],
    );
    const subj = asSingle(
      row.subjects as { id: string; code: string; name: string }[],
    );
    if (!cls) continue;
    const hProf = asSingle(asSingle(cls.teachers)?.profiles);
    const existing = classMap.get(cls.id) ?? {
      id: cls.id,
      name: cls.name,
      grade: cls.grade,
      major: cls.major,
      homeroomTeacher: hProf?.full_name ?? "-",
      room: cls.room,
      academicYear: cls.academic_year,
      subjectsTaught: [],
    };
    if (subj && !existing.subjectsTaught.some((m) => m.id === subj.id)) {
      existing.subjectsTaught.push(subj);
    }
    classMap.set(cls.id, existing);
  }

  const classIds = Array.from(classMap.keys());
  if (classIds.length === 0) return [];

  const todayIso = getLocalIsoDate();
  const monthAgoIso = addLocalDays(todayIso, -29);
  const [{ data: students }, { items: sessions }, { data: schedules }] =
    await Promise.all([
      supabase
        .from("students")
        .select("class_id")
        .in("class_id", classIds)
        .eq("is_active", true),
      listGuruSessions(teacherId, {
        page: 1,
        limit: 100,
        startDate: monthAgoIso,
        endDate: todayIso,
        status: "ALL",
        search: "",
      }),
      supabase
        .from("schedules")
        .select("class_id, day_name, start_time, end_time, room")
        .eq("teacher_id", teacherId)
        .eq("is_active", true)
        .order("day_of_week")
        .order("start_time"),
    ]);

  const studentCounts = new Map<string, number>();
  for (const st of students ?? []) {
    studentCounts.set(
      st.class_id as string,
      (studentCounts.get(st.class_id as string) ?? 0) + 1,
    );
  }

  return Array.from(classMap.values()).map((cls) => {
    const effective = sessions.filter(
      (s) => s.classId === cls.id && s.status !== "belum_dimulai",
    );
    const todayLatest = effective.find((s) => s.date === todayIso) ?? effective[0];
    let monthPresent = 0;
    let monthTotal = 0;
    for (const s of effective) {
      monthPresent += s.stats.hadir + s.stats.terlambat;
      monthTotal += s.stats.totalStudents;
    }

    const firstSchedule = (schedules ?? []).find((sc) => sc.class_id === cls.id);
    const nextScheduleLabel = firstSchedule
      ? `${firstSchedule.day_name}, ${formatTimeHHMM(firstSchedule.start_time as string)} – ${formatTimeHHMM(firstSchedule.end_time as string)} · ${firstSchedule.room || cls.room}`
      : "Belum terjadwal";

    return {
      ...cls,
      studentCount: studentCounts.get(cls.id) ?? 0,
      hadirHariIni: todayLatest?.stats.hadir ?? 0,
      terlambatHariIni: todayLatest?.stats.terlambat ?? 0,
      izinSakitHariIni:
        (todayLatest?.stats.izin ?? 0) + (todayLatest?.stats.sakit ?? 0),
      tidakHadirHariIni: todayLatest?.stats.alpa ?? 0,
      attendanceRateToday: todayLatest?.stats.attendanceRate ?? 0,
      attendanceRateMonth:
        monthTotal > 0
          ? Number(((monthPresent / monthTotal) * 100).toFixed(1))
          : 0,
      nextScheduleLabel,
    };
  });
}

export async function getGuruSubjects(teacherId: string) {
  const supabase = getSupabaseAdmin();
  const assignments = await getTeacherAssignmentScope(teacherId);
  const subjectMap = new Map<
    string,
    {
      id: string;
      code: string;
      name: string;
      category: "Wajib" | "Peminatan" | "Muatan Lokal";
      hoursPerWeek: number;
      kkm: number;
      semester: string;
      description: string;
      classes: { id: string; name: string; grade: "X" | "XI" | "XII" }[];
      status: "aktif" | "arsip";
    }
  >();

  for (const row of assignments) {
    const subj = asSingle(
      row.subjects as {
        id: string;
        code: string;
        name: string;
        category: "Wajib" | "Peminatan" | "Muatan Lokal";
        hours_per_week: number;
        kkm: number;
        semester: string;
        description: string;
        is_active: boolean;
      }[],
    );
    const cls = asSingle(
      row.classes as { id: string; name: string; grade: "X" | "XI" | "XII" }[],
    );
    if (!subj) continue;
    const existing = subjectMap.get(subj.id) ?? {
      id: subj.id,
      code: subj.code,
      name: subj.name,
      category: subj.category,
      hoursPerWeek: subj.hours_per_week,
      kkm: subj.kkm,
      semester: subj.semester,
      description: subj.description ?? "",
      classes: [],
      status: subj.is_active ? "aktif" : "arsip",
    };
    if (cls && !existing.classes.some((c) => c.id === cls.id)) {
      existing.classes.push(cls);
    }
    subjectMap.set(subj.id, existing);
  }

  const subjects = Array.from(subjectMap.values());
  if (subjects.length === 0) return [];

  const allClassIds = Array.from(
    new Set(subjects.flatMap((s) => s.classes.map((c) => c.id))),
  );
  const [{ data: students }, { items: sessions }] = await Promise.all([
    supabase
      .from("students")
      .select("class_id")
      .in("class_id", allClassIds)
      .eq("is_active", true),
    listGuruSessions(teacherId, {
      page: 1,
      limit: 100,
      status: "ALL",
      search: "",
    }),
  ]);

  return subjects.map((subj) => {
    const cSet = new Set(subj.classes.map((c) => c.id));
    const totalStudents = (students ?? []).filter((st) =>
      cSet.has(st.class_id as string),
    ).length;
    const relatedSessions = sessions.filter(
      (s) => s.subjectId === subj.id && s.status !== "belum_dimulai",
    );
    let present = 0;
    let total = 0;
    for (const s of relatedSessions) {
      present += s.stats.hadir + s.stats.terlambat;
      total += s.stats.totalStudents;
    }

    return {
      ...subj,
      totalStudents,
      averageAttendanceRate:
        total > 0 ? Number(((present / total) * 100).toFixed(1)) : 0,
    };
  });
}

export async function getGuruSchedules(teacherId: string) {
  const supabase = getSupabaseAdmin();
  const todayIso = getLocalIsoDate();
  const todayDayName = getIndonesianDayName();

  const [{ data: schedules, error }, { items: todaySessions }] =
    await Promise.all([
      supabase
        .from("schedules")
        .select(
          "id, day_of_week, day_name, start_time, end_time, room, class_id, subject_id, classes!inner(id, name, grade), subjects!inner(id, code, name)",
        )
        .eq("teacher_id", teacherId)
        .eq("is_active", true)
        .order("day_of_week")
        .order("start_time"),
      listGuruSessions(teacherId, {
        page: 1,
        limit: 50,
        startDate: todayIso,
        endDate: todayIso,
        status: "ALL",
        search: "",
      }),
    ]);

  if (error) throw error;
  const rows = schedules ?? [];
  const classIds = Array.from(new Set(rows.map((r) => r.class_id as string)));

  const studentCounts = new Map<string, number>();
  if (classIds.length > 0) {
    const { data: sts } = await supabase
      .from("students")
      .select("class_id")
      .in("class_id", classIds)
      .eq("is_active", true);
    for (const st of sts ?? []) {
      studentCounts.set(
        st.class_id as string,
        (studentCounts.get(st.class_id as string) ?? 0) + 1,
      );
    }
  }

  return rows.map((row) => {
    const cls = asSingle(
      row.classes as { id: string; name: string; grade: "X" | "XI" | "XII" }[],
    );
    const subj = asSingle(
      row.subjects as { id: string; code: string; name: string }[],
    );
    const startTime = formatTimeHHMM(row.start_time as string);
    const endTime = formatTimeHHMM(row.end_time as string);
    const matchedSession = todaySessions.find(
      (s) =>
        s.scheduleId === row.id ||
        (s.classId === row.class_id &&
          s.subjectId === row.subject_id &&
          s.startTime === startTime),
    );

    const sessionState =
      row.day_name !== todayDayName
        ? "terjadwal"
        : matchedSession
          ? matchedSession.status
          : "akan_datang";

    return {
      id: row.id as string,
      day: row.day_name as string,
      dayOrder: Number(row.day_of_week),
      startTime,
      endTime,
      classId: row.class_id as string,
      className: cls?.name ?? "-",
      grade: cls?.grade ?? "X",
      subjectId: row.subject_id as string,
      subjectCode: subj?.code ?? "-",
      subjectName: subj?.name ?? "-",
      room: (row.room as string) ?? "",
      totalStudents:
        matchedSession?.stats.totalStudents ??
        studentCounts.get(row.class_id as string) ??
        0,
      sessionState,
      activeSessionId: matchedSession?.id,
      hadirCount:
        matchedSession && matchedSession.status !== "belum_dimulai"
          ? matchedSession.stats.hadir
          : undefined,
      terlambatCount:
        matchedSession && matchedSession.status !== "belum_dimulai"
          ? matchedSession.stats.terlambat
          : undefined,
      izinSakitCount:
        matchedSession && matchedSession.status !== "belum_dimulai"
          ? matchedSession.stats.izin + matchedSession.stats.sakit
          : undefined,
      tidakHadirCount:
        matchedSession && matchedSession.status !== "belum_dimulai"
          ? matchedSession.stats.alpa
          : undefined,
    };
  });
}

export async function getGuruStudents(
  teacherId: string,
  query: { page: number; limit: number; search: string; classId?: string },
) {
  const supabase = getSupabaseAdmin();
  const assignments = await getTeacherAssignmentScope(teacherId);
  const assignedClassIds = Array.from(
    new Set(assignments.map((a) => a.class_id as string)),
  );

  if (assignedClassIds.length === 0) {
    return { items: [], meta: buildPaginationMeta(query.page, query.limit, 0) };
  }

  const targetClassIds =
    query.classId && query.classId !== "ALL"
      ? assignedClassIds.filter((id) => id === query.classId)
      : assignedClassIds;

  if (targetClassIds.length === 0) {
    return { items: [], meta: buildPaginationMeta(query.page, query.limit, 0) };
  }

  const [{ data: students, error }, { items: sessions }] = await Promise.all([
    supabase
      .from("students")
      .select(
        "id, class_id, nis, nisn, gender, parent_name, parent_phone, mobile_account_status, face_enrollment_status, profiles!inner(full_name, email, phone), classes!inner(id, name, grade)",
      )
      .in("class_id", targetClassIds)
      .eq("is_active", true)
      .order("nis"),
    listGuruSessions(teacherId, {
      page: 1,
      limit: 100,
      status: "ALL",
      search: "",
    }),
  ]);
  if (error) throw error;

  const effectiveSessions = sessions.filter((s) => s.status !== "belum_dimulai");
  const q = query.search.trim().toLowerCase();

  const mapped = (students ?? [])
    .map((st) => {
      const prof = asSingle(
        st.profiles as { full_name: string; email: string; phone: string }[],
      );
      const cls = asSingle(
        st.classes as { id: string; name: string; grade: "X" | "XI" | "XII" }[],
      );

      let hadirCount = 0;
      let terlambatCount = 0;
      let izinCount = 0;
      let sakitCount = 0;
      let tidakHadirCount = 0;
      let lastCheckInLabel = "Belum ada catatan presensi";

      for (const sess of effectiveSessions) {
        if (sess.classId !== st.class_id) continue;
        const rec = sess.students.find((r) => r.studentId === st.id);
        if (!rec) continue;
        if (rec.status === "hadir") hadirCount += 1;
        else if (rec.status === "terlambat") terlambatCount += 1;
        else if (rec.status === "izin") izinCount += 1;
        else if (rec.status === "sakit") sakitCount += 1;
        else tidakHadirCount += 1;

        if (lastCheckInLabel === "Belum ada catatan presensi") {
          lastCheckInLabel = `${formatShortDate(sess.date)}${rec.checkInTime ? `, ${rec.checkInTime} WIB` : ` · ${rec.status}`}`;
        }
      }

      const total =
        hadirCount + terlambatCount + izinCount + sakitCount + tidakHadirCount;
      const attendanceRate =
        total > 0
          ? Number((((hadirCount + terlambatCount) / total) * 100).toFixed(1))
          : 100;

      return {
        id: st.id as string,
        nis: st.nis as string,
        nisn: st.nisn as string,
        name: prof?.full_name ?? "-",
        gender: st.gender as "L" | "P",
        classId: st.class_id as string,
        className: cls?.name ?? "-",
        grade: cls?.grade ?? "X",
        email: prof?.email ?? "-",
        phone: prof?.phone ?? "",
        parentName: (st.parent_name as string) ?? "",
        parentPhone: (st.parent_phone as string) ?? "",
        mobileAccountStatus: st.mobile_account_status as string,
        faceEnrollmentStatus: st.face_enrollment_status as string,
        hadirCount,
        terlambatCount,
        izinCount,
        sakitCount,
        tidakHadirCount,
        attendanceRate,
        lastCheckInLabel,
      };
    })
    .filter((item) => {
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

export async function getGuruAttendance(
  teacherId: string,
  query: {
    page: number;
    limit: number;
    startDate?: string;
    endDate?: string;
    classId?: string;
    subjectId?: string;
    status: "ALL" | AttendanceStatus;
    search: string;
  },
) {
  const { items: sessions } = await listGuruSessions(teacherId, {
    page: 1,
    limit: 100,
    startDate: query.startDate,
    endDate: query.endDate,
    classId: query.classId,
    subjectId: query.subjectId,
    status: "ALL",
    search: "",
  });

  const q = query.search.trim().toLowerCase();
  const records = sessions
    .filter((s) => s.status !== "belum_dimulai")
    .flatMap((s) =>
      s.students.map((st) => ({
        id: `${s.id}__${st.studentId}`,
        sessionId: s.id,
        date: s.date,
        sessionTime: `${s.startTime} - ${s.endTime}`,
        classId: s.classId,
        className: s.className,
        subjectId: s.subjectId,
        subjectCode: s.subjectCode,
        subjectName: s.subjectName,
        studentId: st.studentId,
        nis: st.nis,
        studentName: st.studentName,
        status: st.status,
        checkInTime: st.checkInTime,
        gpsDistanceMeters: st.gpsDistanceMeters,
        verificationMethod: st.verificationMethod,
        notes: st.notes,
      })),
    )
    .filter((rec) => {
      if (query.status !== "ALL" && rec.status !== query.status) return false;
      if (!q) return true;
      return `${rec.studentName} ${rec.nis} ${rec.className} ${rec.subjectName} ${rec.notes}`
        .toLowerCase()
        .includes(q);
    });

  const total = records.length;
  const start = (query.page - 1) * query.limit;
  return {
    items: records.slice(start, start + query.limit),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getGuruDashboard(
  teacherId: string,
  params: {
    range: "7d" | "30d" | "custom";
    startDate?: string;
    endDate?: string;
  },
) {
  const todayIso = getLocalIsoDate();
  const endDate =
    params.range === "custom" && params.endDate ? params.endDate : todayIso;
  const days = params.range === "30d" ? 30 : 7;
  const startDate =
    params.range === "custom" && params.startDate
      ? params.startDate
      : addLocalDays(endDate, -(days - 1));

  const dashCacheKey = `${teacherId}:${params.range}:${startDate}:${endDate}`;
  const cachedDash = guruDashboardCache.get(dashCacheKey);
  if (cachedDash && cachedDash.expiresAt > Date.now()) {
    return cachedDash.data as Awaited<ReturnType<typeof buildGuruDashboardUncached>>;
  }

  const result = await buildGuruDashboardUncached(
    teacherId,
    todayIso,
    startDate,
    endDate,
  );
  guruDashboardCache.set(dashCacheKey, {
    data: result,
    expiresAt: Date.now() + GURU_DASHBOARD_CACHE_TTL_MS,
  });
  return result;
}

async function buildGuruDashboardUncached(
  teacherId: string,
  todayIso: string,
  startDate: string,
  endDate: string,
) {

  const [assignedClasses, subjects, schedules, { items: rangeSessions }] =
    await Promise.all([
      getGuruClasses(teacherId),
      getGuruSubjects(teacherId),
      getGuruSchedules(teacherId),
      listGuruSessions(teacherId, {
        page: 1,
        limit: 100,
        startDate,
        endDate,
        status: "ALL",
        search: "",
      }),
    ]);

  const todayDayName = getIndonesianDayName();
  const todaySchedules = schedules.filter((s) => s.day === todayDayName);
  const todayEffective = rangeSessions.filter(
    (s) => s.date === todayIso && s.status !== "belum_dimulai",
  );

  const hadirHariIni = todayEffective.reduce((sum, s) => sum + s.stats.hadir, 0);
  const terlambatHariIni = todayEffective.reduce(
    (sum, s) => sum + s.stats.terlambat,
    0,
  );
  const izinSakitHariIni = todayEffective.reduce(
    (sum, s) => sum + s.stats.izin + s.stats.sakit,
    0,
  );
  const tidakHadirHariIni = todayEffective.reduce(
    (sum, s) => sum + s.stats.alpa,
    0,
  );
  const sesiAktifCount = rangeSessions.filter(
    (s) => s.status === "berlangsung",
  ).length;

  const trendByDate = new Map<
    string,
    { hadir: number; terlambat: number; tidakHadir: number; totalTarget: number }
  >();
  for (const s of rangeSessions.filter((x) => x.status !== "belum_dimulai")) {
    const b = trendByDate.get(s.date) ?? {
      hadir: 0,
      terlambat: 0,
      tidakHadir: 0,
      totalTarget: 0,
    };
    b.hadir += s.stats.hadir;
    b.terlambat += s.stats.terlambat;
    b.tidakHadir += s.stats.izin + s.stats.sakit + s.stats.alpa;
    b.totalTarget += s.stats.totalStudents;
    trendByDate.set(s.date, b);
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

  const recentActivities = rangeSessions
    .filter((s) => s.status !== "belum_dimulai")
    .flatMap((s) =>
      s.students.map((st) => ({
        id: `act-${s.id}-${st.studentId}`,
        studentName: st.studentName,
        nis: st.nis,
        className: s.className,
        subjectName: s.subjectName,
        status: st.status,
        timeLabel: st.checkInTime
          ? `${st.checkInTime} WIB`
          : `${formatShortDate(s.date)} · ${s.startTime}`,
        detail: st.notes || formatTimestampToHHMM(st.updatedAt) || "-",
      })),
    )
    .slice(0, 6);

  return {
    summary: {
      totalSiswaDiampu: assignedClasses.reduce(
        (sum, c) => sum + c.studentCount,
        0,
      ),
      totalKelasDiampu: assignedClasses.length,
      totalMapelDiampu: subjects.length,
      jadwalHariIniCount: todaySchedules.length,
      sesiAktifCount,
      hadirHariIni,
      terlambatHariIni,
      izinSakitHariIni,
      tidakHadirHariIni,
    },
    todayDayName,
    todaySchedules,
    assignedClasses,
    recentActivities,
    trend,
    composition: {
      hadir: hadirHariIni,
      terlambat: terlambatHariIni,
      izinSakit: izinSakitHariIni,
      tidakHadir: tidakHadirHariIni,
    },
    byClass: assignedClasses.map((c) => ({
      id: c.id,
      className: c.name,
      grade: c.grade,
      hadir: c.hadirHariIni,
      terlambat: c.terlambatHariIni,
      izinSakit: c.izinSakitHariIni,
      tidakHadir: c.tidakHadirHariIni,
      totalSiswa: c.studentCount,
      attendanceRate: c.attendanceRateToday,
    })),
    updatedAt: new Date().toISOString(),
  };
}
