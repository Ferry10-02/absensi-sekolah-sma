import type { NextFunction, Request, Response } from "express";
import { recordAuditLog } from "../services/audit.service.js";
import {
  getGuruAttendance,
  getGuruClasses,
  getGuruDashboard,
  getGuruProfile,
  getGuruSchedules,
  getGuruStudents,
  getGuruSubjects,
  updateGuruProfile,
} from "../services/guru.service.js";
import type { AttendanceStatus } from "../types/api.js";
import { unauthorized } from "../utils/app-error.js";
import { sendSuccess } from "../utils/response.js";

function requireTeacherContext(req: Request): {
  profileId: string;
  teacherId: string;
} {
  if (!req.user?.teacherId) {
    throw unauthorized("Konteks akun guru tidak ditemukan.");
  }
  return { profileId: req.user.id, teacherId: req.user.teacherId };
}

export async function guruDashboardController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacherContext(req);
    const query = req.query as unknown as {
      range: "7d" | "30d" | "custom";
      startDate?: string;
      endDate?: string;
    };
    const data = await getGuruDashboard(teacherId, query);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function guruProfileController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId, teacherId } = requireTeacherContext(req);
    const data = await getGuruProfile(profileId, teacherId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function updateGuruProfileController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId, teacherId } = requireTeacherContext(req);
    const updated = await updateGuruProfile(profileId, teacherId, req.body);
    await recordAuditLog({
      req,
      action: "GURU_UPDATE_PROFILE",
      entityType: "teachers",
      entityId: teacherId,
    });
    sendSuccess(res, updated, {
      message: "Profil guru berhasil diperbarui.",
    });
  } catch (err) {
    next(err);
  }
}

export async function guruSchedulesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacherContext(req);
    const data = await getGuruSchedules(teacherId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function guruClassesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacherContext(req);
    const data = await getGuruClasses(teacherId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function guruSubjectsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacherContext(req);
    const data = await getGuruSubjects(teacherId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function guruStudentsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacherContext(req);
    const query = req.query as unknown as {
      page: number;
      limit: number;
      search: string;
      classId?: string;
    };
    const result = await getGuruStudents(teacherId, query);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function guruAttendanceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { teacherId } = requireTeacherContext(req);
    const query = req.query as unknown as {
      page: number;
      limit: number;
      startDate?: string;
      endDate?: string;
      classId?: string;
      subjectId?: string;
      status: "ALL" | AttendanceStatus;
      search: string;
    };
    const result = await getGuruAttendance(teacherId, query);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}
