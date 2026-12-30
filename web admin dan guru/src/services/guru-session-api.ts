import type { SipsiUser } from "@/contexts";
import type {
  CreateGuruSessionPayload,
  GuruAttendanceSession,
  GuruDataEnvelope,
  GuruSessionListFilter,
  GuruSessionStudentRecord,
  SaveSessionAttendancePayload,
  StartGuruSessionPayload,
} from "@/types/guru";
import { apiRequest, IS_API_CONFIGURED } from "./api-client";
import {
  devCreateSession,
  devFinishSession,
  devSaveSessionAttendance,
  devStartSession,
  loadDevSessions,
} from "./guru-session-store";

function requestSessionApi<T>(apiPath: string, init?: RequestInit): Promise<T> {
  return apiRequest<T>(apiPath, init);
}

/**
 * GET /api/guru/sessions
 */
export async function fetchGuruSessions(
  filter?: GuruSessionListFilter,
  signal?: AbortSignal,
): Promise<GuruDataEnvelope<GuruAttendanceSession[]>> {
  if (IS_API_CONFIGURED) {
    const query = new URLSearchParams();
    if (filter?.startDate) query.set("startDate", filter.startDate);
    if (filter?.endDate) query.set("endDate", filter.endDate);
    if (filter?.classId && filter.classId !== "ALL")
      query.set("classId", filter.classId);
    if (filter?.subjectId && filter.subjectId !== "ALL")
      query.set("subjectId", filter.subjectId);
    if (filter?.status && filter.status !== "ALL")
      query.set("status", filter.status);
    if (filter?.search?.trim()) query.set("search", filter.search.trim());

    const qs = query.toString();
    const data = await requestSessionApi<GuruAttendanceSession[]>(
      `/api/guru/sessions${qs ? `?${qs}` : ""}`,
      { method: "GET", signal },
    );
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const q = filter?.search?.trim().toLowerCase() ?? "";
    const list = loadDevSessions()
      .filter((session) => {
        if (filter?.startDate && session.date < filter.startDate) return false;
        if (filter?.endDate && session.date > filter.endDate) return false;
        if (
          filter?.classId &&
          filter.classId !== "ALL" &&
          session.classId !== filter.classId
        ) {
          return false;
        }
        if (
          filter?.subjectId &&
          filter.subjectId !== "ALL" &&
          session.subjectId !== filter.subjectId
        ) {
          return false;
        }
        if (
          filter?.status &&
          filter.status !== "ALL" &&
          session.status !== filter.status
        ) {
          return false;
        }
        if (q) {
          const hay =
            `${session.className} ${session.subjectName} ${session.subjectCode} ${session.room} ${session.date} ${session.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.startTime.localeCompare(a.startTime),
      );

    return {
      data: list,
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  return { data: [], source: "unconfigured", updatedAt: new Date().toISOString() };
}

/**
 * POST /api/guru/sessions
 */
export async function createGuruSession(
  payload: CreateGuruSessionPayload,
  user: SipsiUser | null,
): Promise<GuruDataEnvelope<GuruAttendanceSession>> {
  if (IS_API_CONFIGURED) {
    const data = await requestSessionApi<GuruAttendanceSession>(
      "/api/guru/sessions",
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    );
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const created = devCreateSession(payload, user);
    return {
      data: created,
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  throw new Error(
    "Server backend belum dikonfigurasi (VITE_API_BASE_URL) untuk membuat sesi absensi.",
  );
}

/**
 * GET /api/guru/sessions/:id
 */
export async function fetchGuruSessionDetail(
  sessionId: string,
  signal?: AbortSignal,
): Promise<GuruDataEnvelope<GuruAttendanceSession>> {
  if (IS_API_CONFIGURED) {
    const data = await requestSessionApi<GuruAttendanceSession>(
      `/api/guru/sessions/${encodeURIComponent(sessionId)}`,
      { method: "GET", signal },
    );
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const found = loadDevSessions().find((s) => s.id === sessionId);
    if (!found) {
      throw new Error("Sesi absensi tidak ditemukan atau tidak Anda miliki.");
    }
    return {
      data: found,
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  throw new Error("Server backend belum dikonfigurasi (VITE_API_BASE_URL).");
}

/**
 * GET /api/guru/sessions/:id/students
 */
export async function fetchGuruSessionStudents(
  sessionId: string,
  signal?: AbortSignal,
): Promise<GuruDataEnvelope<GuruSessionStudentRecord[]>> {
  if (IS_API_CONFIGURED) {
    const data = await requestSessionApi<GuruSessionStudentRecord[]>(
      `/api/guru/sessions/${encodeURIComponent(sessionId)}/students`,
      { method: "GET", signal },
    );
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const found = loadDevSessions().find((s) => s.id === sessionId);
    if (!found) {
      throw new Error("Daftar siswa sesi tidak ditemukan.");
    }
    return {
      data: found.students,
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  return { data: [], source: "unconfigured", updatedAt: new Date().toISOString() };
}

/**
 * PATCH /api/guru/sessions/:id/start
 */
export async function startGuruSession(
  sessionId: string,
  payload?: StartGuruSessionPayload,
): Promise<GuruDataEnvelope<GuruAttendanceSession>> {
  if (IS_API_CONFIGURED) {
    const data = await requestSessionApi<GuruAttendanceSession>(
      `/api/guru/sessions/${encodeURIComponent(sessionId)}/start`,
      {
        method: "PATCH",
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      },
    );
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const updated = devStartSession(sessionId);
    return {
      data: updated,
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  throw new Error("Server backend belum dikonfigurasi (VITE_API_BASE_URL).");
}

/**
 * PUT /api/guru/sessions/:id/attendance
 */
export async function saveGuruSessionAttendance(
  sessionId: string,
  payload: SaveSessionAttendancePayload,
): Promise<GuruDataEnvelope<GuruAttendanceSession>> {
  if (IS_API_CONFIGURED) {
    const data = await requestSessionApi<GuruAttendanceSession>(
      `/api/guru/sessions/${encodeURIComponent(sessionId)}/attendance`,
      {
        method: "PUT",
        body: JSON.stringify(payload),
      },
    );
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const updated = devSaveSessionAttendance(sessionId, payload);
    return {
      data: updated,
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  throw new Error("Server backend belum dikonfigurasi (VITE_API_BASE_URL).");
}

/**
 * PATCH /api/guru/sessions/:id/finish
 */
export async function finishGuruSession(
  sessionId: string,
): Promise<GuruDataEnvelope<GuruAttendanceSession>> {
  if (IS_API_CONFIGURED) {
    const data = await requestSessionApi<GuruAttendanceSession>(
      `/api/guru/sessions/${encodeURIComponent(sessionId)}/finish`,
      { method: "PATCH" },
    );
    return { data, source: "api", updatedAt: new Date().toISOString() };
  }

  if (import.meta.env.DEV) {
    const updated = devFinishSession(sessionId);
    return {
      data: updated,
      source: "dev-sample",
      updatedAt: new Date().toISOString(),
    };
  }

  throw new Error("Server backend belum dikonfigurasi (VITE_API_BASE_URL).");
}
