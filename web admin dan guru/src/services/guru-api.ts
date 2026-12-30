import type { SipsiUser } from "@/contexts";
import type {
  AttendanceTrendPoint,
  ClassAttendanceItem,
  DashboardFilterParams,
} from "@/pages/dashboard/types";
import type {
  GuruActivityItem,
  GuruAttendanceRecord,
  GuruAttendanceSession,
  GuruClassItem,
  GuruDashboardPayload,
  GuruDataEnvelope,
  GuruNotificationItem,
  GuruProfileData,
  GuruProfileUpdatePayload,
  GuruReportClassSummary,
  GuruReportPayload,
  GuruScheduleItem,
  GuruStudentItem,
  GuruSubjectItem,
  ReportPeriodPreset,
  ScheduleSessionState,
} from "@/types/guru";
import {
  addLocalDays,
  formatIndonesianDate,
  formatShortDate,
  getIndonesianDayName,
  getLocalIsoDate,
  parseLocalIsoDate,
} from "@/utils";
import { apiRequest, IS_API_CONFIGURED } from "./api-client";
import {
  DEV_CLASSES_BASE,
  DEV_SCHEDULES_BASE,
  DEV_STUDENTS_BASE,
  DEV_SUBJECTS_BASE,
  loadDevSessions,
  resolveActiveSchoolDay,
} from "./guru-session-store";

const DEV_GURU_PROFILE_STORAGE_KEY = "sipsi_dev_guru_profile_overrides";

function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const apiPath = path.startsWith("/api/") ? path : `/api${path}`;
  return apiRequest<T>(apiPath, init);
}

/* ============================================================================
 * HELPER KOMPUTASI SINGLE SOURCE OF TRUTH DARI DATA SESI (MODE DEV)
 * ============================================================================ */

function getEffectiveSessions(
  sessions: GuruAttendanceSession[],
): GuruAttendanceSession[] {
  // Sesi "belum_dimulai" belum dianggap data presensi berjalan/selesai untuk statistik kehadiran
  return sessions.filter((s) => s.status !== "belum_dimulai");
}

function deriveDevStudentsFromSessions(
  sessions: GuruAttendanceSession[],
): GuruStudentItem[] {
  const effectiveSessions = getEffectiveSessions(sessions).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const todayIso = getLocalIsoDate();
  const yesterdayIso = addLocalDays(todayIso, -1);

  return DEV_STUDENTS_BASE.map((student) => {
    let hadirCount = 0;
    let terlambatCount = 0;
    let izinCount = 0;
    let sakitCount = 0;
    let tidakHadirCount = 0;
    let lastCheckInLabel = "Belum ada catatan presensi";
    let foundLatest = false;

    for (const session of effectiveSessions) {
      if (session.classId !== student.classId) continue;
      const rec = session.students.find((s) => s.studentId === student.id);
      if (!rec) continue;

      if (rec.status === "hadir") hadirCount += 1;
      else if (rec.status === "terlambat") terlambatCount += 1;
      else if (rec.status === "izin") izinCount += 1;
      else if (rec.status === "sakit") sakitCount += 1;
      else tidakHadirCount += 1;

      if (!foundLatest) {
        foundLatest = true;
        const dayPrefix =
          session.date === todayIso
            ? "Hari ini"
            : session.date === yesterdayIso
              ? "Kemarin"
              : formatShortDate(session.date);

        if (rec.status === "hadir") {
          lastCheckInLabel = `${dayPrefix}, ${rec.checkInTime ?? session.startTime} WIB`;
        } else if (rec.status === "terlambat") {
          lastCheckInLabel = `${dayPrefix}, ${rec.checkInTime ?? session.startTime} WIB (Terlambat)`;
        } else if (rec.status === "izin") {
          lastCheckInLabel = `${dayPrefix} · Izin${rec.notes ? ` (${rec.notes})` : ""}`;
        } else if (rec.status === "sakit") {
          lastCheckInLabel = `${dayPrefix} · Sakit${rec.notes ? ` (${rec.notes})` : ""}`;
        } else {
          lastCheckInLabel = `${dayPrefix} · Alpa`;
        }
      }
    }

    const total =
      hadirCount + terlambatCount + izinCount + sakitCount + tidakHadirCount;
    const attendanceRate =
      total > 0
        ? Number((((hadirCount + terlambatCount) / total) * 100).toFixed(1))
        : 100;

    return {
      ...student,
      hadirCount,
      terlambatCount,
      izinCount,
      sakitCount,
      tidakHadirCount,
      attendanceRate,
      lastCheckInLabel,
    };
  });
}

