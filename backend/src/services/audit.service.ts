import type { Request } from "express";
import { getSupabaseAdmin } from "../config/supabase.js";
import { isSupabaseConfigured } from "../config/env.js";

export interface AuditLogInput {
  req?: Request;
  actorProfileId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Mencatat aktivitas penting ke tabel audit_logs secara aman (tidak menggagalkan request utama).
 */
export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    const supabase = getSupabaseAdmin();
    const actorProfileId = input.actorProfileId ?? input.req?.user?.id ?? null;
    const actorRole = input.actorRole ?? input.req?.user?.role ?? null;
    const ipAddress =
      (input.req?.headers["x-forwarded-for"] as string | undefined)
        ?.split(",")[0]
        ?.trim() ??
      input.req?.ip ??
      null;
    const userAgent = input.req?.headers["user-agent"] ?? null;

    await supabase.from("audit_logs").insert({
      actor_profile_id: actorProfileId,
      actor_role: actorRole,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      metadata: input.metadata ?? {},
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  } catch {
    // Audit log gagal tidak boleh memblokir operasi utama
  }
}
