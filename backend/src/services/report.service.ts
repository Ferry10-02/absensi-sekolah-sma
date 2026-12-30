import { addLocalDays, getLocalIsoDate } from "../utils/date.js";
import { getGuruStudents } from "./guru.service.js";
import { listGuruSessions } from "./session.service.js";

function computePeriodBounds(query: {
  period?: "harian" | "mingguan" | "bulanan" | "semester" | "kustom";
  date?: string;
  month?: string;
  startDate?: string;
  endDate?: string;
}): { startDate: string; endDate: string; periodLabel: string } {
  const todayIso = getLocalIsoDate();

  if (query.date) {
    return {
      startDate: query.date,
      endDate: query.date,
      periodLabel: `Laporan Harian (${query.date})`,
    };
  }

  if (query.month) {
    const [yearStr, monthStr] = query.month.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);
    const lastDay = new Date(year, month, 0).getDate();
    const startDate = `${yearStr}-${monthStr}-01`;
    const endDate = `${yearStr}-${monthStr}-${String(lastDay).padStart(2, "0")}`;
    return {
      startDate,
      endDate,
      periodLabel: `Laporan Bulanan (${query.month})`,
    };
  }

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

export async function buildGuruReport(
  teacherId: string,
  query: {
    period?: "harian" | "mingguan" | "bulanan" | "semester" | "kustom";
    date?: string;
    month?: string;
    startDate?: string;
    endDate?: string;
    classId?: string;
    subjectId?: string;
  },
) {
  const { startDate, endDate, periodLabel } = computePeriodBounds(query);

  const [{ items: sessions }, { items: students }] = await Promise.all([
    listGuruSessions(teacherId, {
      page: 1,
      limit: 100,
      startDate,
      endDate,
      classId: query.classId,
      subjectId: query.subjectId,
      status: "ALL",
      search: "",
    }),
    getGuruStudents(teacherId, {
      page: 1,
      limit: 100,
      search: "",
      classId: query.classId,
    }),
  ]);

  const effectiveSessions = sessions.filter((s) => s.status !== "belum_dimulai");

  const grouped = new Map<
    string,
    {
      classId: string;
      className: string;
      grade: "X" | "XI" | "XII";
      subjects: Set<string>;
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
      totalSessions: 0,
      studentCount: s.stats.totalStudents,
      hadir: 0,
      terlambat: 0,
      izin: 0,
      sakit: 0,
      tidakHadir: 0,
    };
    existing.subjects.add(s.subjectName);
    existing.totalSessions += 1;
    existing.studentCount = Math.max(existing.studentCount, s.stats.totalStudents);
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
      subjectName: Array.from(entry.subjects).join(" & "),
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
      ? Number((((totals.hadir + totals.terlambat) / totalRecords) * 100).toFixed(1))
      : 0;

  const attentionStudents = students
    .filter((st) => st.attendanceRate < 90)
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