function deriveDevClassesFromSessions(
  sessions: GuruAttendanceSession[],
): GuruClassItem[] {
  const effectiveSessions = getEffectiveSessions(sessions);
  const todayIso = getLocalIsoDate();

  return DEV_CLASSES_BASE.map((cls) => {
    const classStudents = DEV_STUDENTS_BASE.filter((s) => s.classId === cls.id);
    const studentCount = classStudents.length;

    const classEffective = effectiveSessions.filter(
      (s) => s.classId === cls.id,
    );
    const todayForClass = classEffective.filter((s) => s.date === todayIso);
    // Untuk ringkasan harian, ambil sesi terbaru hari ini; bila hari ini belum ada sesi, ambil sesi terakhir kelas tersebut
    const latestReference =
      todayForClass[0] ??
      classEffective.sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.startTime.localeCompare(a.startTime),
      )[0];

    const hadirHariIni = latestReference?.stats.hadir ?? 0;
    const terlambatHariIni = latestReference?.stats.terlambat ?? 0;
    const izinSakitHariIni =
      (latestReference?.stats.izin ?? 0) + (latestReference?.stats.sakit ?? 0);
    const tidakHadirHariIni = latestReference?.stats.alpa ?? 0;
    const attendanceRateToday = latestReference?.stats.attendanceRate ?? 0;

    let monthPresent = 0;
    let monthTotal = 0;
    for (const s of classEffective) {
      monthPresent += s.stats.hadir + s.stats.terlambat;
      monthTotal += s.stats.totalStudents;
    }
    const attendanceRateMonth =
      monthTotal > 0
        ? Number(((monthPresent / monthTotal) * 100).toFixed(1))
        : 0;

    return {
      ...cls,
      studentCount,
      hadirHariIni,
      terlambatHariIni,
      izinSakitHariIni,
      tidakHadirHariIni,
      attendanceRateToday,
      attendanceRateMonth,
    };
  });
}

function deriveDevSubjectsFromSessions(
  sessions: GuruAttendanceSession[],
): GuruSubjectItem[] {
  const effectiveSessions = getEffectiveSessions(sessions);

  return DEV_SUBJECTS_BASE.map((subject) => {
    const classIds = new Set(subject.classes.map((c) => c.id));
    const totalStudents = DEV_STUDENTS_BASE.filter((s) =>
      classIds.has(s.classId),
    ).length;

    const subjectSessions = effectiveSessions.filter(
      (s) => s.subjectId === subject.id,
    );
    let present = 0;
    let total = 0;
    for (const s of subjectSessions) {
      present += s.stats.hadir + s.stats.terlambat;
      total += s.stats.totalStudents;
    }
    const averageAttendanceRate =
      total > 0 ? Number(((present / total) * 100).toFixed(1)) : 0;

    return {
      ...subject,
      totalStudents,
      averageAttendanceRate,
    };
  });
}

