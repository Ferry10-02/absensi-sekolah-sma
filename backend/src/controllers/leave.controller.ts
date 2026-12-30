import type { NextFunction, Request, Response } from "express";
import {
  listAdminLeaveRequests,
  listGuruLeaveRequests,
  listSiswaLeaveRequests,
  reviewAdminLeaveRequest,
  reviewGuruLeaveRequest,
  submitSiswaLeaveRequest,
  type LeaveRequestStatus,
} from "../services/leave.service.js";
import { badRequest } from "../utils/app-error.js";
import { sendSuccess } from "../utils/response.js";

export async function listSiswaLeaveRequestsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const studentId = req.user?.studentId;
    if (!studentId) {
      next(badRequest("Data profil siswa tidak ditemukan."));
      return;
    }
    const items = await listSiswaLeaveRequests(studentId);
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function submitSiswaLeaveRequestController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const studentId = req.user?.studentId;
    const classId = req.user?.studentClassId;
    if (!studentId || !classId) {
      next(badRequest("Data kelas atau profil siswa tidak lengkap."));
      return;
    }
    const created = await submitSiswaLeaveRequest(
      studentId,
      req.user!.id,
      classId,
      req.body,
    );
    sendSuccess(res, created, {
      statusCode: 201,
      message: "Pengajuan izin/sakit berhasil dikirim dan menunggu persetujuan guru.",
    });
  } catch (err) {
    next(err);
  }
}

export async function listGuruLeaveRequestsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const teacherId = req.user?.teacherId;
    if (!teacherId) {
      next(badRequest("Data profil guru tidak ditemukan."));
      return;
    }
    const status = ((req.query.status as string) || "ALL") as
      | "ALL"
      | LeaveRequestStatus;
    const items = await listGuruLeaveRequests(teacherId, status);
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function reviewGuruLeaveRequestController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const teacherId = req.user?.teacherId;
    if (!teacherId) {
      next(badRequest("Data profil guru tidak ditemukan."));
      return;
    }
    const updated = await reviewGuruLeaveRequest(
      teacherId,
      req.user!.id,
      req.user!.name,
      req.params.id as string,
      req.body,
    );
    sendSuccess(res, updated, {
      message:
        updated.status === "disetujui"
          ? "Pengajuan berhasil disetujui dan notifikasi dikirim ke siswa."
          : "Pengajuan ditolak dan notifikasi dikirim ke siswa.",
    });
  } catch (err) {
    next(err);
  }
}

export async function listAdminLeaveRequestsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = ((req.query.status as string) || "ALL") as
      | "ALL"
      | LeaveRequestStatus;
    const items = await listAdminLeaveRequests(status);
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function reviewAdminLeaveRequestController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await reviewAdminLeaveRequest(
      req.user!.id,
      req.user!.name,
      req.params.id as string,
      req.body,
    );
    sendSuccess(res, updated, {
      message:
        updated.status === "disetujui"
          ? "Pengajuan berhasil disetujui dan notifikasi dikirim ke siswa."
          : "Pengajuan ditolak dan notifikasi dikirim ke siswa.",
    });
  } catch (err) {
    next(err);
  }
}
