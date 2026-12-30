import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Format email tidak valid."),
  password: z.string().min(6, "Kata sandi minimal 6 karakter."),
  remember: z.boolean().optional().default(true),
});

export const changePasswordSchema = z.object({
  currentPassword: z
    .string()
    .min(6, "Kata sandi saat ini minimal 6 karakter."),
  newPassword: z
    .string()
    .min(8, "Kata sandi baru minimal 8 karakter.")
    .regex(/[A-Za-z]/, "Kata sandi baru wajib mengandung huruf.")
    .regex(/[0-9]/, "Kata sandi baru wajib mengandung angka."),
});

export const refreshTokenSchema = z.object({
  refreshToken: z
    .string()
    .trim()
    .min(8, "Refresh token tidak valid."),
});