function deriveDevSchedulesFromSessions(
  sessions: GuruAttendanceSession[],
): GuruScheduleItem[] {
  const todayIso = getLocalIsoDate();
  const focusDay = resolveActiveSchoolDay();
  const todaySessions = sessions.filter((s) => s.date === todayIso);

  return DEV_SCHEDULES_BASE.map((schedule) => {
    const totalStudents = DEV_STUDENTS_BASE.filter(
      (s) => s.classId === schedule.classId,
    ).length;

    if (schedule.day !== focusDay) {
      return {
        ...schedule,
        totalStudents,
        sessionState: "terjadwal",
      };
    }

    const matchedSession = todaySessions.find(
      (s) =>
        s.scheduleId === schedule.id ||
        (s.classId === schedule.classId &&
          s.subjectId === schedule.subjectId &&
          s.startTime === schedule.startTime),
    );

    if (!matchedSession) {
      return {
        ...schedule,
        totalStudents,
        sessionState: "akan_datang",
      };
    }

    const mappedState: ScheduleSessionState =
      matchedSession.status === "berlangsung"
        ? "berlangsung"
        : matchedSession.status === "selesai"
          ? "selesai"
          : "belum_dimulai";

    return {
      ...schedule,
      totalStudents: matchedSession.stats.totalStudents,
      sessionState: mappedState,
      activeSessionId: matchedSession.id,
      hadirCount:
        matchedSession.status === "belum_dimulai"
          ? undefined
          : matchedSession.stats.hadir,
      terlambatCount:
        matchedSession.status === "belum_dimulai"
          ? undefined
          : matchedSession.stats.terlambat,
      izinSakitCount:
        matchedSession.status === "belum_dimulai"
          ? undefined
          : matchedSession.stats.izin + matchedSession.stats.sakit,
      tidakHadirCount:
        matchedSession.status === "belum_dimulai"
          ? undefined
          : matchedSession.stats.alpa,
    };
  });
}

function deriveDevAttendanceRecordsFromSessions(
  sessions: GuruAttendanceSession[],
): GuruAttendanceRecord[] {
  const effectiveSessions = getEffectiveSessions(sessions);
  const records: GuruAttendanceRecord[] = [];

  for (const session of effectiveSessions) {
    const sessionTime = `${session.startTime} - ${session.endTime}`;
    for (const student of session.students) {
      records.push({
        id: `${session.id}__${student.studentId}`,
        sessionId: session.id,
        date: session.date,
        sessionTime,
        classId: session.classId,
        className: session.className,
        subjectId: session.subjectId,
        subjectCode: session.subjectCode,
        subjectName: session.subjectName,
        studentId: student.studentId,
        nis: student.nis,
        studentName: student.studentName,
        status: student.status,
        checkInTime: student.checkInTime,
        gpsDistanceMeters: student.gpsDistanceMeters,
        verificationMethod: student.verificationMethod,
        notes: student.notes,
      });
    }
  }

  return records.sort(
    (a, b) =>
      b.date.localeCompare(a.date) || b.sessionTime.localeCompare(a.sessionTime),
  );
}

function deriveDevRecentActivitiesFromSessions(
  sessions: GuruAttendanceSession[],
): GuruActivityItem[] {
  const effectiveSessions = getEffectiveSessions(sessions).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );

  const items: GuruActivityItem[] = [];
  for (const session of effectiveSessions) {
    const sortedStudents = [...session.students].sort((a, b) => {
      // Prioritaskan catatan non-hadir atau update terbaru agar informatif bagi guru
      const weight = (st: string) =>
        st === "terlambat" || st === "izin" || st === "sakit" || st === "tidak_hadir"
          ? 0
          : 1;
      return (
        b.updatedAt.localeCompare(a.updatedAt) ||
        weight(a.status) - weight(b.status)
      );
    });

    for (const st of sortedStudents) {
      if (items.length >= 6) break;
      const methodText =
        st.verificationMethod === "gps_wajah"
          ? `GPS + Wajah${st.gpsDistanceMeters !== null ? ` · ${st.gpsDistanceMeters} m` : ""}`
          : st.verificationMethod === "manual_guru"
            ? "Dicatat guru"
            : "Belum presensi";

      items.push({
        id: `act-${session.id}-${st.studentId}`,
        studentName: st.studentName,
        nis: st.nis,
        className: session.className,
        subjectName: session.subjectName,
        status: st.status,
        timeLabel: st.checkInTime
          ? `${st.checkInTime} WIB`
          : `${formatShortDate(session.date)} · ${session.startTime}`,
        detail: st.notes ? `${methodText} · ${st.notes}` : methodText,
      });
    }
    if (items.length >= 6) break;
  }

  return items;
}

