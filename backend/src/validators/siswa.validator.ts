import { z } from "zod";
import { isoDateSchema, paginationQuerySchema } from "./common.validator.js";
import { siswaCheckInSchema } from "./guru.validator.js";
import { attendanceStatusEnum } from "./session.validator.js";

export { siswaCheckInSchema };

export const siswaScheduleQuerySchema = z.object({
  day: z
    .enum(["ALL", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"])
    .optional()
    .default("ALL"),
});

export const siswaHistoryQuerySchema = paginationQuerySchema.extend({
  period: z
    .enum(["all", "harian", "mingguan", "bulanan", "kustom"])
    .optional()
    .default("all"),
  startDate: isoDateSchema.optional(),
  endDate: isoDateSchema.optional(),
  status: z
    .union([z.literal("ALL"), attendanceStatusEnum])
    .optional()
    .default("ALL"),
});

/**
 * Siswa HANYA diizinkan memperbarui informasi kontak/pribadi yang aman.
 * Mode .strict() menolak field administratif seperti role, classId, nis, nisn, email, atau fullName.
 */
export const siswaUpdateProfileSchema = z
  .object({
    phone: z
      .string()
      .trim()
      .max(30, "Nomor telepon maksimal 30 karakter.")
      .optional(),
    address: z
      .string()
      .trim()
      .max(250, "Alamat maksimal 250 karakter.")
      .optional(),
    parentName: z
      .string()
      .trim()
      .max(120, "Nama orang tua/wali maksimal 120 karakter.")
      .optional(),
    parentPhone: z
      .string()
      .trim()
      .max(30, "Nomor telepon orang tua maksimal 30 karakter.")
      .optional(),
    avatarUrl: z
      .string()
      .trim()
      .max(600_000, "Ukuran foto profil terlalu besar (maksimal ~450 KB).")
      .refine(
        (val) =>
          val === "" ||
          /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) ||
          /^https?:\/\//i.test(val),
        "Foto profil harus berupa gambar dari galeri (JPG/PNG/WebP) atau URL valid.",
      )
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.phone !== undefined ||
      data.address !== undefined ||
      data.parentName !== undefined ||
      data.parentPhone !== undefined ||
      data.avatarUrl !== undefined,
    { message: "Minimal satu kolom profil yang diizinkan harus diisi." },
  );

export const siswaNotificationParamSchema = z.object({
  id: z.string().uuid("ID notifikasi tidak valid."),
});

export const siswaFaceEnrollSchema = z.object({
  descriptor: z
    .array(z.coerce.number().finite())
    .min(6, "Template fitur wajah tidak lengkap.")
    .max(512, "Template fitur wajah melebihi batas maksimum 512 dimensi."),
  livenessPassed: z.literal(true, {
    message: "Pemeriksaan liveness wajah wajib lulus saat pendaftaran.",
  }),
  qualityScore: z.coerce.number().min(0.5).max(1).optional().default(0.9),
});
