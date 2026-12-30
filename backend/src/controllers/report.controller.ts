import type { NextFunction, Request, Response } from "express";
import { buildGuruReport } from "../services/report.service.js";
import { unauthorized } from "../utils/app-error.js";
import { getLocalIsoDate } from "../utils/date.js";
import { sendSuccess } from "../utils/response.js";

function requireTeacherId(req: Request): string {
  if (!req.user?.teacherId) {
    throw unauthorized("Konteks akun guru tidak ditemukan.");
  }
  return req.user.teacherId;
}

export async function dailyReportController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const teacherId = requireTeacherId(req);
    const q = req.query as Record<string, string | undefined>;
    const date = q.date || getLocalIsoDate();
    const data = await buildGuruReport(teacherId, {
      period: "harian",
      date,
      classId: q.classId,
      subjectId: q.subjectId,
    });
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function monthlyReportController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const teacherId = requireTeacherId(req);
    const q = req.query as Record<string, string | undefined>;
    const today = getLocalIsoDate();
    const month = q.month || today.slice(0, 7);
    const data = await buildGuruReport(teacherId, {
      period: "bulanan",
      month,
      classId: q.classId,
      subjectId: q.subjectId,
    });
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function summaryReportController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const teacherId = requireTeacherId(req);
    const q = req.query as unknown as {
      period?: "harian" | "mingguan" | "bulanan" | "semester" | "kustom";
      date?: string;
      month?: string;
      startDate?: string;
      endDate?: string;
      classId?: string;
      subjectId?: string;
    };
    const data = await buildGuruReport(teacherId, q);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}
