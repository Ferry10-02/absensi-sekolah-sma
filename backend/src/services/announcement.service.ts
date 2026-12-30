import { randomUUID } from "node:crypto";
import { getSupabaseAdmin } from "../config/supabase.js";
import { forbidden, notFound } from "../utils/app-error.js";
import { normalizeIndoWhatsappPhone } from "./parent-notification.service.js";
import { getSchoolSettings } from "./settings.service.js";
import {
  isWhatsAppBotConnected,
  sendWhatsAppBotMessage,
} from "./whatsapp-bot.service.js";

export type AnnouncementPriority = "normal" | "penting";

export interface SchoolAnnouncementDto {
  id: string;
  title: string;
  content: string;
  priority: AnnouncementPriority;
  targetClassId: string | null;
  targetClassName: string;
  authorProfileId: string;
  authorName: string;
  authorRole: "admin" | "guru";
  sendToStudents: boolean;
  sendToParentsWa: boolean;
  studentRecipientCount: number;
  parentPhoneCount: number;
  waSentCount: number;
  createdAt: string;
}

async function fetchAllAnnouncementRows(): Promise<
  { logId: string; item: SchoolAnnouncementDto }[]
> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("audit_logs")
    .select("id, metadata, created_at")
    .eq("action", "SCHOOL_ANNOUNCEMENT")
    .eq("entity_type", "school_announcement")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) throw error;

  const list: { logId: string; item: SchoolAnnouncementDto }[] = [];
  for (const row of data ?? []) {
    const meta = row.metadata as unknown as SchoolAnnouncementDto | null;
    if (!meta || !meta.id) continue;
    list.push({
      logId: row.id as string,
      item: {
        ...meta,
        createdAt: meta.createdAt || (row.created_at as string),
      },
    });
  }
  return list;
}

export async function listAdminAnnouncements(): Promise<
  SchoolAnnouncementDto[]
> {
  const rows = await fetchAllAnnouncementRows();
  return rows.map((r) => r.item);
}

export async function listGuruAnnouncements(
  teacherId: string,
  profileId: string,
): Promise<SchoolAnnouncementDto[]> {
  const supabase = getSupabaseAdmin();
  const [{ data: assignments }, rows] = await Promise.all([
    supabase
      .from("teacher_assignments")
      .select("class_id")
      .eq("teacher_id", teacherId)
      .eq("is_active", true),
    fetchAllAnnouncementRows(),
  ]);
  const classIds = new Set(
    (assignments ?? []).map((a) => a.class_id as string),
  );

  return rows
    .map((r) => r.item)
    .filter(
      (a) =>
        a.targetClassId === null ||
        classIds.has(a.targetClassId) ||
        a.authorProfileId === profileId,
    );
}

export async function listSiswaAnnouncements(
  studentClassId: string,
): Promise<SchoolAnnouncementDto[]> {
  const rows = await fetchAllAnnouncementRows();
  return rows
    .map((r) => r.item)
    .filter(
      (a) => a.targetClassId === null || a.targetClassId === studentClassId,
    )
    .slice(0, 20);
}

