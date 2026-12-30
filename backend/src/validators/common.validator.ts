import { z } from "zod";

export const uuidParamSchema = z.object({
  id: z.string().uuid("ID harus berformat UUID yang valid."),
});

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.");

export const hhmmTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format waktu harus HH:mm.");

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional().default(""),
});

export const dashboardRangeQuerySchema = z.object({
  range: z.enum(["7d", "30d", "custom"]).default("7d"),
  startDate: isoDateSchema.optional(),
  endDate: isoDateSchema.optional(),
});
