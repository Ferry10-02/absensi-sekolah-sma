import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../utils/app-error.js";
import { env, isSupabaseConfigured } from "./env.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnySupabaseClient = SupabaseClient<any, "public", any>;

let adminClient: AnySupabaseClient | null = null;
let authClient: AnySupabaseClient | null = null;

/**
 * Mengembalikan Supabase Admin Client (menggunakan SUPABASE_SECRET_KEY / SERVICE_ROLE_KEY).
 * HANYA boleh digunakan di sisi server backend, tidak pernah dikirim ke browser/mobile.
 */
export function getSupabaseAdmin(): AnySupabaseClient {
  if (adminClient) return adminClient;

  if (!isSupabaseConfigured()) {
    throw new AppError(
      503,
      "SUPABASE_NOT_CONFIGURED",
      "Koneksi Supabase belum dikonfigurasi pada server (.env). Isi SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, dan SUPABASE_SECRET_KEY.",
    );
  }

  adminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return adminClient;
}

/**
 * Mengembalikan Supabase Auth Client (menggunakan SUPABASE_PUBLISHABLE_KEY / ANON_KEY)
 * khusus untuk autentikasi signInWithPassword agar sesi admin server tetap bersih.
 */
export function getSupabaseAuthClient(): AnySupabaseClient {
  if (authClient) return authClient;

  if (!isSupabaseConfigured()) {
    throw new AppError(
      503,
      "SUPABASE_NOT_CONFIGURED",
      "Layanan autentikasi Supabase belum dikonfigurasi pada server (.env).",
    );
  }

  authClient = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return authClient;
}

/**
 * Helper khusus pengujian otomatis (Vitest) untuk menyuntikkan mock Supabase client.
 */
export function setSupabaseClientsForTesting(clients: {
  admin?: AnySupabaseClient | null;
  auth?: AnySupabaseClient | null;
}): void {
  if (clients.admin !== undefined) adminClient = clients.admin;
  if (clients.auth !== undefined) authClient = clients.auth;
}
