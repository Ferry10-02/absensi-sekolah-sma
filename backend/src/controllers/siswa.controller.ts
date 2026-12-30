import type { NextFunction, Request, Response } from "express";
import type { AttendanceStatus } from "../types/api.js";
import { recordAuditLog } from "../services/audit.service.js";
import {
  enrollSiswaFace,
  getSiswaActiveSessions,
  getSiswaAttendanceHistory,
  getSiswaDashboard,
  getSiswaNotifications,
  getSiswaProfile,
  getSiswaSchedules,
  getSiswaStatistics,
  markAllSiswaNotificationsRead,
  markSiswaNotificationRead,
  submitSiswaCheckIn,
  updateSiswaProfile,
} from "../services/siswa.service.js";
import { unauthorized } from "../utils/app-error.js";
import { sendSuccess } from "../utils/response.js";

function requireStudentContext(req: Request): {
  profileId: string;
  studentId: string;
  studentClassId: string;
} {
  if (!req.user?.studentId || !req.user?.studentClassId) {
    throw unauthorized("Konteks akun siswa tidak lengkap.");
  }
  return {
    profileId: req.user.id,
    studentId: req.user.studentId,
    studentClassId: req.user.studentClassId,
  };
}

export async function siswaMeController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { studentId } = requireStudentContext(req);
    const data = await getSiswaProfile(studentId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function siswaUpdateProfileController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId, studentId } = requireStudentContext(req);
    const data = await updateSiswaProfile(profileId, studentId, req.body);
    await recordAuditLog({
      req,
      action: "SISWA_UPDATE_PROFILE",
      entityType: "students",
      entityId: studentId,
    });
    sendSuccess(res, data, { message: "Profil siswa berhasil diperbarui." });
  } catch (err) {
    next(err);
  }
}

export async function siswaDashboardController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId, studentId, studentClassId } = requireStudentContext(req);
    const data = await getSiswaDashboard(profileId, studentId, studentClassId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function siswaSchedulesController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { studentId, studentClassId } = requireStudentContext(req);
    const { day } = req.query as unknown as { day?: string };
    const data = await getSiswaSchedules(studentId, studentClassId, day);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function siswaActiveSessionsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { studentId, studentClassId } = requireStudentContext(req);
    const data = await getSiswaActiveSessions(studentId, studentClassId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function siswaEnrollFaceController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId, studentId } = requireStudentContext(req);
    const data = await enrollSiswaFace(profileId, studentId, req.body);
    sendSuccess(res, data, {
      statusCode: 201,
      message: "Data wajah siswa berhasil didaftarkan.",
    });
  } catch (err) {
    next(err);
  }
}

export async function siswaCheckInController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId, studentId, studentClassId } = requireStudentContext(req);
    const result = await submitSiswaCheckIn(
      studentId,
      studentClassId,
      profileId,
      req.body,
    );
    await recordAuditLog({
      req,
      action: "SISWA_ATTENDANCE_CHECK_IN",
      entityType: "attendance_records",
      entityId: result.recordId,
      metadata: {
        sessionId: result.sessionId,
        status: result.status,
        distanceMeters: result.distanceMeters,
      },
    });
    sendSuccess(res, result, {
      statusCode: 201,
      message: "Presensi berhasil dicatat.",
    });
  } catch (err) {
    next(err);
  }
}

export async function siswaAttendanceHistoryController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { studentId } = requireStudentContext(req);
    const query = req.query as unknown as {
      page: number;
      limit: number;
      period?: "all" | "harian" | "mingguan" | "bulanan" | "kustom";
      startDate?: string;
      endDate?: string;
      status?: "ALL" | AttendanceStatus;
    };
    const result = await getSiswaAttendanceHistory(studentId, query);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function siswaStatisticsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { studentId } = requireStudentContext(req);
    const data = await getSiswaStatistics(studentId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function siswaNotificationsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId } = requireStudentContext(req);
    const data = await getSiswaNotifications(profileId);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function siswaMarkNotificationReadController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId } = requireStudentContext(req);
    const { id } = req.params as { id: string };
    const data = await markSiswaNotificationRead(profileId, id);
    sendSuccess(res, data, { message: "Notifikasi ditandai sudah dibaca." });
  } catch (err) {
    next(err);
  }
}

export async function siswaMarkAllNotificationsReadController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { profileId } = requireStudentContext(req);
    const data = await markAllSiswaNotificationsRead(profileId);
    sendSuccess(res, data, {
      message: "Semua notifikasi ditandai sudah dibaca.",
    });
  } catch (err) {
    next(err);
  }
}