function deriveDevTrendFromSessions(
  sessions: GuruAttendanceSession[],
  days: number,
  endIsoDate: string,
): AttendanceTrendPoint[] {
  const effectiveSessions = getEffectiveSessions(sessions);
  const anchorIso = Number.isNaN(parseLocalIsoDate(endIsoDate).getTime())
    ? getLocalIsoDate()
    : endIsoDate;

  const byDate = new Map<
    string,
    { hadir: number; terlambat: number; tidakHadir: number; totalTarget: number }
  >();

  for (const session of effectiveSessions) {
    const bucket = byDate.get(session.date) ?? {
      hadir: 0,
      terlambat: 0,
      tidakHadir: 0,
      totalTarget: 0,
    };
    bucket.hadir += session.stats.hadir;
    bucket.terlambat += session.stats.terlambat;
    bucket.tidakHadir +=
      session.stats.izin + session.stats.sakit + session.stats.alpa;
    bucket.totalTarget += session.stats.totalStudents;
    byDate.set(session.date, bucket);
  }

  const points: AttendanceTrendPoint[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const iso = addLocalDays(anchorIso, -offset);
    const actual = byDate.get(iso);
    points.push({
      date: iso,
      label: formatShortDate(iso),
      hadir: actual?.hadir ?? 0,
      terlambat: actual?.terlambat ?? 0,
      tidakHadir: actual?.tidakHadir ?? 0,
      totalTarget: actual?.totalTarget ?? 0,
    });
  }

  return points;
}

function readDevProfileOverrides(): Partial<GuruProfileUpdatePayload> {
  try {
    const raw = sessionStorage.getItem(DEV_GURU_PROFILE_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<GuruProfileUpdatePayload>;
  } catch {
    return {};
  }
}

function saveDevProfileOverrides(updates: Partial<GuruProfileUpdatePayload>) {
  try {
    const current = readDevProfileOverrides();
    sessionStorage.setItem(
      DEV_GURU_PROFILE_STORAGE_KEY,
      JSON.stringify({ ...current, ...updates }),
    );
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

function buildDefaultDevProfile(user: SipsiUser | null): GuruProfileData {
  const overrides = readDevProfileOverrides();
  return {
    id: user?.id ?? "dev-guru-01",
    name: overrides.name ?? user?.name ?? "Siti Rahmawati, S.Pd.",
    email: user?.email ?? "guru@sipsi.sch.id",
    avatarUrl: overrides.avatarUrl ?? user?.avatarUrl ?? "",
    nip: user?.nip ?? "19860921 201101 2 011",
    nuptk: "2253 7646 6521 0042",
    title:
      overrides.title ??
      user?.title ??
      "Guru Matematika & Wali Kelas XI IPA 1",
    department: "Rumpun MIPA",
    phone: overrides.phone ?? "+62 812-8845-2109",
    address:
      overrides.address ?? "Jl. Pendidikan No. 45, Kota Bandung, Jawa Barat",
    bio:
      overrides.bio ??
      "Pengampu Matematika Wajib dan Matematika Peminatan jenjang X–XII serta pembina klub Olimpiade Matematika SMA SIPSI.",
    joinYear: 2018,
    status: "aktif",
    totalWeeklyHours: 20,
    classesCount: DEV_CLASSES_BASE.length,
    subjectsCount: DEV_SUBJECTS_BASE.length,
    studentsCount: DEV_STUDENTS_BASE.length,
    homeroomClass: "XI IPA 1",
    assignedSubjects: DEV_SUBJECTS_BASE.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
    })),
    assignedClasses: DEV_CLASSES_BASE.map((c) => ({
      id: c.id,
      name: c.name,
      grade: c.grade,
    })),
    sessionReminderEnabled: overrides.sessionReminderEnabled ?? true,
    emailDigestEnabled: overrides.emailDigestEnabled ?? true,
  };
}

