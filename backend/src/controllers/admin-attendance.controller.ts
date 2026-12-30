import type { NextFunction, Request, Response } from "express";
import { recordAuditLog } from "../services/audit.service.js";
import {
  buildAdminReport,
  getAdminAttendanceRecap,
  listAdminSessions,
} from "../services/admin-attendance.service.js";
import {
  getSchoolSettings,
  updateSchoolSettings,
} from "../services/settings.service.js";
import type { AttendanceSessionStatus, AttendanceStatus } from "../types/api.js";
import { sendSuccess } from "../utils/response.js";

export async function adminSessionsListController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const q = req.query as unknown as {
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
    };
    const result = await listAdminSessions(q);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function adminAttendanceRecapController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const q = req.query as unknown as {
      page: number;
      limit: number;
      startDate?: string;
      endDate?: string;
      classId?: string;
      subjectId?: string;
      status: "ALL" | AttendanceStatus;
      search: string;
    };
    const result = await getAdminAttendanceRecap(q);
    sendSuccess(res, result.items, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function adminReportSummaryController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const q = req.query as unknown as {
      period?: "harian" | "mingguan" | "bulanan" | "semester" | "kustom";
      startDate?: string;
      endDate?: string;
      classId?: string;
      subjectId?: string;
    };
    const data = await buildAdminReport(q);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function getSchoolSettingsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const settings = await getSchoolSettings();
    if (req.user?.role !== "admin") {
      sendSuccess(res, {
        ...settings,
        parentWhatsappWebhookToken: "",
      });
      return;
    }
    sendSuccess(res, settings);
  } catch (err) {
    next(err);
  }
}

export async function updateSchoolSettingsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await updateSchoolSettings(req.user!.id, req.body);
    await recordAuditLog({
      req,
      action: "ADMIN_UPDATE_SETTINGS",
      entityType: "school_settings",
      entityId: "default",
      metadata: {
        schoolName: updated.schoolName,
        academicYear: updated.academicYear,
        defaultRadiusMeters: updated.defaultRadiusMeters,
      },
    });
    sendSuccess(res, updated, {
      message: "Pengaturan sekolah berhasil disimpan.",
    });
  } catch (err) {
    next(err);
  }
}
