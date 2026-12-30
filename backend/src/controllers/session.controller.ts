import type { NextFunction, Request, Response } from "express";
import { recordAuditLog } from "../services/audit.service.js";
import {
  createGuruSession,
  finishGuruSession,
  getGuruSessionDetail,
  getGuruSessionStudents,
  listGuruSessions,
  saveGuruSessionAttendance,
  startGuruSession,
} from "../services/session.service.js";
import type { AttendanceSessionStatus } from "../types/api.js";
import { unauthorized } from "../utils/app-error.js";
import { sendSuccess } from "../utils/response.js";

function requireTeacher(req: Request): { profileId: string; teacherId: string } {
  if (!req.user?.teacherId) {
    throw unauthorized("Konteks akun guru tidak ditemukan.");
  }
  return { profileId: req.user.id, teacherId: req.user.teacherId };
}

export async function listSessionsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacher(req);
    const query = req.query as unknown as {
      page: number;
      limit: number;
      startDate?: string;
      endDate?: string;
      classId?: string;
      subjectId?: string;
      status: "ALL" | AttendanceSessionStatus;
      search: string;
    };
    const result = await listGuruSessions(teacherId, query);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function createSessionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId, teacherId } = requireTeacher(req);
    const created = await createGuruSession(teacherId, profileId, req.body);
    await recordAuditLog({
      req,
      action: "GURU_CREATE_SESSION",
      entityType: "attendance_sessions",
      entityId: created.id,
      metadata: {
        classId: created.classId,
        subjectId: created.subjectId,
        date: created.date,
      },
    });
    sendSuccess(res, created, {
      statusCode: 201,
      message: "Sesi absensi berhasil dibuat.",
    });
  } catch (err) {
    next(err);
  }
}

export async function getSessionDetailController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacher(req);
    const data = await getGuruSessionDetail(teacherId, req.params.id);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function startSessionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacher(req);
    const body = (req.body ?? {}) as {
      schoolLat?: number;
      schoolLng?: number;
      radiusMeters?: number;
    };
    const updated = await startGuruSession(teacherId, req.params.id, body);
    await recordAuditLog({
      req,
      action: "GURU_START_SESSION",
      entityType: "attendance_sessions",
      entityId: updated.id,
      metadata: {
        radiusMeters: updated.radiusMeters,
        schoolLat: updated.schoolLat,
        schoolLng: updated.schoolLng,
      },
    });
    sendSuccess(res, updated, {
      message: "Sesi absensi telah dimulai.",
    });
  } catch (err) {
    next(err);
  }
}

export async function finishSessionController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacher(req);
    const updated = await finishGuruSession(teacherId, req.params.id);
    await recordAuditLog({
      req,
      action: "GURU_FINISH_SESSION",
      entityType: "attendance_sessions",
      entityId: updated.id,
      metadata: { stats: updated.stats },
    });
    sendSuccess(res, updated, {
      message: "Sesi absensi telah diakhiri dan dikunci.",
    });
  } catch (err) {
    next(err);
  }
}

export async function getSessionStudentsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacher(req);
    const students = await getGuruSessionStudents(teacherId, req.params.id);
    sendSuccess(res, students);
  } catch (err) {
    next(err);
  }
}

export async function saveSessionAttendanceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId, teacherId } = requireTeacher(req);
    const updated = await saveGuruSessionAttendance(
      teacherId,
      profileId,
      req.params.id,
      req.body,
    );
    await recordAuditLog({
      req,
      action: "GURU_SAVE_ATTENDANCE",
      entityType: "attendance_sessions",
      entityId: updated.id,
      metadata: {
        updatedCount: req.body.records?.length ?? 0,
        stats: updated.stats,
      },
    });
    sendSuccess(res, updated, {
      message: "Data kehadiran siswa berhasil disimpan.",
    });
  } catch (err) {
    next(err);
  }
}
