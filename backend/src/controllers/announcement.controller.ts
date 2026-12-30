import type { NextFunction, Request, Response } from "express";
import {
  createSchoolAnnouncement,
  deleteSchoolAnnouncement,
  listAdminAnnouncements,
  listGuruAnnouncements,
  listSiswaAnnouncements,
} from "../services/announcement.service.js";
import { badRequest } from "../utils/app-error.js";
import { sendSuccess } from "../utils/response.js";

export async function listAdminAnnouncementsController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const items = await listAdminAnnouncements();
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function listGuruAnnouncementsController(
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
    const items = await listGuruAnnouncements(teacherId, req.user!.id);
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function listSiswaAnnouncementsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const classId = req.user?.studentClassId;
    if (!classId) {
      next(badRequest("Data kelas siswa tidak ditemukan."));
      return;
    }
    const items = await listSiswaAnnouncements(classId);
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function createAnnouncementController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const role = req.user!.role === "guru" ? "guru" : "admin";
    const created = await createSchoolAnnouncement({
      actorProfileId: req.user!.id,
      actorName: req.user!.name,
      actorRole: role,
      teacherId: req.user!.teacherId,
      ...req.body,
    });
    sendSuccess(res, created, {
      statusCode: 201,
      message: `Pengumuman berhasil dipublikasikan ke ${created.studentRecipientCount} siswa${created.waSentCount > 0 ? ` dan ${created.waSentCount} WhatsApp orang tua` : ""}.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteAnnouncementController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const role = req.user!.role === "guru" ? "guru" : "admin";
    const result = await deleteSchoolAnnouncement(
      req.params.id as string,
      req.user!.id,
      role,
    );
    sendSuccess(res, result, { message: "Pengumuman berhasil dihapus." });
  } catch (err) {
    next(err);
  }
}
