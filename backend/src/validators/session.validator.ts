import { z } from "zod";
import {
  hhmmTimeSchema,
  isoDateSchema,
  paginationQuerySchema,
} from "./common.validator.js";

export const attendanceStatusEnum = z.enum([
  "hadir",
  "terlambat",
  "izin",
  "sakit",
  "tidak_hadir",
]);

export const sessionStatusEnum = z.enum([
  "belum_dimulai",
  "berlangsung",
  "selesai",
]);

export const sessionListQuerySchema = paginationQuerySchema.extend({
  startDate: isoDateSchema.optional(),
  endDate: isoDateSchema.optional(),
  classId: z.string().trim().optional(),
  subjectId: z.string().trim().optional(),
  status: z
    .enum(["ALL", "belum_dimulai", "berlangsung", "selesai"])
    .optional()
    .default("ALL"),
});

export const createSessionSchema = z
  .object({
    scheduleId: z.string().uuid().nullable().optional(),
    classId: z.string().uuid("classId harus berformat UUID."),
    subjectId: z.string().uuid("subjectId harus berformat UUID."),
    date: isoDateSchema,
    startTime: hhmmTimeSchema,
    endTime: hhmmTimeSchema,
    room: z.string().trim().max(80).optional().default(""),
    durationMinutes: z.coerce.number().int().min(10).max(240).default(90),
    radiusMeters: z.coerce.number().int().min(20).max(500).default(100),
    schoolLat: z.coerce.number().min(-90).max(90).optional(),
    schoolLng: z.coerce.number().min(-180).max(180).optional(),
    notes: z.string().trim().max(300).optional().default(""),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: "Jam selesai harus lebih besar dari jam mulai.",
    path: ["endTime"],
  });

export const startSessionSchema = z
  .object({
    schoolLat: z.coerce.number().min(-90).max(90).optional(),
    schoolLng: z.coerce.number().min(-180).max(180).optional(),
    radiusMeters: z.coerce.number().int().min(20).max(500).optional(),
  })
  .optional()
  .default({});

export const saveAttendanceSchema = z.object({
  records: z
    .array(
      z.object({
        studentId: z.string().uuid("studentId harus berformat UUID."),
        status: attendanceStatusEnum,
        notes: z.string().trim().max(200).optional().default(""),
      }),
    )
    .min(1, "Minimal satu data presensi siswa wajib dikirim.")
    .refine(
      (records) => {
        const ids = new Set(records.map((r) => r.studentId));
        return ids.size === records.length;
      },
      { message: "Terdapat duplikasi studentId dalam satu permintaan simpan." },
    ),
});
