import { z } from "zod";
import { hhmmTimeSchema, paginationQuerySchema } from "./common.validator.js";

const optionalUuidSchema = z
  .union([z.string().uuid(), z.literal(""), z.null()])
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null));

export const adminTeachersQuerySchema = paginationQuerySchema.extend({
  status: z.enum(["ALL", "aktif", "nonaktif"]).optional().default("ALL"),
});

export const createTeacherSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email guru tidak valid."),
  password: z
    .string()
    .min(8, "Kata sandi awal minimal 8 karakter.")
    .regex(/[A-Za-z]/, "Kata sandi awal wajib mengandung huruf.")
    .regex(/[0-9]/, "Kata sandi awal wajib mengandung angka."),
  fullName: z.string().trim().min(3, "Nama lengkap minimal 3 karakter."),
  nip: z.string().trim().min(5, "NIP wajib diisi."),
  nuptk: z.string().trim().optional().default(""),
  title: z.string().trim().optional().default("Guru Mata Pelajaran"),
  department: z.string().trim().optional().default("Umum"),
  phone: z.string().trim().optional().default(""),
  address: z.string().trim().optional().default(""),
  bio: z.string().trim().max(300).optional().default(""),
  joinYear: z.coerce.number().int().min(1980).max(2100).optional(),
  assignClassId: optionalUuidSchema,
  assignSubjectId: optionalUuidSchema,
});

export const updateTeacherSchema = z.object({
  fullName: z.string().trim().min(3).optional(),
  nip: z.string().trim().min(5).optional(),
  nuptk: z.string().trim().optional(),
  title: z.string().trim().min(2).optional(),
  department: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  bio: z.string().trim().max(300).optional(),
  status: z.enum(["aktif", "nonaktif"]).optional(),
});

export const adminStudentsQuerySchema = paginationQuerySchema.extend({
  classId: z.string().trim().optional(),
  grade: z.enum(["ALL", "X", "XI", "XII"]).optional().default("ALL"),
});

export const createStudentSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email siswa tidak valid."),
  password: z
    .string()
    .min(8, "Kata sandi awal minimal 8 karakter.")
    .regex(/[A-Za-z]/, "Kata sandi awal wajib mengandung huruf.")
    .regex(/[0-9]/, "Kata sandi awal wajib mengandung angka."),
  fullName: z.string().trim().min(3, "Nama lengkap siswa minimal 3 karakter."),
  nis: z.string().trim().min(4, "NIS minimal 4 karakter."),
  nisn: z.string().trim().min(5, "NISN minimal 5 karakter."),
  gender: z.enum(["L", "P"]),
  classId: z.string().uuid("Kelas siswa wajib dipilih."),
  phone: z.string().trim().optional().default(""),
  address: z.string().trim().optional().default(""),
  parentName: z.string().trim().optional().default(""),
  parentPhone: z.string().trim().optional().default(""),
});

export const updateStudentSchema = z.object({
  fullName: z.string().trim().min(3).optional(),
  nis: z.string().trim().min(4).optional(),
  nisn: z.string().trim().min(5).optional(),
  gender: z.enum(["L", "P"]).optional(),
  classId: z.string().uuid().optional(),
  phone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  parentName: z.string().trim().optional(),
  parentPhone: z.string().trim().optional(),
  isActive: z.boolean().optional(),
});

export const adminClassesQuerySchema = paginationQuerySchema.extend({
  grade: z.enum(["ALL", "X", "XI", "XII"]).optional().default("ALL"),
  academicYear: z.string().trim().optional(),
});

export const createClassSchema = z.object({
  code: z.string().trim().min(2, "Kode kelas minimal 2 karakter.").max(32),
  name: z.string().trim().min(2, "Nama kelas minimal 2 karakter.").max(64),
  grade: z.enum(["X", "XI", "XII"]),
  major: z.string().trim().min(1, "Jurusan wajib diisi.").max(48).default("MIPA"),
  room: z.string().trim().max(48).optional().default(""),
  academicYear: z.string().trim().min(4).max(20).default("2026/2027"),
  homeroomTeacherId: optionalUuidSchema,
  assignTeacherId: optionalUuidSchema,
  assignSubjectId: optionalUuidSchema,
});

