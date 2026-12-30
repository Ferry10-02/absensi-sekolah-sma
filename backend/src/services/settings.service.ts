import { env } from "../config/env.js";
import { getSupabaseAdmin } from "../config/supabase.js";

export interface SchoolSettingsDto {
  schoolName: string;
  schoolAddress: string;
  schoolPhone: string;
  schoolWebsite: string;
  principalName: string;
  principalNip: string;
  academicYear: string;
  semester: "Ganjil" | "Genap";
  schoolLat: number;
  schoolLng: number;
  defaultRadiusMeters: number;
  lateToleranceMinutes: number;
  // Pengaturan Notifikasi Orang Tua Saat Absensi
  parentNotifEnabled: boolean;
  parentNotifOnHadir: boolean;
  parentNotifOnTerlambat: boolean;
  parentNotifOnIzinSakit: boolean;
  parentNotifOnAlpa: boolean;
  parentNotifTemplate: string;
  parentWhatsappWebhookUrl: string;
  parentWhatsappWebhookToken: string;
  updatedAt: string;
}

export const DEFAULT_PARENT_NOTIF_TEMPLATE =
  "Yth. Bapak/Ibu {orang_tua}, kami informasikan bahwa ananda *{siswa}* ({kelas}) tercatat *{status}* pada mata pelajaran {mapel} tanggal {tanggal} pukul {jam} WIB.{catatan} — SIPSI Absensi {sekolah}";

const DEFAULT_SCHOOL_SETTINGS: Omit<SchoolSettingsDto, "updatedAt"> = {
  schoolName: "SMAN 1 Bojonegara",
  schoolAddress:
    "Jl. Kh. A. Bakri, Bojonegara, Kec. Bojonegara, Kabupaten Serang, Banten 42455",
  schoolPhone: "(0254) 5750123",
  schoolWebsite: "sman1bojonegara.sch.id",
  principalName: "Drs. H. Ahmad Fauzi, M.Pd.",
  principalNip: "19680514 199403 1 006",
  academicYear: "2026/2027",
  semester: "Ganjil",
  schoolLat: env.SCHOOL_LATITUDE,
  schoolLng: env.SCHOOL_LONGITUDE,
  defaultRadiusMeters: env.DEFAULT_ATTENDANCE_RADIUS_METERS,
  lateToleranceMinutes: env.LATE_TOLERANCE_MINUTES,
  parentNotifEnabled: true,
  parentNotifOnHadir: true,
  parentNotifOnTerlambat: true,
  parentNotifOnIzinSakit: true,
  parentNotifOnAlpa: true,
  parentNotifTemplate: DEFAULT_PARENT_NOTIF_TEMPLATE,
  parentWhatsappWebhookUrl: "",
  parentWhatsappWebhookToken: "",
};

const SETTINGS_CACHE_TTL_MS = 60_000;
let cachedSchoolSettings: SchoolSettingsDto | null = null;
let cachedSchoolSettingsExpiry = 0;

export async function getSchoolSettings(): Promise<SchoolSettingsDto> {
  if (cachedSchoolSettings && Date.now() < cachedSchoolSettingsExpiry) {
    return cachedSchoolSettings;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("metadata, updated_at, created_at")
    .eq("action", "SCHOOL_SETTINGS")
    .eq("entity_type", "school_settings")
    .eq("entity_id", "default")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    const fallback: SchoolSettingsDto = {
      ...DEFAULT_SCHOOL_SETTINGS,
      updatedAt: new Date().toISOString(),
    };
    cachedSchoolSettings = fallback;
    cachedSchoolSettingsExpiry = Date.now() + SETTINGS_CACHE_TTL_MS;
    return fallback;
  }

  const meta = (data.metadata ?? {}) as Partial<SchoolSettingsDto>;
  const resolved: SchoolSettingsDto = {
    schoolName: meta.schoolName?.trim() || DEFAULT_SCHOOL_SETTINGS.schoolName,
    schoolAddress:
      meta.schoolAddress?.trim() || DEFAULT_SCHOOL_SETTINGS.schoolAddress,
    schoolPhone:
      meta.schoolPhone?.trim() || DEFAULT_SCHOOL_SETTINGS.schoolPhone,
    schoolWebsite:
      meta.schoolWebsite?.trim() || DEFAULT_SCHOOL_SETTINGS.schoolWebsite,
    principalName:
      meta.principalName?.trim() || DEFAULT_SCHOOL_SETTINGS.principalName,
    principalNip:
      meta.principalNip?.trim() || DEFAULT_SCHOOL_SETTINGS.principalNip,
    academicYear:
      meta.academicYear?.trim() || DEFAULT_SCHOOL_SETTINGS.academicYear,
    semester: meta.semester === "Genap" ? "Genap" : "Ganjil",
    schoolLat:
      typeof meta.schoolLat === "number" && Number.isFinite(meta.schoolLat)
        ? meta.schoolLat
        : DEFAULT_SCHOOL_SETTINGS.schoolLat,
    schoolLng:
      typeof meta.schoolLng === "number" && Number.isFinite(meta.schoolLng)
        ? meta.schoolLng
        : DEFAULT_SCHOOL_SETTINGS.schoolLng,
    defaultRadiusMeters:
      typeof meta.defaultRadiusMeters === "number" &&
      Number.isFinite(meta.defaultRadiusMeters)
        ? meta.defaultRadiusMeters
        : DEFAULT_SCHOOL_SETTINGS.defaultRadiusMeters,
    lateToleranceMinutes:
      typeof meta.lateToleranceMinutes === "number" &&
      Number.isFinite(meta.lateToleranceMinutes)
        ? meta.lateToleranceMinutes
        : DEFAULT_SCHOOL_SETTINGS.lateToleranceMinutes,
    parentNotifEnabled:
      typeof meta.parentNotifEnabled === "boolean"
        ? meta.parentNotifEnabled
        : DEFAULT_SCHOOL_SETTINGS.parentNotifEnabled,
    parentNotifOnHadir:
      typeof meta.parentNotifOnHadir === "boolean"
        ? meta.parentNotifOnHadir
        : DEFAULT_SCHOOL_SETTINGS.parentNotifOnHadir,
    parentNotifOnTerlambat:
      typeof meta.parentNotifOnTerlambat === "boolean"
        ? meta.parentNotifOnTerlambat
        : DEFAULT_SCHOOL_SETTINGS.parentNotifOnTerlambat,
    parentNotifOnIzinSakit:
      typeof meta.parentNotifOnIzinSakit === "boolean"
        ? meta.parentNotifOnIzinSakit
        : DEFAULT_SCHOOL_SETTINGS.parentNotifOnIzinSakit,
    parentNotifOnAlpa:
      typeof meta.parentNotifOnAlpa === "boolean"
        ? meta.parentNotifOnAlpa
        : DEFAULT_SCHOOL_SETTINGS.parentNotifOnAlpa,
    parentNotifTemplate:
      meta.parentNotifTemplate?.trim() ||
      DEFAULT_SCHOOL_SETTINGS.parentNotifTemplate,
    parentWhatsappWebhookUrl: meta.parentWhatsappWebhookUrl?.trim() ?? "",
    parentWhatsappWebhookToken: meta.parentWhatsappWebhookToken?.trim() ?? "",
    updatedAt:
      (data.updated_at as string) ||
      (data.created_at as string) ||
      new Date().toISOString(),
  };

  cachedSchoolSettings = resolved;
  cachedSchoolSettingsExpiry = Date.now() + SETTINGS_CACHE_TTL_MS;
  return resolved;
}

