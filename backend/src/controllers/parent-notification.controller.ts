import type { NextFunction, Request, Response } from "express";
import {
  dispatchParentAttendanceNotification,
  getParentPortalFeed,
  listAdminParentNotifications,
  listGuruParentNotifications,
  listProfileNotifications,
  markAllProfileNotificationsRead,
  markParentNotificationSent,
  normalizeIndoWhatsappPhone,
  type ParentNotificationDeliveryStatus,
} from "../services/parent-notification.service.js";
import {
  connectWhatsAppBot,
  disconnectWhatsAppBot,
  getWhatsAppBotStatus,
  sendWhatsAppBotMessage,
} from "../services/whatsapp-bot.service.js";
import type { AttendanceStatus } from "../types/api.js";
import { badRequest } from "../utils/app-error.js";
import { getLocalIsoDate } from "../utils/date.js";
import { sendSuccess } from "../utils/response.js";

export async function listAdminParentNotificationsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = ((req.query.status as string) || "ALL") as
      | "ALL"
      | ParentNotificationDeliveryStatus;
    const items = await listAdminParentNotifications(status);
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function sendManualAdminParentNotificationController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = req.body as {
      studentId: string;
      attendanceStatus: AttendanceStatus;
      subjectName?: string;
      date?: string;
      notes?: string;
      customMessage?: string;
      parentName?: string;
      parentPhone?: string;
    };
    const item = await dispatchParentAttendanceNotification({
      actorProfileId: req.user!.id,
      actorRole: "admin",
      studentId: body.studentId,
      attendanceStatus: body.attendanceStatus,
      subjectName: body.subjectName || "Presensi Sekolah",
      date: body.date || getLocalIsoDate(),
      notes: body.notes ?? "",
      customMessage: body.customMessage ?? "",
      overrideParentName: body.parentName,
      overrideParentPhone: body.parentPhone,
      triggerSource: "manual_admin",
      forceBypassSettings: true,
    });
    sendSuccess(res, item, {
      statusCode: 201,
      message:
        item?.deliveryStatus === "terkirim_otomatis"
          ? "Notifikasi orang tua berhasil dikirim otomatis melalui WhatsApp Gateway."
          : "Notifikasi orang tua berhasil dibuat dan siap dikirim via WhatsApp.",
    });
  } catch (err) {
    next(err);
  }
}

export async function listGuruParentNotificationsController(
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
      | ParentNotificationDeliveryStatus;
    const items = await listGuruParentNotifications(teacherId, status);
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
}

export async function markParentNotificationSentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const updated = await markParentNotificationSent(req.params.id as string);
    sendSuccess(res, updated, {
      message: "Status notifikasi orang tua ditandai sudah dikirim.",
    });
  } catch (err) {
    next(err);
  }
}

export async function listMyNotificationsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const bundle = await listProfileNotifications(req.user!.id);
    sendSuccess(res, bundle);
  } catch (err) {
    next(err);
  }
}

export async function markAllMyNotificationsReadController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await markAllProfileNotificationsRead(req.user!.id);
    sendSuccess(res, result, { message: "Semua notifikasi ditandai dibaca." });
  } catch (err) {
    next(err);
  }
}

export async function parentPortalLookupController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { parentPhone, nis } = req.body as {
      parentPhone: string;
      nis?: string;
    };
    const data = await getParentPortalFeed({ parentPhone, nis });
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function getWhatsAppStatusController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    sendSuccess(res, getWhatsAppBotStatus());
  } catch (err) {
    next(err);
  }
}

export async function connectWhatsAppController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = await connectWhatsAppBot();
    sendSuccess(res, status, {
      message: "Koneksi WhatsApp Sekolah dimulai. Tunggu QR muncul lalu pindai dengan WhatsApp HP.",
    });
  } catch (err) {
    next(err);
  }
}

export async function disconnectWhatsAppController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const status = await disconnectWhatsAppBot();
    sendSuccess(res, status, {
      message: "Koneksi WhatsApp Sekolah telah diputus.",
    });
  } catch (err) {
    next(err);
  }
}

export async function sendWhatsAppTestController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { phone, message } = req.body as { phone: string; message?: string };
    const normalized = normalizeIndoWhatsappPhone(phone);
    if (!normalized) {
      next(badRequest("Format nomor WhatsApp tidak valid (contoh: 0812xxxxxxxx)."));
      return;
    }
    const text =
      message?.trim() ||
      "Halo! Ini adalah pesan uji otomatis dari *SIPSI Absensi SMAN 1 Bojonegara*. Koneksi WhatsApp notifikasi orang tua sudah aktif.";
    const result = await sendWhatsAppBotMessage(normalized, text);
    if (!result.ok) {
      next(badRequest(result.detail));
      return;
    }
    sendSuccess(res, { sent: true, phone: normalized, detail: result.detail }, {
      message: result.detail,
    });
  } catch (err) {
    next(err);
  }
}
