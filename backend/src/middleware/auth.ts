import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { getSupabaseAdmin } from "../config/supabase.js";
import type { AuthenticatedUser, UserRole } from "../types/auth.js";
import { forbidden, unauthorized } from "../utils/app-error.js";

const AUTH_CACHE_TTL_MS = 120_000;
const AUTH_CACHE_MAX_SIZE = 500;

interface AuthCacheEntry {
  user: AuthenticatedUser;
  expiresAt: number;
}

const authCache = new Map<string, AuthCacheEntry>();

function hashTokenKey(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function getJwtExpMs(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    ) as { exp?: number };
    return typeof payload.exp === "number" ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function invalidateAuthCacheByToken(token?: string | null): void {
  if (!token) return;
  authCache.delete(hashTokenKey(token));
}

export function primeAuthCache(token: string, user: AuthenticatedUser): void {
  if (!token) return;
  const cacheKey = hashTokenKey(token);
  const jwtExpMs = getJwtExpMs(token);
  const ttlExpiry = Date.now() + AUTH_CACHE_TTL_MS;
  const effectiveExpiry =
    jwtExpMs !== null ? Math.min(ttlExpiry, jwtExpMs - 5000) : ttlExpiry;
  if (effectiveExpiry > Date.now()) {
    if (authCache.size >= AUTH_CACHE_MAX_SIZE) {
      const oldestKey = authCache.keys().next().value;
      if (oldestKey) authCache.delete(oldestKey);
    }
    authCache.set(cacheKey, { user, expiresAt: effectiveExpiry });
  }
}

export function invalidateAuthCacheByProfileId(profileId: string): void {
  for (const [key, entry] of authCache.entries()) {
    if (entry.user.id === profileId) {
      authCache.delete(key);
    }
  }
}

function extractAccessToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token.length > 0) return token;
  }

  const cookieToken = req.cookies?.[env.AUTH_COOKIE_NAME] as
    | string
    | undefined;
  if (cookieToken && cookieToken.trim().length > 0) {
    return cookieToken.trim();
  }

  return null;
}

/**
 * Middleware autentikasi wajib:
 * 1. Mengambil JWT dari Bearer Token (Mobile/API) atau HttpOnly Cookie (Web).
 * 2. Memverifikasi JWT langsung melalui Supabase Auth.
 * 3. Mengambil role & relasi teacher/student aktual dari tabel database (tidak pernah percaya role dari frontend).
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      next(unauthorized("Token autentikasi tidak ditemukan. Silakan login."));
      return;
    }

    // Fast-path: gunakan cache verifikasi token (60 detik) untuk memangkas 3 round-trip Supabase per request
    const cacheKey = hashTokenKey(token);
    const cached = authCache.get(cacheKey);
    const nowMs = Date.now();
    if (cached && cached.expiresAt > nowMs) {
      req.accessToken = token;
      req.user = cached.user;
      next();
      return;
    }
    if (cached) {
      authCache.delete(cacheKey);
    }

    const supabase = getSupabaseAdmin();
    const { data: authData, error: authError } = await supabase.auth.getUser(
      token,
    );

    if (authError || !authData?.user) {
      next(
        unauthorized(
          "Sesi autentikasi tidak valid atau telah kedaluwarsa. Silakan login ulang.",
        ),
      );
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, email, full_name, role, is_active, avatar_url")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (profileError || !profile) {
      next(
        unauthorized(
          "Profil pengguna tidak ditemukan pada sistem SIPSI. Hubungi administrator.",
        ),
      );
      return;
    }

    if (!profile.is_active) {
      next(
        forbidden(
          "Akun Anda saat ini dinonaktifkan. Hubungi administrator sekolah.",
        ),
      );
      return;
    }

    const role = profile.role as UserRole;
    let teacherId: string | undefined;
    let nip: string | undefined;
    let title: string | undefined;
    let studentId: string | undefined;
    let studentClassId: string | undefined;

    if (role === "guru") {
      const { data: teacher } = await supabase
        .from("teachers")
        .select("id, nip, title, status")
        .eq("profile_id", profile.id)
        .maybeSingle();

      if (teacher) {
        if (teacher.status === "nonaktif") {
          next(forbidden("Status kepegawaian guru tidak aktif."));
          return;
        }
        teacherId = teacher.id as string;
        nip = teacher.nip as string;
        title = teacher.title as string;
      }
    } else if (role === "siswa") {
      const { data: student } = await supabase
        .from("students")
        .select("id, class_id, is_active")
        .eq("profile_id", profile.id)
        .maybeSingle();

      if (student) {
        if (!student.is_active) {
          next(forbidden("Status akun siswa tidak aktif."));
          return;
        }
        studentId = student.id as string;
        studentClassId = student.class_id as string;
      }
    } else if (role === "admin") {
      title = "Admin Tata Usaha";
    }

    const authenticatedUser: AuthenticatedUser = {
      id: profile.id as string,
      email: profile.email as string,
      name: profile.full_name as string,
      role,
      isActive: Boolean(profile.is_active),
      avatarUrl: (profile.avatar_url as string) ?? "",
      nip,
      title,
      teacherId,
      studentId,
      studentClassId,
    };

    // Simpan ke cache maksimal 60 detik atau sampai JWT expired (mana yang lebih cepat)
    const jwtExpMs = getJwtExpMs(token);
    const ttlExpiry = Date.now() + AUTH_CACHE_TTL_MS;
    const effectiveExpiry =
      jwtExpMs !== null ? Math.min(ttlExpiry, jwtExpMs - 5000) : ttlExpiry;
    if (effectiveExpiry > Date.now()) {
      if (authCache.size >= AUTH_CACHE_MAX_SIZE) {
        const oldestKey = authCache.keys().next().value;
        if (oldestKey) authCache.delete(oldestKey);
      }
      authCache.set(cacheKey, {
        user: authenticatedUser,
        expiresAt: effectiveExpiry,
      });
    }

    req.accessToken = token;
    req.user = authenticatedUser;

    next();
  } catch (err) {
    next(err);
  }
}
