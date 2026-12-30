import { getSupabaseAdmin } from "../config/supabase.js";
import type { AttendanceSessionStatus, AttendanceStatus } from "../types/api.js";
import { addLocalDays, getLocalIsoDate } from "../utils/date.js";
import { buildPaginationMeta } from "../utils/response.js";
import { hydrateSessionRows, type SessionDto } from "./session.service.js";

function asSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export async function listAdminSessions(query: {
  page: number;
  limit: number;
  date?: string;
  startDate?: string;
  endDate?: string;
  classId?: string;
  teacherId?: string;
  subjectId?: string;
  status: "ALL" | AttendanceSessionStatus;
  search: string;
}): Promise<{
  items: SessionDto[];
  meta: ReturnType<typeof buildPaginationMeta>;
}> {
  const supabase = getSupabaseAdmin();
  let req = supabase
    .from("attendance_sessions")
    .select(
      "id, schedule_id, teacher_id, class_id, subject_id, session_date, start_time, end_time, room, duration_minutes, radius_meters, school_lat, school_lng, status, started_at, finished_at, notes, created_at, updated_at, classes!inner(id, name, grade, room), subjects!inner(id, code, name), teachers!inner(id, nip, profiles!inner(full_name))",
    )
    .order("session_date", { ascending: false })
    .order("start_time", { ascending: false });

  if (query.date) req = req.eq("session_date", query.date);
  if (query.startDate) req = req.gte("session_date", query.startDate);
  if (query.endDate) req = req.lte("session_date", query.endDate);
  if (query.classId && query.classId !== "ALL") {
    req = req.eq("class_id", query.classId);
  }
  if (query.teacherId && query.teacherId !== "ALL") {
    req = req.eq("teacher_id", query.teacherId);
  }
  if (query.subjectId && query.subjectId !== "ALL") {
    req = req.eq("subject_id", query.subjectId);
  }
  if (query.status !== "ALL") req = req.eq("status", query.status);

  const { data, error } = await req;
  if (error) throw error;

  let hydrated = await hydrateSessionRows(data ?? []);
  const q = query.search.trim().toLowerCase();
  if (q) {
    hydrated = hydrated.filter((s) =>
      `${s.className} ${s.subjectName} ${s.subjectCode} ${s.teacherName} ${s.room} ${s.notes}`
        .toLowerCase()
        .includes(q),
    );
  }

  const total = hydrated.length;
  const start = (query.page - 1) * query.limit;
  return {
    items: hydrated.slice(start, start + query.limit),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function getAdminAttendanceRecap(query: {
  page: number;
  limit: number;
  startDate?: string;
  endDate?: string;
  classId?: string;
  subjectId?: string;
  status: "ALL" | AttendanceStatus;
  search: string;
}) {
  const { items: sessions } = await listAdminSessions({
    page: 1,
    limit: 200,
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
        teacherName: s.teacherName,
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
      return `${rec.studentName} ${rec.nis} ${rec.className} ${rec.subjectName} ${rec.teacherName} ${rec.notes}`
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

function computeAdminPeriodBounds(query: {
  period?: "harian" | "mingguan" | "bulanan" | "semester" | "kustom";
  startDate?: string;
  endDate?: string;
}): { startDate: string; endDate: string; periodLabel: string } {
  const todayIso = getLocalIsoDate();
  if (query.startDate && query.endDate) {
    return {
      startDate: query.startDate,
      endDate: query.endDate,
      periodLabel: `Laporan Periode (${query.startDate} – ${query.endDate})`,
    };
  }
  const period = query.period ?? "bulanan";
  if (period === "harian") {
    return {
      startDate: todayIso,
      endDate: todayIso,
      periodLabel: `Laporan Harian (${todayIso})`,
    };
  }
  if (period === "mingguan") {
    const start = addLocalDays(todayIso, -6);
    return {
      startDate: start,
      endDate: todayIso,
      periodLabel: `Laporan Mingguan (${start} – ${todayIso})`,
    };
  }
  if (period === "semester") {
    const start = addLocalDays(todayIso, -120);
    return {
      startDate: start,
      endDate: todayIso,
      periodLabel: `Laporan Semester (${start} – ${todayIso})`,
    };
  }
  const start = addLocalDays(todayIso, -29);
  return {
    startDate: start,
    endDate: todayIso,
    periodLabel: `Laporan Bulanan (${start} – ${todayIso})`,
  };
}

export async function buildAdminReport(query: {
  period?: "harian" | "mingguan" | "bulanan" | "semester" | "kustom";
  startDate?: string;
  endDate?: string;
  classId?: string;
  subjectId?: string;
}) {
  const { startDate, endDate, periodLabel } = computeAdminPeriodBounds(query);
  const supabase = getSupabaseAdmin();

  const [{ items: sessions }, { data: rawStudents, error: stErr }] =
    await Promise.all([
      listAdminSessions({
        page: 1,
        limit: 250,
        startDate,
        endDate,
        classId: query.classId,
        subjectId: query.subjectId,
        status: "ALL",
        search: "",
      }),
      (() => {
        let q = supabase
          .from("students")
          .select(
            "id, nis, nisn, gender, class_id, profiles!inner(full_name), classes!inner(id, name, grade)",
          )
          .eq("is_active", true);
        if (query.classId && query.classId !== "ALL") {
          q = q.eq("class_id", query.classId);
        }
        return q;
      })(),
    ]);

  if (stErr) throw stErr;

  const effectiveSessions = sessions.filter((s) => s.status !== "belum_dimulai");

  const grouped = new Map<
    string,
    {
      classId: string;
      className: string;
      grade: "X" | "XI" | "XII";
      subjects: Set<string>;
      teachers: Set<string>;
      totalSessions: number;
      studentCount: number;
      hadir: number;
      terlambat: number;
      izin: number;
      sakit: number;
      tidakHadir: number;
    }
  >();

  for (const s of effectiveSessions) {
    const existing = grouped.get(s.classId) ?? {
      classId: s.classId,
      className: s.className,
      grade: s.grade,
      subjects: new Set<string>(),
      teachers: new Set<string>(),
      totalSessions: 0,
      studentCount: s.stats.totalStudents,
      hadir: 0,
      terlambat: 0,
      izin: 0,
      sakit: 0,
      tidakHadir: 0,
    };
    existing.subjects.add(s.subjectName);
    existing.teachers.add(s.teacherName);
    existing.totalSessions += 1;
    existing.studentCount = Math.max(
      existing.studentCount,
      s.stats.totalStudents,
    );
    existing.hadir += s.stats.hadir;
    existing.terlambat += s.stats.terlambat;
    existing.izin += s.stats.izin;
    existing.sakit += s.stats.sakit;
    existing.tidakHadir += s.stats.alpa;
    grouped.set(s.classId, existing);
  }

  const byClass = Array.from(grouped.values()).map((entry) => {
    const total =
      entry.hadir +
      entry.terlambat +
      entry.izin +
      entry.sakit +
      entry.tidakHadir;
    const attendanceRate =
      total > 0
        ? Number((((entry.hadir + entry.terlambat) / total) * 100).toFixed(1))
        : 0;
    return {
      classId: entry.classId,
      className: entry.className,
      grade: entry.grade,
      subjectName: Array.from(entry.subjects).join(", "),
      teacherNames: Array.from(entry.teachers).join(", "),
      totalSessions: entry.totalSessions,
      studentCount: entry.studentCount,
      hadir: entry.hadir,
      terlambat: entry.terlambat,
      izin: entry.izin,
      sakit: entry.sakit,
      tidakHadir: entry.tidakHadir,
      attendanceRate,
    };
  });

  const totals = byClass.reduce(
    (acc, row) => ({
      hadir: acc.hadir + row.hadir,
      terlambat: acc.terlambat + row.terlambat,
      izin: acc.izin + row.izin,
      sakit: acc.sakit + row.sakit,
      tidakHadir: acc.tidakHadir + row.tidakHadir,
    }),
    { hadir: 0, terlambat: 0, izin: 0, sakit: 0, tidakHadir: 0 },
  );

  const totalRecords =
    totals.hadir +
    totals.terlambat +
    totals.izin +
    totals.sakit +
    totals.tidakHadir;

  const averageAttendanceRate =
    totalRecords > 0
      ? Number(
          (((totals.hadir + totals.terlambat) / totalRecords) * 100).toFixed(1),
        )
      : 0;

  // Hitung siswa perlu perhatian (< 90%) pada periode laporan
  const attentionStudents = (rawStudents ?? [])
    .map((st) => {
      const prof = asSingle(
        st.profiles as { full_name: string } | { full_name: string }[],
      );
      const cls = asSingle(
        st.classes as
          | { id: string; name: string; grade: "X" | "XI" | "XII" }
          | { id: string; name: string; grade: "X" | "XI" | "XII" }[],
      );
      let hadirCount = 0;
      let terlambatCount = 0;
      let izinCount = 0;
      let sakitCount = 0;
      let tidakHadirCount = 0;

      for (const sess of effectiveSessions) {
        if (sess.classId !== st.class_id) continue;
        const rec = sess.students.find((r) => r.studentId === st.id);
        if (!rec) continue;
        if (rec.status === "hadir") hadirCount += 1;
        else if (rec.status === "terlambat") terlambatCount += 1;
        else if (rec.status === "izin") izinCount += 1;
        else if (rec.status === "sakit") sakitCount += 1;
        else tidakHadirCount += 1;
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
        name: prof?.full_name ?? "-",
        classId: st.class_id as string,
        className: cls?.name ?? "-",
        grade: cls?.grade ?? "X",
        hadirCount,
        terlambatCount,
        izinCount,
        sakitCount,
        tidakHadirCount,
        attendanceRate,
        totalSessions: total,
      };
    })
    .filter((s) => s.totalSessions > 0 && s.attendanceRate < 90)
    .sort((a, b) => a.attendanceRate - b.attendanceRate);

  return {
    periodLabel,
    startDate,
    endDate,
    totalSessions: effectiveSessions.length,
    totalRecords,
    averageAttendanceRate,
    totals,
    byClass,
    attentionStudents,
  };
}
