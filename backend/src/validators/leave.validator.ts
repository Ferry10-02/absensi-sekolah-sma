import { z } from "zod";
import { isoDateSchema, paginationQuerySchema } from "./common.validator.js";

export const adminSessionsQuerySchema = paginationQuerySchema.extend({
  date: isoDateSchema.optional(),
  startDate: isoDateSchema.optional(),
  endDate: isoDateSchema.optional(),
  classId: z.string().optional(),
  teacherId: z.string().optional(),
  subjectId: z.string().optional(),
  status: z
    .enum(["ALL", "belum_dimulai", "berlangsung", "selesai"])
    .optional()
    .default("ALL"),
});

export const adminAttendanceQuerySchema = paginationQuerySchema.extend({
  startDate: isoDateSchema.optional(),
  endDate: isoDateSchema.optional(),
  classId: z.string().optional(),
  subjectId: z.string().optional(),
  status: z
    .enum(["ALL", "hadir", "terlambat", "izin", "sakit", "tidak_hadir"])
    .optional()
    .default("ALL"),
});

export const adminReportQuerySchema = z.object({
  period: z
    .enum(["harian", "mingguan", "bulanan", "semester", "kustom"])
    .optional()
    .default("bulanan"),
  startDate: isoDateSchema.optional(),
  endDate: isoDateSchema.optional(),
  classId: z.string().optional(),
  subjectId: z.string().optional(),
});

export const updateSchoolSettingsSchema = z.object({
  schoolName: z.string().trim().min(3, "Nama sekolah minimal 3 karakter.").max(120),
  schoolAddress: z.string().trim().min(5, "Alamat sekolah minimal 5 karakter.").max(300),
  schoolPhone: z.string().trim().max(40).optional().default(""),
  schoolWebsite: z.string().trim().max(120).optional().default(""),
  principalName: z.string().trim().min(3, "Nama kepala sekolah wajib diisi.").max(120),
  principalNip: z.string().trim().max(40).optional().default("-"),
  academicYear: z.string().trim().min(4, "Tahun ajaran wajib diisi.").max(30),
  semester: z.enum(["Ganjil", "Genap"]),
  schoolLat: z.coerce.number().min(-90).max(90),
  schoolLng: z.coerce.number().min(-180).max(180),
  defaultRadiusMeters: z.coerce.number().int().min(20).max(500),
  lateToleranceMinutes: z.coerce.number().int().min(1).max(120),
  parentNotifEnabled: z.boolean().optional(),
  parentNotifOnHadir: z.boolean().optional(),
  parentNotifOnTerlambat: z.boolean().optional(),
  parentNotifOnIzinSakit: z.boolean().optional(),
  parentNotifOnAlpa: z.boolean().optional(),
  parentNotifTemplate: z.string().trim().max(800).optional(),
  parentWhatsappWebhookUrl: z
    .string()
    .trim()
    .max(400)
    .optional()
    .default("")
    .refine(
      (val) => !val || /^https?:\/\//i.test(val),
      "URL Webhook WA Gateway harus diawali http:// atau https://",
    ),
  parentWhatsappWebhookToken: z.string().trim().max(300).optional().default(""),
});

export const parentNotifQuerySchema = z.object({
  status: z
    .enum([
      "ALL",
      "siap_kirim_wa",
      "terkirim_otomatis",
      "terkirim_manual",
      "gagal_gateway",
      "no_hp_kosong",
    ])
    .optional()
    .default("ALL"),
});

export const adminManualParentNotifSchema = z.object({
  studentId: z.string().uuid("Siswa wajib dipilih."),
  attendanceStatus: z.enum([
    "hadir",
    "terlambat",
    "izin",
    "sakit",
    "tidak_hadir",
  ]),
  subjectName: z.string().trim().max(120).optional().default("Presensi Sekolah"),
  date: isoDateSchema.optional(),
  notes: z.string().trim().max(300).optional().default(""),
  customMessage: z.string().trim().max(800).optional().default(""),
  parentName: z.string().trim().max(120).optional().default(""),
  parentPhone: z.string().trim().max(40).optional().default(""),
});

export const parentPortalLookupSchema = z.object({
  parentPhone: z
    .string()
    .trim()
    .min(8, "Masukkan nomor HP / WhatsApp orang tua minimal 8 digit.")
    .max(30),
  nis: z.string().trim().max(30).optional().default(""),
});

export const whatsappTestMessageSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(8, "Masukkan nomor WhatsApp tujuan minimal 8 digit.")
    .max(30),
  message: z.string().trim().max(600).optional().default(""),
});

export const createAnnouncementSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Judul pengumuman minimal 3 karakter.")
    .max(140),
  content: z
    .string()
    .trim()
    .min(5, "Isi pengumuman minimal 5 karakter.")
    .max(2000),
  priority: z.enum(["normal", "penting"]).optional().default("normal"),
  targetClassId: z.string().trim().nullable().optional().default(null),
  sendToStudents: z.boolean().optional().default(true),
  sendToParentsWa: z.boolean().optional().default(true),
});

export const createLeaveRequestSchema = z.object({
  type: z.enum(["izin", "sakit"]),
  date: isoDateSchema,
  reason: z
    .string()
    .trim()
    .min(5, "Alasan izin/sakit minimal 5 karakter.")
    .max(600, "Alasan maksimal 600 karakter."),
  attachmentUrl: z
    .string()
    .trim()
    .max(700_000, "Ukuran foto surat terlalu besar (maksimal ~500 KB).")
    .optional()
    .default("")
    .refine(
      (val) =>
        !val ||
        /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) ||
        /^https?:\/\//i.test(val),
      "Lampiran harus berupa foto dari galeri HP (JPG/PNG/WebP) atau tautan yang valid.",
    ),
});

export const leaveListQuerySchema = z.object({
  status: z
    .enum(["ALL", "menunggu", "disetujui", "ditolak"])
    .optional()
    .default("ALL"),
});

export const reviewLeaveRequestSchema = z.object({
  decision: z.enum(["disetujui", "ditolak"]),
  reviewNotes: z.string().trim().max(400).optional().default(""),
});