export const updateClassSchema = z.object({
  code: z.string().trim().min(2).max(32).optional(),
  name: z.string().trim().min(2).max(64).optional(),
  grade: z.enum(["X", "XI", "XII"]).optional(),
  major: z.string().trim().min(1).max(48).optional(),
  room: z.string().trim().max(48).optional(),
  academicYear: z.string().trim().min(4).max(20).optional(),
  homeroomTeacherId: optionalUuidSchema,
  isActive: z.boolean().optional(),
});

export const adminSubjectsQuerySchema = paginationQuerySchema.extend({
  category: z
    .enum(["ALL", "Wajib", "Peminatan", "Muatan Lokal"])
    .optional()
    .default("ALL"),
});

export const createSubjectSchema = z.object({
  code: z.string().trim().min(2, "Kode mapel minimal 2 karakter.").max(24),
  name: z.string().trim().min(2, "Nama mapel minimal 2 karakter.").max(100),
  category: z.enum(["Wajib", "Peminatan", "Muatan Lokal"]).default("Wajib"),
  hoursPerWeek: z.coerce.number().int().min(1).max(24).default(2),
  kkm: z.coerce.number().int().min(50).max(100).default(75),
  semester: z.string().trim().max(40).optional().default("Ganjil 2026/2027"),
  description: z.string().trim().max(300).optional().default(""),
  assignTeacherId: optionalUuidSchema,
  assignClassId: optionalUuidSchema,
});

export const updateSubjectSchema = z.object({
  code: z.string().trim().min(2).max(24).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  category: z.enum(["Wajib", "Peminatan", "Muatan Lokal"]).optional(),
  hoursPerWeek: z.coerce.number().int().min(1).max(24).optional(),
  kkm: z.coerce.number().int().min(50).max(100).optional(),
  semester: z.string().trim().max(40).optional(),
  description: z.string().trim().max(300).optional(),
  isActive: z.boolean().optional(),
});

export const adminSchedulesQuerySchema = paginationQuerySchema.extend({
  dayName: z
    .enum(["ALL", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"])
    .optional()
    .default("ALL"),
  classId: z.string().trim().optional(),
  teacherId: z.string().trim().optional(),
});

export const createScheduleSchema = z
  .object({
    teacherId: z.string().uuid("Guru pengampu wajib dipilih."),
    classId: z.string().uuid("Kelas wajib dipilih."),
    subjectId: z.string().uuid("Mata pelajaran wajib dipilih."),
    dayName: z.enum(["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"]),
    startTime: hhmmTimeSchema,
    endTime: hhmmTimeSchema,
    room: z.string().trim().max(48).optional().default(""),
  })
  .refine((v) => v.endTime > v.startTime, {
    message: "Jam selesai harus lebih besar dari jam mulai.",
    path: ["endTime"],
  });

export const updateScheduleSchema = z
  .object({
    teacherId: z.string().uuid().optional(),
    classId: z.string().uuid().optional(),
    subjectId: z.string().uuid().optional(),
    dayName: z
      .enum(["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"])
      .optional(),
    startTime: hhmmTimeSchema.optional(),
    endTime: hhmmTimeSchema.optional(),
    room: z.string().trim().max(48).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (v) =>
      !v.startTime || !v.endTime || v.endTime > v.startTime,
    {
      message: "Jam selesai harus lebih besar dari jam mulai.",
      path: ["endTime"],
    },
  );

export const createAssignmentSchema = z.object({
  teacherId: z.string().uuid("Guru pengampu wajib dipilih."),
  classId: z.string().uuid("Kelas wajib dipilih."),
  subjectId: z.string().uuid("Mata pelajaran wajib dipilih."),
  academicYear: z.string().trim().min(4).max(20).optional().default("2026/2027"),
});

export const resetUserPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(8, "Kata sandi baru minimal 8 karakter.")
    .max(72, "Kata sandi maksimal 72 karakter.")
    .regex(/[A-Za-z]/, "Kata sandi wajib mengandung minimal satu huruf.")
    .regex(/[0-9]/, "Kata sandi wajib mengandung minimal satu angka."),
});

export const updateAdminProfileSchema = z.object({
  fullName: z.string().trim().min(3, "Nama lengkap minimal 3 karakter.").max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  address: z.string().trim().max(300).optional(),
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
