import { apiRequest } from "./api-client";

export interface SchoolSettingsItem {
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

export interface AdminSessionStudent {
  studentId: string;
  nis: string;
  nisn: string;
  studentName: string;
  gender: "L" | "P";
  status: "hadir" | "terlambat" | "izin" | "sakit" | "tidak_hadir";
  checkInTime: string | null;
  gpsDistanceMeters: number | null;
  verificationMethod: "gps_wajah" | "manual_guru" | "belum_absen";
  notes: string;
  updatedAt: string;
}

export interface AdminSessionItem {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherNip: string;
  classId: string;
  className: string;
  grade: "X" | "XI" | "XII";
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  room: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  radiusMeters: number;
  schoolLat: number;
  schoolLng: number;
  status: "belum_dimulai" | "berlangsung" | "selesai";
  startedAt: string | null;
  finishedAt: string | null;
  notes: string;
  stats: {
    totalStudents: number;
    hadir: number;
    terlambat: number;
    izin: number;
    sakit: number;
    alpa: number;
    attendanceRate: number;
  };
  students: AdminSessionStudent[];
}

export interface AdminAttendanceRecord {
  id: string;
  sessionId: string;
  date: string;
  sessionTime: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  teacherName: string;
  studentId: string;
  nis: string;
  studentName: string;
  status: "hadir" | "terlambat" | "izin" | "sakit" | "tidak_hadir";
  checkInTime: string | null;
  gpsDistanceMeters: number | null;
  verificationMethod: "gps_wajah" | "manual_guru" | "belum_absen";
  notes: string;
}

export interface AdminReportClassRow {
  classId: string;
  className: string;
  grade: "X" | "XI" | "XII";
  subjectName: string;
  teacherNames: string;
  totalSessions: number;
  studentCount: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  tidakHadir: number;
  attendanceRate: number;
}

export interface AdminReportAttentionStudent {
  id: string;
  nis: string;
  name: string;
  classId: string;
  className: string;
  grade: "X" | "XI" | "XII";
  hadirCount: number;
  terlambatCount: number;
  izinCount: number;
  sakitCount: number;
  tidakHadirCount: number;
  attendanceRate: number;
  totalSessions: number;
}

export interface AdminReportPayload {
  periodLabel: string;
  startDate: string;
  endDate: string;
  totalSessions: number;
  totalRecords: number;
  averageAttendanceRate: number;
  totals: {
    hadir: number;
    terlambat: number;
    izin: number;
    sakit: number;
    tidakHadir: number;
  };
  byClass: AdminReportClassRow[];
  attentionStudents: AdminReportAttentionStudent[];
}

export type LeaveRequestType = "izin" | "sakit";
export type LeaveRequestStatus = "menunggu" | "disetujui" | "ditolak";

export interface LeaveRequestItem {
  id: string;
  studentId: string;
  studentProfileId: string;
  studentName: string;
  studentNis: string;
  classId: string;
  className: string;
  type: LeaveRequestType;
  date: string;
  reason: string;
  attachmentUrl: string;
  status: LeaveRequestStatus;
  reviewedByName: string | null;
  reviewedByProfileId: string | null;
  reviewNotes: string;
  reviewedAt: string | null;
  syncedSessionCount: number;
  createdAt: string;
  updatedAt: string;
}

export async function fetchAdminSessions(
  params?: {
    status?: string;
    classId?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
    limit?: number;
  },
  signal?: AbortSignal,
): Promise<AdminSessionItem[]> {
  const sp = new URLSearchParams();
  sp.set("limit", String(params?.limit ?? 100));
  if (params?.status && params.status !== "ALL") sp.set("status", params.status);
  if (params?.classId && params.classId !== "ALL")
    sp.set("classId", params.classId);
  if (params?.startDate) sp.set("startDate", params.startDate);
  if (params?.endDate) sp.set("endDate", params.endDate);
  if (params?.search?.trim()) sp.set("search", params.search.trim());
  return apiRequest<AdminSessionItem[]>(
    `/api/admin/sessions?${sp.toString()}`,
    { signal },
  );
}

export async function fetchAdminAttendanceRecap(
  params?: {
    startDate?: string;
    endDate?: string;
    classId?: string;
    status?: string;
    search?: string;
    limit?: number;
  },
  signal?: AbortSignal,
): Promise<AdminAttendanceRecord[]> {
  const sp = new URLSearchParams();
  sp.set("limit", String(params?.limit ?? 100));
  if (params?.startDate) sp.set("startDate", params.startDate);
  if (params?.endDate) sp.set("endDate", params.endDate);
  if (params?.classId && params.classId !== "ALL")
    sp.set("classId", params.classId);
  if (params?.status && params.status !== "ALL") sp.set("status", params.status);
  if (params?.search?.trim()) sp.set("search", params.search.trim());
  return apiRequest<AdminAttendanceRecord[]>(
    `/api/admin/attendance?${sp.toString()}`,
    { signal },
  );
}

export async function fetchAdminReport(
  params: {
    period: "harian" | "mingguan" | "bulanan" | "semester" | "kustom";
    startDate?: string;
    endDate?: string;
    classId?: string;
  },
  signal?: AbortSignal,
): Promise<AdminReportPayload> {
  const sp = new URLSearchParams();
  sp.set("period", params.period);
  if (params.startDate) sp.set("startDate", params.startDate);
  if (params.endDate) sp.set("endDate", params.endDate);
  if (params.classId && params.classId !== "ALL")
    sp.set("classId", params.classId);
  return apiRequest<AdminReportPayload>(
    `/api/admin/reports/summary?${sp.toString()}`,
    { signal },
  );
}

export async function fetchSchoolSettings(
  role: "admin" | "guru",
  signal?: AbortSignal,
): Promise<SchoolSettingsItem> {
  const endpoint =
    role === "admin" ? "/api/admin/settings" : "/api/guru/settings";
  return apiRequest<SchoolSettingsItem>(endpoint, { signal });
}

export async function updateSchoolSettings(
  payload: Omit<SchoolSettingsItem, "updatedAt">,
): Promise<SchoolSettingsItem> {
  return apiRequest<SchoolSettingsItem>("/api/admin/settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function fetchGuruLeaveRequests(
  status: "ALL" | LeaveRequestStatus = "ALL",
  signal?: AbortSignal,
): Promise<LeaveRequestItem[]> {
  return apiRequest<LeaveRequestItem[]>(
    `/api/guru/leave-requests?status=${encodeURIComponent(status)}`,
    { signal },
  );
}

export async function reviewGuruLeaveRequest(
  leaveId: string,
  payload: { decision: "disetujui" | "ditolak"; reviewNotes?: string },
): Promise<LeaveRequestItem> {
  return apiRequest<LeaveRequestItem>(
    `/api/guru/leave-requests/${encodeURIComponent(leaveId)}/review`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export async function fetchAdminLeaveRequests(
  status: "ALL" | LeaveRequestStatus = "ALL",
  signal?: AbortSignal,
): Promise<LeaveRequestItem[]> {
  return apiRequest<LeaveRequestItem[]>(
    `/api/admin/leave-requests?status=${encodeURIComponent(status)}`,
    { signal },
  );
}

export async function reviewAdminLeaveRequest(
  leaveId: string,
  payload: { decision: "disetujui" | "ditolak"; reviewNotes?: string },
): Promise<LeaveRequestItem> {
  return apiRequest<LeaveRequestItem>(
    `/api/admin/leave-requests/${encodeURIComponent(leaveId)}/review`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export type ParentNotifDeliveryStatus =
  | "siap_kirim_wa"
  | "terkirim_otomatis"
  | "terkirim_manual"
  | "gagal_gateway"
  | "no_hp_kosong";

export interface ParentNotificationLogItem {
  id: string;
  studentId: string;
  studentName: string;
  studentNis: string;
  classId: string;
  className: string;
  parentName: string;
  parentPhone: string;
  normalizedPhone: string;
  attendanceStatus: "hadir" | "terlambat" | "izin" | "sakit" | "tidak_hadir";
  subjectName: string;
  date: string;
  timeLabel: string;
  triggerSource:
    | "check_in_mobile"
    | "manual_guru"
    | "sesi_selesai"
    | "persetujuan_izin"
    | "manual_admin";
  message: string;
  whatsappUrl: string;
  deliveryStatus: ParentNotifDeliveryStatus;
  gatewayResponse: string;
  sentAt: string | null;
  createdAt: string;
}

export async function fetchParentNotifications(
  role: "admin" | "guru",
  status: "ALL" | ParentNotifDeliveryStatus = "ALL",
  signal?: AbortSignal,
): Promise<ParentNotificationLogItem[]> {
  const base =
    role === "admin"
      ? "/api/admin/parent-notifications"
      : "/api/guru/parent-notifications";
  return apiRequest<ParentNotificationLogItem[]>(
    `${base}?status=${encodeURIComponent(status)}`,
    { signal },
  );
}

export async function sendManualAdminParentNotification(payload: {
  studentId: string;
  attendanceStatus: "hadir" | "terlambat" | "izin" | "sakit" | "tidak_hadir";
  subjectName?: string;
  date?: string;
  notes?: string;
  customMessage?: string;
  parentName?: string;
  parentPhone?: string;
}): Promise<ParentNotificationLogItem> {
  return apiRequest<ParentNotificationLogItem>(
    "/api/admin/parent-notifications/send",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export async function markParentNotificationSentApi(
  role: "admin" | "guru",
  id: string,
): Promise<ParentNotificationLogItem> {
  const base =
    role === "admin"
      ? "/api/admin/parent-notifications"
      : "/api/guru/parent-notifications";
  return apiRequest<ParentNotificationLogItem>(
    `${base}/${encodeURIComponent(id)}/mark-sent`,
    { method: "PATCH" },
  );
}

export interface LiveNotificationItem {
  id: string;
  title: string;
  message: string;
  category: "jadwal" | "sesi" | "izin" | "sistem";
  linkTo: string;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface LiveNotificationBundle {
  items: LiveNotificationItem[];
  unreadCount: number;
}

export async function fetchMyLiveNotifications(
  role: "admin" | "guru",
  signal?: AbortSignal,
): Promise<LiveNotificationBundle> {
  const endpoint =
    role === "admin" ? "/api/admin/notifications" : "/api/guru/notifications";
  return apiRequest<LiveNotificationBundle>(endpoint, { signal });
}

export async function markAllMyLiveNotificationsRead(
  role: "admin" | "guru",
): Promise<{ updated: boolean }> {
  const endpoint =
    role === "admin"
      ? "/api/admin/notifications/read-all"
      : "/api/guru/notifications/read-all";
  return apiRequest<{ updated: boolean }>(endpoint, { method: "PATCH" });
}

export interface ParentPortalChildSummary {
  id: string;
  name: string;
  nis: string;
  className: string;
  grade: string;
  summary: {
    hadir: number;
    terlambat: number;
    izin: number;
    sakit: number;
    alpa: number;
    attendanceRate: number;
  };
}

export interface ParentPortalRecentAttendance {
  id: string;
  studentName: string;
  className: string;
  subjectName: string;
  date: string;
  checkInTime: string | null;
  status: "hadir" | "terlambat" | "izin" | "sakit" | "tidak_hadir";
  notes: string;
}

export interface ParentPortalAnnouncementItem {
  id: string;
  title: string;
  content: string;
  priority: "normal" | "penting";
  targetClassName: string;
  authorName: string;
  createdAt: string;
}

export interface ParentPortalFeed {
  school: {
    schoolName: string;
    schoolAddress: string;
    academicYear: string;
    semester: string;
  };
  parentName: string;
  parentPhone: string;
  children: ParentPortalChildSummary[];
  notifications: ParentNotificationLogItem[];
  announcements?: ParentPortalAnnouncementItem[];
  recentAttendance: ParentPortalRecentAttendance[];
  serverTimestamp: string;
}

export async function fetchParentPortalFeed(
  payload: { parentPhone: string; nis?: string },
  signal?: AbortSignal,
): Promise<ParentPortalFeed> {
  return apiRequest<ParentPortalFeed>("/api/public/parent-portal", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

export interface WhatsAppBotStatus {
  state: "disconnected" | "connecting" | "qr" | "connected";
  qrDataUrl: string | null;
  connectedNumber: string | null;
  connectedName: string | null;
  lastError: string | null;
  updatedAt: string;
}

export async function fetchWhatsAppStatus(
  signal?: AbortSignal,
): Promise<WhatsAppBotStatus> {
  return apiRequest<WhatsAppBotStatus>("/api/admin/whatsapp/status", {
    signal,
  });
}

export async function connectWhatsAppApi(): Promise<WhatsAppBotStatus> {
  return apiRequest<WhatsAppBotStatus>("/api/admin/whatsapp/connect", {
    method: "POST",
  });
}

export async function disconnectWhatsAppApi(): Promise<WhatsAppBotStatus> {
  return apiRequest<WhatsAppBotStatus>("/api/admin/whatsapp/disconnect", {
    method: "POST",
  });
}

export async function sendWhatsAppTestApi(payload: {
  phone: string;
  message?: string;
}): Promise<{ sent: boolean; phone: string; detail: string }> {
  return apiRequest<{ sent: boolean; phone: string; detail: string }>(
    "/api/admin/whatsapp/test",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export type AnnouncementPriority = "normal" | "penting";

export interface SchoolAnnouncementItem {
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

export async function fetchAnnouncements(
  role: "admin" | "guru",
  signal?: AbortSignal,
): Promise<SchoolAnnouncementItem[]> {
  const endpoint =
    role === "admin" ? "/api/admin/announcements" : "/api/guru/announcements";
  return apiRequest<SchoolAnnouncementItem[]>(endpoint, { signal });
}

export async function createAnnouncementApi(
  role: "admin" | "guru",
  payload: {
    title: string;
    content: string;
    priority: AnnouncementPriority;
    targetClassId?: string | null;
    sendToStudents: boolean;
    sendToParentsWa: boolean;
  },
): Promise<SchoolAnnouncementItem> {
  const endpoint =
    role === "admin" ? "/api/admin/announcements" : "/api/guru/announcements";
  return apiRequest<SchoolAnnouncementItem>(endpoint, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function deleteAnnouncementApi(
  role: "admin" | "guru",
  id: string,
): Promise<{ deleted: boolean; id: string }> {
  const base =
    role === "admin" ? "/api/admin/announcements" : "/api/guru/announcements";
  return apiRequest<{ deleted: boolean; id: string }>(
    `${base}/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}