export async function createSchoolAnnouncement(params: {
  actorProfileId: string;
  actorName: string;
  actorRole: "admin" | "guru";
  teacherId?: string;
  title: string;
  content: string;
  priority: AnnouncementPriority;
  targetClassId?: string | null;
  sendToStudents: boolean;
  sendToParentsWa: boolean;
}): Promise<SchoolAnnouncementDto> {
  const supabase = getSupabaseAdmin();
  const settings = await getSchoolSettings().catch(() => null);
  const schoolName = settings?.schoolName || "SMAN 1 Bojonegara";

  let resolvedClassIds: string[] = [];
  let targetClassId: string | null =
    params.targetClassId && params.targetClassId !== "ALL"
      ? params.targetClassId
      : null;
  let targetClassName = `Seluruh Siswa ${schoolName}`;

  if (params.actorRole === "guru") {
    const { data: assignments } = await supabase
      .from("teacher_assignments")
      .select("class_id, classes!inner(id, name)")
      .eq("teacher_id", params.teacherId ?? "")
      .eq("is_active", true);

    const managedMap = new Map<string, string>();
    for (const a of assignments ?? []) {
      const cls = Array.isArray(a.classes) ? a.classes[0] : a.classes;
      if (cls?.id) managedMap.set(cls.id as string, cls.name as string);
    }

    if (targetClassId) {
      if (!managedMap.has(targetClassId)) {
        throw forbidden(
          "Guru hanya dapat mengirim pengumuman ke kelas yang diampu.",
        );
      }
      resolvedClassIds = [targetClassId];
      targetClassName = `Kelas ${managedMap.get(targetClassId)}`;
    } else {
      resolvedClassIds = Array.from(managedMap.keys());
      targetClassName =
        resolvedClassIds.length > 0
          ? `Semua Kelas Diampu (${Array.from(managedMap.values()).join(", ")})`
          : "Kelas Diampu";
    }
  } else if (targetClassId) {
    const { data: cls } = await supabase
      .from("classes")
      .select("id, name")
      .eq("id", targetClassId)
      .maybeSingle();
    if (!cls) throw notFound("Kelas tujuan pengumuman tidak ditemukan.");
    resolvedClassIds = [cls.id as string];
    targetClassName = `Kelas ${cls.name as string}`;
  }

  let studentQuery = supabase
    .from("students")
    .select("id, profile_id, parent_name, parent_phone")
    .eq("is_active", true);

  if (resolvedClassIds.length > 0) {
    studentQuery = studentQuery.in("class_id", resolvedClassIds);
  } else if (params.actorRole === "guru") {
    // Guru tanpa kelas ampu tidak boleh broadcast seluruh sekolah
    targetClassId = null;
  }

  const { data: targetStudents, error: stErr } =
    params.actorRole === "guru" && resolvedClassIds.length === 0
      ? { data: [], error: null }
      : await studentQuery;

  if (stErr) throw stErr;

  const recipients = targetStudents ?? [];

  // 1. Kirim notifikasi ke HP seluruh siswa target (muncul banner heads-up di SIPSI Student)
  if (params.sendToStudents && recipients.length > 0) {
    const prefix =
      params.priority === "penting" ? "[PENTING] Pengumuman: " : "Pengumuman: ";
    const notifRows = recipients.map((st) => ({
      recipient_profile_id: st.profile_id as string,
      title: `${prefix}${params.title.trim()}`,
      message: `${params.content.trim()} — ${params.actorName}`,
      category: "sistem",
      link_to: "/notifications",
      is_read: false,
    }));
    await supabase.from("notifications").insert(notifRows);
  }

  // 2. Kumpulkan nomor WA orang tua unik & kirim broadcast bila WhatsApp Sekolah terhubung
  const uniqueParentPhones = new Map<string, string>();
  for (const st of recipients) {
    const norm = normalizeIndoWhatsappPhone((st.parent_phone as string) ?? "");
    if (norm && !uniqueParentPhones.has(norm)) {
      uniqueParentPhones.set(
        norm,
        ((st.parent_name as string) ?? "").trim() || "Orang Tua/Wali",
      );
    }
  }

  let waSentCount = 0;
  if (
    params.sendToParentsWa &&
    uniqueParentPhones.size > 0 &&
    isWhatsAppBotConnected()
  ) {
    const priorityTag = params.priority === "penting" ? "🚨 *PENGUMUMAN PENTING*" : "📢 *PENGUMUMAN SEKOLAH*";
    for (const [phone, parentName] of uniqueParentPhones.entries()) {
      const waText = [
        `${priorityTag} — ${schoolName}`,
        "",
        `Yth. Bapak/Ibu ${parentName},`,
        `*${params.title.trim()}*`,
        "",
        params.content.trim(),
        "",
        `Target: ${targetClassName}`,
        `Dikirim oleh: ${params.actorName} (SIPSI Absensi)`,
      ].join("\n");
      const res = await sendWhatsAppBotMessage(phone, waText);
      if (res.ok) waSentCount += 1;
    }
  }

  const nowIso = new Date().toISOString();
  const announcement: SchoolAnnouncementDto = {
    id: randomUUID(),
    title: params.title.trim(),
    content: params.content.trim(),
    priority: params.priority,
    targetClassId,
    targetClassName,
    authorProfileId: params.actorProfileId,
    authorName: params.actorName,
    authorRole: params.actorRole,
    sendToStudents: params.sendToStudents,
    sendToParentsWa: params.sendToParentsWa,
    studentRecipientCount: params.sendToStudents ? recipients.length : 0,
    parentPhoneCount: uniqueParentPhones.size,
    waSentCount,
    createdAt: nowIso,
  };

  const { error: insErr } = await supabase.from("audit_logs").insert({
    actor_profile_id: params.actorProfileId,
    actor_role: params.actorRole,
    action: "SCHOOL_ANNOUNCEMENT",
    entity_type: "school_announcement",
    entity_id: announcement.id,
    metadata: announcement as unknown as Record<string, unknown>,
  });
  if (insErr) throw insErr;

  return announcement;
}

export async function deleteSchoolAnnouncement(
  announcementId: string,
  actorProfileId: string,
  actorRole: "admin" | "guru",
) {
  const rows = await fetchAllAnnouncementRows();
  const found = rows.find((r) => r.item.id === announcementId);
  if (!found) throw notFound("Pengumuman tidak ditemukan.");
  if (
    actorRole === "guru" &&
    found.item.authorProfileId !== actorProfileId
  ) {
    throw forbidden("Anda hanya dapat menghapus pengumuman yang Anda buat.");
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("audit_logs")
    .delete()
    .eq("id", found.logId);
  if (error) throw error;

  return { id: announcementId, deleted: true };
}
