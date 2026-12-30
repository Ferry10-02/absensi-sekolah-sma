import { z } from "zod";
import { isoDateSchema, paginationQuerySchema } from "./common.validator.js";
import { attendanceStatusEnum } from "./session.validator.js";

export const updateGuruProfileSchema = z.object({
  name: z.string().trim().min(3, "Nama minimal 3 karakter.").optional(),
  title: z.string().trim().min(2, "Jabatan minimal 2 karakter.").optional(),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(250).optional(),
  bio: z.string().trim().max(300).optional(),
  sessionReminderEnabled: z.boolean().optional(),
  emailDigestEnabled: z.boolean().optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(600_000, "Ukuran foto profil terlalu besar.")
    .refine(
      (val) =>
        val === "" ||
        /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) ||
        /^https?:\/\//i.test(val),
      "Foto profil harus berupa gambar JPG/PNG/WebP atau URL valid.",
    )
    .optional(),
});

export const guruAttendanceQuerySchema = paginationQuerySchema.extend({
  startDate: isoDateSchema.optional(),
  endDate: isoDateSchema.optional(),
  classId: z.string().trim().optional(),
  subjectId: z.string().trim().optional(),
  status: z
    .union([z.literal("ALL"), attendanceStatusEnum])
    .optional()
    .default("ALL"),
});

export const guruReportQuerySchema = z.object({
  period: z
    .enum(["harian", "mingguan", "bulanan", "semester", "kustom"])
    .optional()
    .default("bulanan"),
  date: isoDateSchema.optional(),
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "Format bulan harus YYYY-MM.")
    .optional(),
  startDate: isoDateSchema.optional(),
  endDate: isoDateSchema.optional(),
  classId: z.string().trim().optional().default("ALL"),
  subjectId: z.string().trim().optional().default("ALL"),
});

export const siswaCheckInSchema = z.object({
  sessionId: z.string().uuid("sessionId harus berformat UUID."),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  accuracyMeters: z.coerce.number().min(0).max(5000).optional(),
  faceVerified: z.boolean().optional().default(false),
  faceConfidence: z.coerce.number().min(0).max(1).optional(),
  livenessPassed: z.boolean().optional().default(false),
  faceDescriptor: z
    .array(z.coerce.number().finite())
    .min(6, "Fitur wajah tidak lengkap.")
    .max(512, "Fitur wajah melebihi batas maksimum 512 dimensi.")
    .optional(),
});
