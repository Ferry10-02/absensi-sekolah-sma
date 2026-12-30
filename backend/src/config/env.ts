import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGINS: z
    .string()
    .default(
      "http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173",
    ),
  SUPABASE_URL: z.string().default(""),
  // Mendukung format key Supabase baru (PUBLISHABLE / SECRET) maupun legacy (ANON / SERVICE_ROLE)
  SUPABASE_PUBLISHABLE_KEY: z.string().default(""),
  SUPABASE_SECRET_KEY: z.string().default(""),
  SUPABASE_ANON_KEY: z.string().default(""),
  SUPABASE_SERVICE_ROLE_KEY: z.string().default(""),
  SUPABASE_JWKS_URL: z.string().default(""),
  AUTH_COOKIE_NAME: z.string().default("sipsi_access_token"),
  AUTH_COOKIE_SECURE: z
    .string()
    .default("false")
    .transform((val) => val.toLowerCase() === "true"),
  SCHOOL_LATITUDE: z.coerce.number().default(-5.9707907),
  SCHOOL_LONGITUDE: z.coerce.number().default(106.093545),
  DEFAULT_ATTENDANCE_RADIUS_METERS: z.coerce
    .number()
    .int()
    .min(20)
    .max(500)
    .default(100),
  LATE_TOLERANCE_MINUTES: z.coerce.number().int().min(0).max(120).default(10),
  GEMINI_API_KEY: z.string().default(""),
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error(
    "[SIPSI Backend] Konfigurasi environment tidak valid:",
    parsed.error.flatten().fieldErrors,
  );
  throw new Error("Environment configuration invalid.");
}

const resolvedPublishableKey = (
  parsed.data.SUPABASE_PUBLISHABLE_KEY || parsed.data.SUPABASE_ANON_KEY
).trim();

const resolvedSecretKey = (
  parsed.data.SUPABASE_SECRET_KEY || parsed.data.SUPABASE_SERVICE_ROLE_KEY
).trim();

const resolvedUrl = parsed.data.SUPABASE_URL.trim().replace(/\/+$/, "");

const resolvedJwksUrl = (
  parsed.data.SUPABASE_JWKS_URL ||
  (resolvedUrl ? `${resolvedUrl}/auth/v1/.well-known/jwks.json` : "")
).trim();

export const env = {
  ...parsed.data,
  SUPABASE_URL: resolvedUrl,
  SUPABASE_PUBLISHABLE_KEY: resolvedPublishableKey,
  SUPABASE_SECRET_KEY: resolvedSecretKey,
  SUPABASE_JWKS_URL: resolvedJwksUrl,
  corsOriginList: parsed.data.CORS_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
};

export function isSupabaseConfigured(): boolean {
  const urlOk =
    env.SUPABASE_URL.startsWith("https://") &&
    !env.SUPABASE_URL.includes("YOUR_PROJECT_REF");
  const pubOk =
    env.SUPABASE_PUBLISHABLE_KEY.length > 20 &&
    !env.SUPABASE_PUBLISHABLE_KEY.includes("YOUR_SUPABASE");
  const secretOk =
    env.SUPABASE_SECRET_KEY.length > 20 &&
    !env.SUPABASE_SECRET_KEY.includes("YOUR_SUPABASE");
  return urlOk && pubOk && secretOk;
}
