import { z } from "zod";

export const createTaskSchema = z.object({
  classId: z.string().uuid("Kelas wajib dipilih."),
  subjectId: z.string().uuid("Mata pelajaran wajib dipilih."),
  title: z.string().trim().min(3, "Judul tugas minimal 3 karakter.").max(140),
  description: z
    .string()
    .trim()
    .min(5, "Instruksi atau soal tugas minimal 5 karakter.")
    .max(4000),
  answerKey: z.string().trim().max(4000).optional().default(""),
  dueDate: z
    .string()
    .trim()
    .min(10, "Tenggat waktu wajib diisi."),
  maxScore: z.coerce.number().int().min(10).max(100).default(100),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  description: z.string().trim().min(5).max(4000).optional(),
  answerKey: z.string().trim().max(4000).optional(),
  dueDate: z.string().trim().min(10).optional(),
  maxScore: z.coerce.number().int().min(10).max(100).optional(),
  status: z.enum(["aktif", "ditutup"]).optional(),
});

export const gradeSubmissionSchema = z.object({
  score: z.coerce.number().min(0).max(100),
  teacherFeedback: z.string().trim().max(2000).optional().default(""),
  gradingMode: z.enum(["ai", "manual"]).optional().default("manual"),
  shareToStudent: z.boolean().optional().default(false),
});

export const shareSubmissionSchema = z.object({
  share: z.boolean().default(true),
});

export const submitSiswaTaskSchema = z.object({
  answerText: z.string().trim().max(6000).optional().default(""),
  attachmentUrl: z
    .string()
    .trim()
    .max(700_000, "Ukuran foto tugas terlalu besar (maksimal ~500 KB).")
    .optional()
    .default("")
    .refine(
      (val) =>
        !val ||
        /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) ||
        /^https?:\/\//i.test(val),
      "Lampiran harus berupa foto dari galeri HP (JPG/PNG/WebP) atau tautan yang valid.",
    ),
  notes: z.string().trim().max(500).optional().default(""),
}).refine(
  (v) => v.answerText.length >= 3 || v.attachmentUrl.length >= 5,
  {
    message:
      "Isi jawaban teks minimal 3 karakter atau lampirkan foto tugas dari galeri.",
    path: ["answerText"],
  },
);

export const taskIdParamSchema = z.object({
  id: z.string().uuid("ID tugas tidak valid."),
});

export const taskStudentParamSchema = z.object({
  id: z.string().uuid("ID tugas tidak valid."),
  studentId: z.string().uuid("ID siswa tidak valid."),
});
