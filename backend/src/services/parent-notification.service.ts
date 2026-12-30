import { randomUUID } from "node:crypto";
import { getSupabaseAdmin } from "../config/supabase.js";
import type { AttendanceStatus } from "../types/api.js";
import { notFound } from "../utils/app-error.js";
import { formatTimestampToHHMM, getLocalIsoDate } from "../utils/date.js";
import {
  DEFAULT_PARENT_NOTIF_TEMPLATE,
  getSchoolSettings,
} from "./settings.service.js";
import {
  isWhatsAppBotConnected,
  sendWhatsAppBotMessage,
} from "./whatsapp-bot.service.js";

export type ParentNotificationDeliveryStatus =
  | "siap_kirim_wa"
  | "terkirim_otomatis"
  | "terkirim_manual"
  | "gagal_gateway"
  | "no_hp_kosong";

export type ParentNotificationTriggerSource =
  | "check_in_mobile"
  | "manual_guru"
  | "sesi_selesai"
  | "persetujuan_izin"
  | "manual_admin";

export interface ParentNotificationLogDto {
  id: string;
  dedupeKey: string;
  studentId: string;
  studentName: string;
  studentNis: string;
  classId: string;
  className: string;
  parentName: string;
  parentPhone: string;
  normalizedPhone: string;
  attendanceStatus: AttendanceStatus;
  subjectName: string;
  date: string;
  timeLabel: string;
  triggerSource: ParentNotificationTriggerSource;
  message: string;
  whatsappUrl: string;
  deliveryStatus: ParentNotificationDeliveryStatus;
  gatewayResponse: string;
  sentAt: string | null;
  createdAt: string;
}

function asSingle<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export function normalizeIndoWhatsappPhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 9) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

function statusDisplayLabel(status: AttendanceStatus): string {
  switch (status) {
    case "hadir":
      return "HADIR";
    case "terlambat":
      return "TERLAMBAT";
    case "izin":
      return "IZIN";
    case "sakit":
      return "SAKIT";
    default:
      return "ALPA (TIDAK HADIR)";
  }
}

function renderTemplate(
  template: string,
  vars: {
    parentName: string;
    studentName: string;
    className: string;
    statusLabel: string;
    subjectName: string;
    date: string;
    timeLabel: string;
    notes: string;
    schoolName: string;
  },
): string {
  const noteText = vars.notes.trim() ? ` Catatan: ${vars.notes.trim()}.` : "";
  return (template || DEFAULT_PARENT_NOTIF_TEMPLATE)
    .replaceAll("{orang_tua}", vars.parentName || "Orang Tua/Wali")
    .replaceAll("{siswa}", vars.studentName)
    .replaceAll("{kelas}", vars.className)
    .replaceAll("{status}", vars.statusLabel)
    .replaceAll("{mapel}", vars.subjectName)
    .replaceAll("{tanggal}", vars.date)
    .replaceAll("{jam}", vars.timeLabel)
    .replaceAll("{catatan}", noteText)
    .replaceAll("{sekolah}", vars.schoolName);
}

async function fetchAllParentNotifRows(): Promise<
  { logId: string; item: ParentNotificationLogDto }[]
> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, metadata, created_at")
    .eq("action", "PARENT_NOTIFICATION")
    .eq("entity_type", "parent_notification")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) throw error;

  const results: { logId: string; item: ParentNotificationLogDto }[] = [];
  for (const row of data ?? []) {
    const meta = row.metadata as unknown as ParentNotificationLogDto | null;
    if (!meta || !meta.id) continue;
    results.push({
      logId: row.id as string,
      item: {
        ...meta,
        createdAt: meta.createdAt || (row.created_at as string),
      },
    });
  }
  return results;
}