/* ============================================================================
 * FUNGSI API MODUL GURU (TERHUBUNG KE SINGLE SOURCE OF TRUTH SESI ABSENSI)
 * ============================================================================ */

export async function fetchGuruDashboard(
  params: DashboardFilterParams,
  signal?: AbortSignal,
): Promise<GuruDashboardPayload> {
  if (IS_API_CONFIGURED) {
    const query = new URLSearchParams({ range: params.range });
    if (params.range === "custom") {
      if (params.startDate) query.set("startDate", params.startDate);
      if (params.endDate) query.set("endDate", params.endDate);
    }

    const data = await requestJson<Omit<GuruDashboardPayload, "source">>(
      `/guru/dashboard?${query.toString()}`,
      { method: "GET", signal },
    );

    return {
      ...data,
      source: "api",
    };
  }

  if (import.meta.env.DEV) {
    const todayIso = getLocalIsoDate();
    const endDate =
      params.range === "custom" && params.endDate ? params.endDate : todayIso;

    let days = params.range === "30d" ? 30 : 7;
    if (params.range === "custom" && params.startDate && params.endDate) {
      const start = parseLocalIsoDate(params.startDate);
      const end = parseLocalIsoDate(params.endDate);
      const diffDays = Math.round(
        (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
      );
      if (!Number.isNaN(diffDays) && diffDays >= 0) {
        days = Math.min(Math.max(diffDays + 1, 2), 60);
      }
    }

    const sessions = loadDevSessions();
    const assignedClasses = deriveDevClassesFromSessions(sessions);
    const allSchedules = deriveDevSchedulesFromSessions(sessions);
    const activeDay = resolveActiveSchoolDay();
    const todaySchedules = allSchedules.filter((s) => s.day === activeDay);

    const todayEffectiveSessions = getEffectiveSessions(sessions).filter(
      (s) => s.date === todayIso,
    );

    const hadirHariIni = todayEffectiveSessions.reduce(
      (sum, s) => sum + s.stats.hadir,
      0,
    );
    const terlambatHariIni = todayEffectiveSessions.reduce(
      (sum, s) => sum + s.stats.terlambat,
      0,
    );
    const izinSakitHariIni = todayEffectiveSessions.reduce(
      (sum, s) => sum + s.stats.izin + s.stats.sakit,
      0,
    );
    const tidakHadirHariIni = todayEffectiveSessions.reduce(
      (sum, s) => sum + s.stats.alpa,
      0,
    );
    const sesiAktifCount = sessions.filter(
      (s) => s.status === "berlangsung",
    ).length;

    const byClass: ClassAttendanceItem[] = assignedClasses.map((c) => ({
      id: c.id,
      className: c.name,
      grade: c.grade,
      hadir: c.hadirHariIni,
      terlambat: c.terlambatHariIni,
      izinSakit: c.izinSakitHariIni,
      tidakHadir: c.tidakHadirHariIni,
      totalSiswa: c.studentCount,
      attendanceRate: c.attendanceRateToday,
    }));

    return {
      summary: {
        totalSiswaDiampu: DEV_STUDENTS_BASE.length,
        totalKelasDiampu: assignedClasses.length,
        totalMapelDiampu: DEV_SUBJECTS_BASE.length,
        jadwalHariIniCount: todaySchedules.length,
        sesiAktifCount,
        hadirHariIni,
        terlambatHariIni,
        izinSakitHariIni,
        tidakHadirHariIni,
      },
      todayDayName: activeDay,
      todaySchedules,
      assignedClasses,
      recentActivities: deriveDevRecentActivitiesFromSessions(sessions),
      trend: deriveDevTrendFromSessions(sessions, days, endDate),
      composition: {
        hadir: hadirHariIni,
        terlambat: terlambatHariIni,
        izinSakit: izinSakitHariIni,
        tidakHadir: tidakHadirHariIni,
      },
      byClass,
      updatedAt: new Date().toISOString(),
      source: "dev-sample",
    };
  }

  return {
    summary: {
      totalSiswaDiampu: 0,
      totalKelasDiampu: 0,
      totalMapelDiampu: 0,
      jadwalHariIniCount: 0,
      sesiAktifCount: 0,
      hadirHariIni: 0,
      terlambatHariIni: 0,
      izinSakitHariIni: 0,
      tidakHadirHariIni: 0,
    },
    todayDayName: getIndonesianDayName(),
    todaySchedules: [],
    assignedClasses: [],
    recentActivities: [],
    trend: [],
    composition: { hadir: 0, terlambat: 0, izinSakit: 0, tidakHadir: 0 },
    byClass: [],
    updatedAt: new Date().toISOString(),
    source: "unconfigured",
  };
}

export async function fetchGuruProfile(
  user: SipsiUser | null,
  signal?: AbortSignal,
): Promise<GuruDataEnvelope<GuruProfileData>> {
  if (IS_API_CONFIGURED) {
    const data = await requestJson<GuruProfileData>("/guru/profile", {
      method: "GET",
      signal,
    });
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    return {
      data: buildDefaultDevProfile(user),
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    data: buildDefaultDevProfile(user),
    source: "unconfigured",
    updatedAt: new Date().toISOString(),
  };
}

export async function updateGuruProfile(
  user: SipsiUser | null,
  payload: GuruProfileUpdatePayload,
): Promise<GuruDataEnvelope<GuruProfileData>> {
  if (IS_API_CONFIGURED) {
    const data = await requestJson<GuruProfileData>("/guru/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    saveDevProfileOverrides(payload);
    return {
      data: buildDefaultDevProfile(user),
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  throw new Error(
    "Backend belum dikonfigurasi (VITE_API_BASE_URL) untuk menyimpan perubahan profil.",
  );
}

export async function changeGuruPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ source: "api" | "dev-sample" }> {
  if (IS_API_CONFIGURED) {
    await requestJson("/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return { source: "api" };
  }

  if (import.meta.env.DEV) {
    if (payload.currentPassword.length < 6) {
      throw new Error("Kata sandi saat ini minimal 6 karakter.");
    }
    return { source: "dev-sample" };
  }

  throw new Error(
    "Backend belum dikonfigurasi (VITE_API_BASE_URL) untuk mengubah kata sandi.",
  );
}

export async function fetchGuruSchedules(
  signal?: AbortSignal,
): Promise<GuruDataEnvelope<GuruScheduleItem[]>> {
  if (IS_API_CONFIGURED) {
    const data = await requestJson<GuruScheduleItem[]>("/guru/schedules", {
      method: "GET",
      signal,
    });
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const sessions = loadDevSessions();
    return {
      data: deriveDevSchedulesFromSessions(sessions),
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  return { data: [], source: "unconfigured", updatedAt: new Date().toISOString() };
}

export async function fetchGuruClasses(
  signal?: AbortSignal,
): Promise<GuruDataEnvelope<GuruClassItem[]>> {
  if (IS_API_CONFIGURED) {
    const data = await requestJson<GuruClassItem[]>("/guru/classes", {
      method: "GET",
      signal,
    });
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const sessions = loadDevSessions();
    return {
      data: deriveDevClassesFromSessions(sessions),
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  return { data: [], source: "unconfigured", updatedAt: new Date().toISOString() };
}

export async function fetchGuruSubjects(
  signal?: AbortSignal,
): Promise<GuruDataEnvelope<GuruSubjectItem[]>> {
  if (IS_API_CONFIGURED) {
    const data = await requestJson<GuruSubjectItem[]>("/guru/subjects", {
      method: "GET",
      signal,
    });
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const sessions = loadDevSessions();
    return {
      data: deriveDevSubjectsFromSessions(sessions),
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  return { data: [], source: "unconfigured", updatedAt: new Date().toISOString() };
}

export async function fetchGuruStudents(
  signal?: AbortSignal,
): Promise<GuruDataEnvelope<GuruStudentItem[]>> {
  if (IS_API_CONFIGURED) {
    const data = await requestJson<GuruStudentItem[]>("/guru/students", {
      method: "GET",
      signal,
    });
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const sessions = loadDevSessions();
    return {
      data: deriveDevStudentsFromSessions(sessions),
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  return { data: [], source: "unconfigured", updatedAt: new Date().toISOString() };
}

export async function fetchGuruAttendanceRecap(
  signal?: AbortSignal,
): Promise<GuruDataEnvelope<GuruAttendanceRecord[]>> {
  if (IS_API_CONFIGURED) {
    const data = await requestJson<GuruAttendanceRecord[]>(
      "/guru/attendance/recap",
      { method: "GET", signal },
    );
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const sessions = loadDevSessions();
    return {
      data: deriveDevAttendanceRecordsFromSessions(sessions),
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  return { data: [], source: "unconfigured", updatedAt: new Date().toISOString() };
}

export async function fetchGuruReport(
  params: {
    period: ReportPeriodPreset;
    startDate: string;
    endDate: string;
    classId: string;
    subjectId: string;
  },
  signal?: AbortSignal,
): Promise<GuruDataEnvelope<GuruReportPayload>> {
  if (IS_API_CONFIGURED) {
    const query = new URLSearchParams({
      period: params.period,
      startDate: params.startDate,
      endDate: params.endDate,
    });
    if (params.classId !== "ALL") query.set("classId", params.classId);
    if (params.subjectId !== "ALL") query.set("subjectId", params.subjectId);

    const data = await requestJson<GuruReportPayload>(
      `/guru/reports/summary?${query.toString()}`,
      { method: "GET", signal },
    );
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  const periodLabels: Record<ReportPeriodPreset, string> = {
    harian: `Laporan Harian (${formatIndonesianDate(params.endDate)})`,
    mingguan: `Laporan Mingguan (${formatIndonesianDate(params.startDate)} – ${formatIndonesianDate(params.endDate)})`,
    bulanan: `Laporan Bulanan (${formatIndonesianDate(params.startDate)} – ${formatIndonesianDate(params.endDate)})`,
    semester: "Laporan Semester Ganjil 2026/2027",
    kustom: `Periode Kustom (${formatIndonesianDate(params.startDate)} – ${formatIndonesianDate(params.endDate)})`,
  };

  if (import.meta.env.DEV) {
    const allSessions = loadDevSessions();
    const matchingSessions = getEffectiveSessions(allSessions).filter(
      (session) => {
        if (params.startDate && session.date < params.startDate) return false;
        if (params.endDate && session.date > params.endDate) return false;
        if (params.classId !== "ALL" && session.classId !== params.classId)
          return false;
        if (
          params.subjectId !== "ALL" &&
          session.subjectId !== params.subjectId
        ) {
          return false;
        }
        return true;
      },
    );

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

    for (const session of matchingSessions) {
      const existing = grouped.get(session.classId) ?? {
        classId: session.classId,
        className: session.className,
        grade: session.grade,
        subjects: new Set<string>(),
        totalSessions: 0,
        studentCount: session.stats.totalStudents,
        hadir: 0,
        terlambat: 0,
        izin: 0,
        sakit: 0,
        tidakHadir: 0,
      };
      existing.subjects.add(session.subjectName);
      existing.totalSessions += 1;
      existing.studentCount = Math.max(
        existing.studentCount,
        session.stats.totalStudents,
      );
      existing.hadir += session.stats.hadir;
      existing.terlambat += session.stats.terlambat;
      existing.izin += session.stats.izin;
      existing.sakit += session.stats.sakit;
      existing.tidakHadir += session.stats.alpa;
      grouped.set(session.classId, existing);
    }

    const byClass: GuruReportClassSummary[] = Array.from(grouped.values()).map(
      (entry) => {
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
      },
    );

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
            (((totals.hadir + totals.terlambat) / totalRecords) * 100).toFixed(
              1,
            ),
          )
        : 0;

    const derivedStudents = deriveDevStudentsFromSessions(matchingSessions);
    const allowedClassIds = new Set(byClass.map((c) => c.classId));
    const attentionStudents = derivedStudents
      .filter(
        (student) =>
          allowedClassIds.has(student.classId) &&
          student.hadirCount +
            student.terlambatCount +
            student.izinCount +
            student.sakitCount +
            student.tidakHadirCount >
            0 &&
          student.attendanceRate < 90,
      )
      .sort((a, b) => a.attendanceRate - b.attendanceRate);

    return {
      data: {
        periodLabel: periodLabels[params.period],
        startDate: params.startDate,
        endDate: params.endDate,
        totalSessions: matchingSessions.length,
        totalRecords,
        averageAttendanceRate,
        totals,
        byClass,
        attentionStudents,
      },
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    data: {
      periodLabel: periodLabels[params.period],
      startDate: params.startDate,
      endDate: params.endDate,
      totalSessions: 0,
      totalRecords: 0,
      averageAttendanceRate: 0,
      totals: { hadir: 0, terlambat: 0, izin: 0, sakit: 0, tidakHadir: 0 },
      byClass: [],
      attentionStudents: [],
    },
    source: "unconfigured",
    updatedAt: new Date().toISOString(),
  };
}

export function getInitialGuruNotifications(): GuruNotificationItem[] {
  const sessions = import.meta.env.DEV ? loadDevSessions() : [];
  const activeSession = sessions.find((s) => s.status === "berlangsung");

  return [
    {
      id: "notif-guru-1",
      title: activeSession
        ? `Sesi Absensi ${activeSession.className} Sedang Berlangsung`
        : "Siapkan Sesi Absensi Hari Ini",
      message: activeSession
        ? `${activeSession.stats.hadir} dari ${activeSession.stats.totalStudents} siswa tercatat hadir pada ${activeSession.subjectName}.`
        : "Buka halaman Sesi Absensi untuk memulai presensi kelas Anda.",
      category: "sesi",
      timeLabel: "Baru saja",
      read: false,
      linkTo: activeSession
        ? `/sesi-absensi/${encodeURIComponent(activeSession.id)}/presensi`
        : "/sesi-absensi",
    },
    {
      id: "notif-guru-2",
      title: "Riwayat & Rekap Sesi Tersinkron",
      message:
        "Setiap perubahan kehadiran siswa pada sesi langsung memperbarui Rekap & Laporan.",
      category: "izin",
      timeLabel: "15 menit lalu",
      read: false,
      linkTo: "/sesi-absensi/riwayat",
    },
    {
      id: "notif-guru-3",
      title: "Jadwal Mengajar Hari Ini",
      message: "Tinjau jadwal mengajar dan kelola sesi presensi sesuai jam pelajaran.",
      category: "jadwal",
      timeLabel: "1 jam lalu",
      read: false,
      linkTo: "/jadwal",
    },
    {
      id: "notif-guru-4",
      title: "Laporan Kehadiran Siap Diekspor",
      message: "Unduh laporan CSV atau cetak PDF dari data sesi absensi Anda.",
      category: "sistem",
      timeLabel: "Hari ini",
      read: true,
      linkTo: "/laporan",
    },
  ];
}