export async function updateSchoolSettings(
  actorProfileId: string,
  payload: Partial<Omit<SchoolSettingsDto, "updatedAt">>,
): Promise<SchoolSettingsDto> {
  const current = await getSchoolSettings();
  const next: SchoolSettingsDto = {
    schoolName: payload.schoolName?.trim() ?? current.schoolName,
    schoolAddress: payload.schoolAddress?.trim() ?? current.schoolAddress,
    schoolPhone: payload.schoolPhone?.trim() ?? current.schoolPhone,
    schoolWebsite: payload.schoolWebsite?.trim() ?? current.schoolWebsite,
    principalName: payload.principalName?.trim() ?? current.principalName,
    principalNip: payload.principalNip?.trim() ?? current.principalNip,
    academicYear: payload.academicYear?.trim() ?? current.academicYear,
    semester: payload.semester ?? current.semester,
    schoolLat: payload.schoolLat ?? current.schoolLat,
    schoolLng: payload.schoolLng ?? current.schoolLng,
    defaultRadiusMeters:
      payload.defaultRadiusMeters ?? current.defaultRadiusMeters,
    lateToleranceMinutes:
      payload.lateToleranceMinutes ?? current.lateToleranceMinutes,
    parentNotifEnabled:
      payload.parentNotifEnabled ?? current.parentNotifEnabled,
    parentNotifOnHadir:
      payload.parentNotifOnHadir ?? current.parentNotifOnHadir,
    parentNotifOnTerlambat:
      payload.parentNotifOnTerlambat ?? current.parentNotifOnTerlambat,
    parentNotifOnIzinSakit:
      payload.parentNotifOnIzinSakit ?? current.parentNotifOnIzinSakit,
    parentNotifOnAlpa: payload.parentNotifOnAlpa ?? current.parentNotifOnAlpa,
    parentNotifTemplate:
      payload.parentNotifTemplate?.trim() || current.parentNotifTemplate,
    parentWhatsappWebhookUrl:
      payload.parentWhatsappWebhookUrl !== undefined
        ? payload.parentWhatsappWebhookUrl.trim()
        : current.parentWhatsappWebhookUrl,
    parentWhatsappWebhookToken:
      payload.parentWhatsappWebhookToken !== undefined
        ? payload.parentWhatsappWebhookToken.trim()
        : current.parentWhatsappWebhookToken,
    updatedAt: new Date().toISOString(),
  };

  const supabase = getSupabaseAdmin();
  const { data: existing } = await supabase
    .from("audit_logs")
    .select("id")
    .eq("action", "SCHOOL_SETTINGS")
    .eq("entity_type", "school_settings")
    .eq("entity_id", "default")
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from("audit_logs")
      .update({
        actor_profile_id: actorProfileId,
        actor_role: "admin",
        metadata: next as unknown as Record<string, unknown>,
      })
      .eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("audit_logs").insert({
      actor_profile_id: actorProfileId,
      actor_role: "admin",
      action: "SCHOOL_SETTINGS",
      entity_type: "school_settings",
      entity_id: "default",
      metadata: next as unknown as Record<string, unknown>,
    });
    if (error) throw error;
  }

  cachedSchoolSettings = next;
  cachedSchoolSettingsExpiry = Date.now() + SETTINGS_CACHE_TTL_MS;
  return next;
}