async function sendViaOptionalWebhook(params: {
  webhookUrl: string;
  webhookToken: string;
  phone: string;
  message: string;
  studentName: string;
  parentName: string;
  className: string;
  status: AttendanceStatus;
  subjectName: string;
  date: string;
}): Promise<{ ok: boolean; detail: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (params.webhookToken) {
      headers.Authorization = params.webhookToken;
    }
    const resp = await fetch(params.webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        target: params.phone,
        phone: params.phone,
        message: params.message,
        studentName: params.studentName,
        parentName: params.parentName,
        className: params.className,
        status: params.status,
        subjectName: params.subjectName,
        date: params.date,
      }),
      signal: controller.signal,
    });
    const text = await resp.text().catch(() => "");
    if (!resp.ok) {
      return {
        ok: false,
        detail: `HTTP ${resp.status}: ${text.slice(0, 120) || "Gateway menolak permintaan."}`,
      };
    }
    return {
      ok: true,
      detail: `Terkirim via Gateway (HTTP ${resp.status})`,
    };
  } catch (err) {
    return {
      ok: false,
      detail:
        err instanceof Error
          ? err.message.slice(0, 120)
          : "Gagal menghubungi WA Gateway.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function dispatchParentAttendanceNotification(params: {
  actorProfileId: string;
  actorRole: "admin" | "guru" | "siswa";
  studentId: string;
  attendanceStatus: AttendanceStatus;
  subjectName: string;
  date: string;
  timeLabel?: string;
  notes?: string;
  sessionId?: string;
  triggerSource: ParentNotificationTriggerSource;
  customMessage?: string;
  overrideParentName?: string;
  overrideParentPhone?: string;
  forceBypassSettings?: boolean;
}): Promise<ParentNotificationLogDto | null> {
  const settings = await getSchoolSettings();

  if (!params.forceBypassSettings) {
    if (!settings.parentNotifEnabled) return null;
    if (params.attendanceStatus === "hadir" && !settings.parentNotifOnHadir) {
      return null;
    }
    if (
      params.attendanceStatus === "terlambat" &&
      !settings.parentNotifOnTerlambat
    ) {
      return null;
    }
    if (
      (params.attendanceStatus === "izin" ||
        params.attendanceStatus === "sakit") &&
      !settings.parentNotifOnIzinSakit
    ) {
      return null;
    }
    if (
      params.attendanceStatus === "tidak_hadir" &&
      !settings.parentNotifOnAlpa
    ) {
      return null;
    }
  }

  const supabase = getSupabaseAdmin();
  const dedupeKey = params.sessionId
    ? `${params.sessionId}:${params.studentId}:${params.attendanceStatus}`
    : `${params.triggerSource}:${params.studentId}:${params.date}:${params.attendanceStatus}:${Date.now()}`;

  // Cegah duplikasi notifikasi untuk sesi + siswa + status yang persis sama
  if (params.sessionId && !params.forceBypassSettings) {
    const { data: existingDup } = await supabase
      .from("audit_logs")
      .select("id")
      .eq("action", "PARENT_NOTIFICATION")
      .eq("entity_type", "parent_notification")
      .contains("metadata", { dedupeKey })
      .limit(1);
    if (existingDup && existingDup.length > 0) {
      return null;
    }
  }

  const { data: student, error: stErr } = await supabase
    .from("students")
    .select(
      "id, nis, class_id, parent_name, parent_phone, profiles!inner(full_name), classes!inner(id, name)",
    )
    .eq("id", params.studentId)
    .maybeSingle();

  if (stErr || !student) {
    if (params.forceBypassSettings) {
      throw notFound("Data siswa tidak ditemukan.");
    }
    return null;
  }

  const prof = asSingle(
    student.profiles as { full_name: string } | { full_name: string }[],
  );
  const cls = asSingle(
    student.classes as { id: string; name: string } | { id: string; name: string }[],
  );

  const parentName =
    params.overrideParentName?.trim() ||
    ((student.parent_name as string) ?? "").trim() ||
    "Orang Tua/Wali";
  const parentPhone =
    params.overrideParentPhone?.trim() ||
    ((student.parent_phone as string) ?? "").trim();

  // Bila Admin mengisi/memperbarui data orang tua langsung saat kirim notifikasi, simpan juga ke tabel students
  if (
    params.actorRole === "admin" &&
    (params.overrideParentName?.trim() || params.overrideParentPhone?.trim())
  ) {
    const updatePatch: Record<string, string> = {};
    if (params.overrideParentName?.trim()) {
      updatePatch.parent_name = params.overrideParentName.trim();
    }
    if (params.overrideParentPhone?.trim()) {
      updatePatch.parent_phone = params.overrideParentPhone.trim();
    }
    if (Object.keys(updatePatch).length > 0) {
      await supabase
        .from("students")
        .update(updatePatch)
        .eq("id", params.studentId);
    }
  }

  const normalizedPhone = normalizeIndoWhatsappPhone(parentPhone);
  const nowIso = new Date().toISOString();
  const timeLabel =
    params.timeLabel || formatTimestampToHHMM(nowIso) || "07:30";
  const dateStr = params.date || getLocalIsoDate();
  const studentName = prof?.full_name ?? "Siswa";
  const className = cls?.name ?? "-";

  const message =
    params.customMessage?.trim() ||
    renderTemplate(settings.parentNotifTemplate, {
      parentName,
      studentName,
      className,
      statusLabel: statusDisplayLabel(params.attendanceStatus),
      subjectName: params.subjectName || "Kegiatan Belajar",
      date: dateStr,
      timeLabel,
      notes: params.notes ?? "",
      schoolName: settings.schoolName,
    });

  const whatsappUrl = normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`
    : "";

  let deliveryStatus: ParentNotificationDeliveryStatus = normalizedPhone
    ? "siap_kirim_wa"
    : "no_hp_kosong";
  let gatewayResponse = normalizedPhone
    ? "Siap dikirim lewat 1-klik WhatsApp (atau hubungkan WA Sekolah via QR untuk kirim otomatis)"
    : "No. HP/WA Orang Tua belum diisi di Data Siswa";
  let sentAt: string | null = null;

  if (normalizedPhone && isWhatsAppBotConnected()) {
    const waRes = await sendWhatsAppBotMessage(normalizedPhone, message);
    deliveryStatus = waRes.ok ? "terkirim_otomatis" : "gagal_gateway";
    gatewayResponse = waRes.detail;
    if (waRes.ok) sentAt = nowIso;
  } else if (normalizedPhone && settings.parentWhatsappWebhookUrl) {
    const gw = await sendViaOptionalWebhook({
      webhookUrl: settings.parentWhatsappWebhookUrl,
      webhookToken: settings.parentWhatsappWebhookToken,
      phone: normalizedPhone,
      message,
      studentName,
      parentName,
      className,
      status: params.attendanceStatus,
      subjectName: params.subjectName,
      date: dateStr,
    });
    deliveryStatus = gw.ok ? "terkirim_otomatis" : "gagal_gateway";
    gatewayResponse = gw.detail;
    if (gw.ok) sentAt = nowIso;
  }

  const record: ParentNotificationLogDto = {
    id: randomUUID(),
    dedupeKey,
    studentId: params.studentId,
    studentName,
    studentNis: (student.nis as string) ?? "-",
    classId: (student.class_id as string) ?? "",
    className,
    parentName,
    parentPhone,
    normalizedPhone,
    attendanceStatus: params.attendanceStatus,
    subjectName: params.subjectName || "Presensi Harian",
    date: dateStr,
    timeLabel,
    triggerSource: params.triggerSource,
    message,
    whatsappUrl,
    deliveryStatus,
    gatewayResponse,
    sentAt,
    createdAt: nowIso,
  };

  await supabase.from("audit_logs").insert({
    actor_profile_id: params.actorProfileId,
    actor_role: params.actorRole,
    action: "PARENT_NOTIFICATION",
    entity_type: "parent_notification",
    entity_id: record.id,
    metadata: record as unknown as Record<string, unknown>,
  });

  // Kirim juga notifikasi live ke Lonceng Admin Web agar Admin langsung melihat kabar absensi & notif orang tua
  try {
    const { data: adminProfiles } = await supabase
      .from("profiles")
      .select("id")
      .eq("role", "admin")
      .eq("is_active", true);

    if (adminProfiles && adminProfiles.length > 0) {
      const statusTxt = statusDisplayLabel(params.attendanceStatus);
      const waInfo =
        deliveryStatus === "terkirim_otomatis"
          ? `WA otomatis terkirim ke ${parentName} (${parentPhone})`
          : normalizedPhone
            ? `Siap kirim WA ke ${parentName} (${parentPhone}) & live di Portal Ortu`
            : `No. WA orang tua belum diisi`;

      await supabase.from("notifications").insert(
        adminProfiles.map((adm) => ({
          recipient_profile_id: adm.id as string,
          title: `Notif Ortu (${statusTxt}): ${studentName}`,
          message: `${studentName} (${className}) tercatat ${statusTxt} pada ${record.subjectName}. ${waInfo}.`,
          category: "sesi",
          link_to: "/rekap-absensi",
          is_read: false,
        })),
      );
    }
  } catch {
    // Abaikan jika gagal menulis ke lonceng admin
  }

  return record;
}

export async function listAdminParentNotifications(
  statusFilter: "ALL" | ParentNotificationDeliveryStatus = "ALL",
): Promise<ParentNotificationLogDto[]> {
  const rows = await fetchAllParentNotifRows();
  return rows
    .map((r) => r.item)
    .filter((item) =>
      statusFilter === "ALL" ? true : item.deliveryStatus === statusFilter,
    );
}

export async function listGuruParentNotifications(
  teacherId: string,
  statusFilter: "ALL" | ParentNotificationDeliveryStatus = "ALL",
): Promise<ParentNotificationLogDto[]> {
  const supabase = getSupabaseAdmin();
  const [{ data: assignments }, { data: homerooms }, rows] = await Promise.all([
    supabase
      .from("teacher_assignments")
      .select("class_id")
      .eq("teacher_id", teacherId)
      .eq("is_active", true),
    supabase
      .from("classes")
      .select("id")
      .eq("homeroom_teacher_id", teacherId)
      .eq("is_active", true),
    fetchAllParentNotifRows(),
  ]);

  const classIds = new Set<string>();
  for (const a of assignments ?? []) {
    if (a.class_id) classIds.add(a.class_id as string);
  }
  for (const h of homerooms ?? []) {
    if (h.id) classIds.add(h.id as string);
  }

  return rows
    .map((r) => r.item)
    .filter((item) => {
      if (!classIds.has(item.classId)) return false;
      if (statusFilter !== "ALL" && item.deliveryStatus !== statusFilter) {
        return false;
      }
      return true;
    });
}

export async function markParentNotificationSent(
  notificationId: string,
): Promise<ParentNotificationLogDto> {
  const rows = await fetchAllParentNotifRows();
  const found = rows.find((r) => r.item.id === notificationId);
  if (!found) {
    throw notFound("Log notifikasi orang tua tidak ditemukan.");
  }

  const nowIso = new Date().toISOString();
  const updated: ParentNotificationLogDto = {
    ...found.item,
    deliveryStatus: "terkirim_manual",
    gatewayResponse: "Dikirim via WhatsApp Web/App",
    sentAt: nowIso,
  };

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("audit_logs")
    .update({ metadata: updated as unknown as Record<string, unknown> })
    .eq("id", found.logId);
  if (error) throw error;

  return updated;
}

export async function listProfileNotifications(profileId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, title, message, category, link_to, is_read, read_at, created_at")
    .eq("recipient_profile_id", profileId)
    .order("created_at", { ascending: false })
    .limit(30);

  if (error) throw error;

  const items = (data ?? []).map((row) => ({
    id: row.id as string,
    title: row.title as string,
    message: row.message as string,
    category: (row.category as "jadwal" | "sesi" | "izin" | "sistem") || "sistem",
    linkTo: (row.link_to as string) || "/rekap-absensi",
    isRead: Boolean(row.is_read),
    readAt: (row.read_at as string | null) ?? null,
    createdAt: row.created_at as string,
  }));

  return {
    items,
    unreadCount: items.filter((i) => !i.isRead).length,
  };
}

export async function markAllProfileNotificationsRead(profileId: string) {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("recipient_profile_id", profileId)
    .eq("is_read", false);
  if (error) throw error;
  return { updated: true };
}

export async function getParentPortalFeed(params: {
  parentPhone: string;
  nis?: string;
}) {
  const normalizedTarget = normalizeIndoWhatsappPhone(params.parentPhone);
  if (!normalizedTarget) {
    throw notFound(
      "Format nomor HP orang tua tidak valid. Masukkan nomor seperti 0812xxxxxxxx.",
    );
  }

  const supabase = getSupabaseAdmin();
  const [{ data: allStudents, error: stErr }, settings] = await Promise.all([
    supabase
      .from("students")
      .select(
        "id, nis, class_id, parent_name, parent_phone, profiles!inner(full_name), classes!inner(id, name, grade)",
      )
      .eq("is_active", true),
    getSchoolSettings(),
  ]);

  if (stErr) throw stErr;

  const matched = (allStudents ?? []).filter((st) => {
    const storedNorm = normalizeIndoWhatsappPhone(
      (st.parent_phone as string) ?? "",
    );
    if (!storedNorm || storedNorm !== normalizedTarget) return false;
    if (params.nis && params.nis.trim()) {
      return (st.nis as string).trim() === params.nis.trim();
    }
    return true;
  });

  if (matched.length === 0) {
    throw notFound(
      "Nomor HP orang tua belum tercantum di data siswa. Pastikan Admin sekolah telah mengisi No. HP/WA Orang Tua pada menu Data Siswa.",
    );
  }

  const studentIds = matched.map((m) => m.id as string);
  const studentIdSet = new Set(studentIds);
  const childClassIds = new Set(
    matched.map((m) => m.class_id as string).filter(Boolean),
  );

  const [{ data: records }, notifRows, { data: annLogs }] = await Promise.all([
    supabase
      .from("attendance_records")
      .select(
        "id, student_id, status, check_in_at, gps_distance_meters, notes, updated_at, attendance_sessions!inner(id, session_date, start_time, end_time, subjects!inner(name), classes!inner(name))",
      )
      .in("student_id", studentIds)
      .order("updated_at", { ascending: false })
      .limit(50),
    fetchAllParentNotifRows(),
    supabase
      .from("audit_logs")
      .select("id, metadata, created_at")
      .eq("action", "SCHOOL_ANNOUNCEMENT")
      .eq("entity_type", "school_announcement")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const announcements = (annLogs ?? [])
    .map((row) => {
      const m = (row.metadata ?? {}) as Record<string, unknown>;
      if (!m || typeof m.id !== "string") return null;
      const targetClassId = (m.targetClassId as string | null) ?? null;
      if (targetClassId && !childClassIds.has(targetClassId)) return null;
      return {
        id: m.id,
        title: String(m.title ?? ""),
        content: String(m.content ?? ""),
        priority: (m.priority === "penting" ? "penting" : "normal") as
          | "normal"
          | "penting",
        targetClassName: String(m.targetClassName ?? "Seluruh Sekolah"),
        authorName: String(m.authorName ?? "Sekolah"),
        createdAt: String(m.createdAt ?? row.created_at),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .slice(0, 10);

  const children = matched.map((st) => {
    const prof = asSingle(
      st.profiles as { full_name: string } | { full_name: string }[],
    );
    const cls = asSingle(
      st.classes as
        | { id: string; name: string; grade: string }
        | { id: string; name: string; grade: string }[],
    );
    const myRecs = (records ?? []).filter((r) => r.student_id === st.id);
    let hadir = 0;
    let terlambat = 0;
    let izin = 0;
    let sakit = 0;
    let alpa = 0;
    for (const r of myRecs) {
      if (r.status === "hadir") hadir += 1;
      else if (r.status === "terlambat") terlambat += 1;
      else if (r.status === "izin") izin += 1;
      else if (r.status === "sakit") sakit += 1;
      else alpa += 1;
    }
    const total = hadir + terlambat + izin + sakit + alpa;
    const attendanceRate =
      total > 0 ? Number((((hadir + terlambat) / total) * 100).toFixed(1)) : 100;

    return {
      id: st.id as string,
      name: prof?.full_name ?? "Siswa",
      nis: st.nis as string,
      className: cls?.name ?? "-",
      grade: cls?.grade ?? "X",
      summary: { hadir, terlambat, izin, sakit, alpa, attendanceRate },
    };
  });

  const notifications = notifRows
    .map((r) => r.item)
    .filter((item) => studentIdSet.has(item.studentId))
    .slice(0, 30);

  const recentAttendance = (records ?? []).slice(0, 20).map((r) => {
    const sess = asSingle(
      r.attendance_sessions as
        | {
            id: string;
            session_date: string;
            start_time: string;
            end_time: string;
            subjects: { name: string } | { name: string }[];
            classes: { name: string } | { name: string }[];
          }
        | {
            id: string;
            session_date: string;
            start_time: string;
            end_time: string;
            subjects: { name: string } | { name: string }[];
            classes: { name: string } | { name: string }[];
          }[],
    );
    const subj = asSingle(sess?.subjects);
    const child = children.find((c) => c.id === r.student_id);
    return {
      id: r.id as string,
      studentName: child?.name ?? "Siswa",
      className: child?.className ?? "-",
      subjectName: subj?.name ?? "Pelajaran",
      date: sess?.session_date ?? "",
      checkInTime: formatTimestampToHHMM(r.check_in_at as string | null),
      status: r.status as AttendanceStatus,
      notes: (r.notes as string) ?? "",
    };
  });

  const firstParentName =
    ((matched[0]?.parent_name as string) ?? "").trim() || "Orang Tua / Wali";
  const firstParentPhone =
    ((matched[0]?.parent_phone as string) ?? "").trim() || params.parentPhone;

  return {
    school: {
      schoolName: settings.schoolName,
      schoolAddress: settings.schoolAddress,
      academicYear: settings.academicYear,
      semester: settings.semester,
    },
    parentName: firstParentName,
    parentPhone: firstParentPhone,
    children,
    notifications,
    announcements,
    recentAttendance,
    serverTimestamp: new Date().toISOString(),
  };
}
