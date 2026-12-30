import {
  getSupabaseAdmin,
  getSupabaseAuthClient,
} from "../config/supabase.js";
import type { AuthenticatedUser, UserRole } from "../types/auth.js";
import { forbidden, unauthorized } from "../utils/app-error.js";

export interface LoginResult {
  user: AuthenticatedUser;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

async function resolveAuthenticatedUser(
  userId: string,
): Promise<AuthenticatedUser> {
  const adminClient = getSupabaseAdmin();
  const { data: profile, error: profileError } = await adminClient
    .from("profiles")
    .select("id, email, full_name, role, avatar_url, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile) {
    throw unauthorized("Profil pengguna tidak ditemukan pada database SIPSI.");
  }

  if (!profile.is_active) {
    throw forbidden("Akun Anda sedang dinonaktifkan oleh administrator.");
  }

  const role = profile.role as UserRole;
  let teacherId: string | undefined;
  let nip: string | undefined;
  let title: string | undefined;
  let studentId: string | undefined;
  let studentClassId: string | undefined;

  if (role === "guru") {
    const { data: teacher } = await adminClient
      .from("teachers")
      .select("id, nip, title, status")
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (teacher?.status === "nonaktif") {
      throw forbidden("Status akun guru tidak aktif.");
    }
    teacherId = teacher?.id as string | undefined;
    nip = teacher?.nip as string | undefined;
    title = teacher?.title as string | undefined;
  } else if (role === "siswa") {
    const { data: student } = await adminClient
      .from("students")
      .select("id, class_id, is_active")
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (student && !student.is_active) {
      throw forbidden("Status akun siswa tidak aktif.");
    }
    studentId = student?.id as string | undefined;
    studentClassId = student?.class_id as string | undefined;
  } else {
    title = "Admin Tata Usaha";
  }

  return {
    id: profile.id as string,
    email: profile.email as string,
    name: profile.full_name as string,
    role,
    avatarUrl: (profile.avatar_url as string) ?? "",
    isActive: Boolean(profile.is_active),
    nip,
    title,
    teacherId,
    studentId,
    studentClassId,
  };
}

export async function loginWithEmailPassword(
  email: string,
  password: string,
): Promise<LoginResult> {
  const authClient = getSupabaseAuthClient();
  const { data: signInData, error: signInError } =
    await authClient.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

  if (signInError || !signInData.session || !signInData.user) {
    throw unauthorized("Email atau kata sandi tidak valid. Silakan coba lagi.");
  }

  const user = await resolveAuthenticatedUser(signInData.user.id);

  return {
    user,
    accessToken: signInData.session.access_token,
    refreshToken: signInData.session.refresh_token,
    expiresIn: signInData.session.expires_in,
  };
}

export async function refreshSessionWithToken(
  refreshToken: string,
): Promise<LoginResult> {
  const authClient = getSupabaseAuthClient();
  const { data, error } = await authClient.auth.refreshSession({
    refresh_token: refreshToken,
  });

  if (error || !data.session || !data.user) {
    throw unauthorized(
      "Sesi login telah berakhir. Silakan masuk kembali dengan akun Anda.",
    );
  }

  const user = await resolveAuthenticatedUser(data.user.id);

  return {
    user,
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresIn: data.session.expires_in,
  };
}

export async function changeUserPassword(
  email: string,
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const authClient = getSupabaseAuthClient();
  const { error: verifyError } = await authClient.auth.signInWithPassword({
    email,
    password: currentPassword,
  });

  if (verifyError) {
    throw unauthorized("Kata sandi saat ini tidak sesuai.");
  }

  const adminClient = getSupabaseAdmin();
  const { error: updateError } = await adminClient.auth.admin.updateUserById(
    userId,
    { password: newPassword },
  );

  if (updateError) {
    throw new Error(updateError.message || "Gagal memperbarui kata sandi.");
  }
}
