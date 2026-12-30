import { env, isSupabaseConfigured } from "../config/env.js";
import { getSupabaseAdmin } from "../config/supabase.js";

const EXPECTED_TABLES = [
  "profiles",
  "teachers",
  "classes",
  "students",
  "class_enrollments",
  "subjects",
  "teacher_assignments",
  "schedules",
  "attendance_sessions",
  "attendance_records",
  "notifications",
  "audit_logs",
] as const;

async function main() {
  console.log("=== UJI KONEKSI LIVE SUPABASE — SIPSI BACKEND ===");
  console.log("SUPABASE_URL:", env.SUPABASE_URL || "(belum diisi)");
  console.log("SUPABASE_JWKS_URL:", env.SUPABASE_JWKS_URL || "(belum diisi)");
  console.log("Konfigurasi .env lengkap:", isSupabaseConfigured());

  if (!isSupabaseConfigured()) {
    console.error(
      "ERROR: Lengkapi SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, dan SUPABASE_SECRET_KEY di backend/.env",
    );
    process.exit(1);
  }

  // 1. Uji JWKS endpoint
  try {
    const jwksRes = await fetch(env.SUPABASE_JWKS_URL);
    const jwksBody = (await jwksRes.json().catch(() => ({}))) as {
      keys?: unknown[];
    };
    console.log(
      `[JWKS] HTTP ${jwksRes.status} — jumlah kunci publik: ${Array.isArray(jwksBody.keys) ? jwksBody.keys.length : 0}`,
    );
  } catch (err) {
    console.error(
      "[JWKS] Gagal mengakses JWKS:",
      err instanceof Error ? err.message : err,
    );
  }

  // 2. Uji Supabase Auth Admin (memvalidasi SUPABASE_SECRET_KEY)
  const supabase = getSupabaseAdmin();
  const { data: usersData, error: usersErr } =
    await supabase.auth.admin.listUsers({ page: 1, perPage: 10 });

  if (usersErr) {
    console.error("[AUTH ADMIN] GAGAL:", usersErr.message);
  } else {
    console.log(
      `[AUTH ADMIN] TERHUBUNG — jumlah user Auth saat ini: ${usersData.users.length}`,
    );
    if (usersData.users.length > 0) {
      console.log(
        "  Email terdaftar:",
        usersData.users.map((u) => u.email).join(", "),
      );
    }
  }

  // 3. Cek ketersediaan setiap tabel SIPSI (gunakan GET select limit 1 agar PGRST205 terdeteksi akurat)
  let readyTables = 0;
  const missingTables: string[] = [];

  for (const table of EXPECTED_TABLES) {
    const { data, error } = await supabase.from(table).select("id").limit(1);

    if (error) {
      missingTables.push(`${table} (${error.code ?? error.message})`);
    } else {
      readyTables += 1;
      console.log(
        `  [TABEL OK] public.${table} — sampel terbaca: ${data?.length ?? 0}`,
      );
    }
  }

  console.log(
    `\nRingkasan Tabel: ${readyTables}/${EXPECTED_TABLES.length} tabel SIPSI tersedia.`,
  );
  if (missingTables.length > 0) {
    console.log("Tabel belum tersedia (silakan jalankan SQL migrasi di Supabase SQL Editor):");
    for (const m of missingTables) {
      console.log("  -", m);
    }
  }
}

main().catch((err) => {
  console.error("Fatal error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
