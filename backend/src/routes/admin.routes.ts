import { Router } from "express";
import {
  adminDashboardController,
  createAdminAssignmentController,
  createAdminClassController,
  createAdminScheduleController,
  createAdminStudentController,
  createAdminSubjectController,
  createAdminTeacherController,
  deleteAdminAssignmentController,
  deleteAdminClassController,
  deleteAdminScheduleController,
  deleteAdminStudentController,
  deleteAdminSubjectController,
  deleteAdminTeacherController,
  getAdminProfileController,
  listAdminClassesController,
  listAdminSchedulesController,
  listAdminStudentsController,
  listAdminSubjectsController,
  listAdminTeachersController,
  resetAdminStudentPasswordController,
  resetAdminTeacherPasswordController,
  updateAdminClassController,
  updateAdminProfileController,
  updateAdminScheduleController,
  updateAdminStudentController,
  updateAdminSubjectController,
  updateAdminTeacherController,
} from "../controllers/admin.controller.js";
import {
  adminAttendanceRecapController,
  adminReportSummaryController,
  adminSessionsListController,
  getSchoolSettingsController,
  updateSchoolSettingsController,
} from "../controllers/admin-attendance.controller.js";
import {
  createAnnouncementController,
  deleteAnnouncementController,
  listAdminAnnouncementsController,
} from "../controllers/announcement.controller.js";
import {
  listAdminLeaveRequestsController,
  reviewAdminLeaveRequestController,
} from "../controllers/leave.controller.js";
import {
  connectWhatsAppController,
  disconnectWhatsAppController,
  getWhatsAppStatusController,
  listAdminParentNotificationsController,
  listMyNotificationsController,
  markAllMyNotificationsReadController,
  markParentNotificationSentController,
  sendManualAdminParentNotificationController,
  sendWhatsAppTestController,
} from "../controllers/parent-notification.controller.js";
import { authenticate } from "../middleware/auth.js";
import { requireRole } from "../middleware/role.js";
import { validateRequest } from "../middleware/validate.js";
import {
  adminClassesQuerySchema,
  adminSchedulesQuerySchema,
  adminStudentsQuerySchema,
  adminSubjectsQuerySchema,
  adminTeachersQuerySchema,
  createAssignmentSchema,
  createClassSchema,
  createScheduleSchema,
  createStudentSchema,
  createSubjectSchema,
  createTeacherSchema,
  resetUserPasswordSchema,
  updateAdminProfileSchema,
  updateClassSchema,
  updateScheduleSchema,
  updateStudentSchema,
  updateSubjectSchema,
  updateTeacherSchema,
} from "../validators/admin.validator.js";
import {
  dashboardRangeQuerySchema,
  uuidParamSchema,
} from "../validators/common.validator.js";
import {
  adminAttendanceQuerySchema,
  adminManualParentNotifSchema,
  adminReportQuerySchema,
  adminSessionsQuerySchema,
  createAnnouncementSchema,
  leaveListQuerySchema,
  parentNotifQuerySchema,
  reviewLeaveRequestSchema,
  updateSchoolSettingsSchema,
  whatsappTestMessageSchema,
} from "../validators/leave.validator.js";

const router = Router();

router.use(authenticate, requireRole("admin"));

router.get(
  "/dashboard",
  validateRequest({ query: dashboardRangeQuerySchema }),
  adminDashboardController,
);

// Data Guru
router.get(
  "/teachers",
  validateRequest({ query: adminTeachersQuerySchema }),
  listAdminTeachersController,
);
router.post(
  "/teachers",
  validateRequest({ body: createTeacherSchema }),
  createAdminTeacherController,
);
router.put(
  "/teachers/:id",
  validateRequest({ params: uuidParamSchema, body: updateTeacherSchema }),
  updateAdminTeacherController,
);
router.delete(
  "/teachers/:id",
  validateRequest({ params: uuidParamSchema }),
  deleteAdminTeacherController,
);
router.post(
  "/teachers/:id/reset-password",
  validateRequest({ params: uuidParamSchema, body: resetUserPasswordSchema }),
  resetAdminTeacherPasswordController,
);

// Data Siswa
router.get(
  "/students",
  validateRequest({ query: adminStudentsQuerySchema }),
  listAdminStudentsController,
);
router.post(
  "/students",
  validateRequest({ body: createStudentSchema }),
  createAdminStudentController,
);
router.put(
  "/students/:id",
  validateRequest({ params: uuidParamSchema, body: updateStudentSchema }),
  updateAdminStudentController,
);
router.delete(
  "/students/:id",
  validateRequest({ params: uuidParamSchema }),
  deleteAdminStudentController,
);
router.post(
  "/students/:id/reset-password",
  validateRequest({ params: uuidParamSchema, body: resetUserPasswordSchema }),
  resetAdminStudentPasswordController,
);

// Data Kelas
router.get(
  "/classes",
  validateRequest({ query: adminClassesQuerySchema }),
  listAdminClassesController,
);
router.post(
  "/classes",
  validateRequest({ body: createClassSchema }),
  createAdminClassController,
);
router.put(
  "/classes/:id",
  validateRequest({ params: uuidParamSchema, body: updateClassSchema }),
  updateAdminClassController,
);
router.delete(
  "/classes/:id",
  validateRequest({ params: uuidParamSchema }),
  deleteAdminClassController,
);

// Mata Pelajaran
router.get(
  "/subjects",
  validateRequest({ query: adminSubjectsQuerySchema }),
  listAdminSubjectsController,
);
router.post(
  "/subjects",
  validateRequest({ body: createSubjectSchema }),
  createAdminSubjectController,
);
router.put(
  "/subjects/:id",
  validateRequest({ params: uuidParamSchema, body: updateSubjectSchema }),
  updateAdminSubjectController,
);
router.delete(
  "/subjects/:id",
  validateRequest({ params: uuidParamSchema }),
  deleteAdminSubjectController,
);

// Jadwal Pelajaran
router.get(
  "/schedules",
  validateRequest({ query: adminSchedulesQuerySchema }),
  listAdminSchedulesController,
);
router.post(
  "/schedules",
  validateRequest({ body: createScheduleSchema }),
  createAdminScheduleController,
);
router.put(
  "/schedules/:id",
  validateRequest({ params: uuidParamSchema, body: updateScheduleSchema }),
  updateAdminScheduleController,
);
router.delete(
  "/schedules/:id",
  validateRequest({ params: uuidParamSchema }),
  deleteAdminScheduleController,
);

// Penugasan Guru <-> Kelas <-> Mapel
router.post(
  "/assignments",
  validateRequest({ body: createAssignmentSchema }),
  createAdminAssignmentController,
);
router.delete(
  "/assignments/:id",
  validateRequest({ params: uuidParamSchema }),
  deleteAdminAssignmentController,
);

// Monitoring Sesi, Rekap, Laporan, Pengajuan Izin & Pengaturan Sekolah (Admin)
router.get(
  "/sessions",
  validateRequest({ query: adminSessionsQuerySchema }),
  adminSessionsListController,
);
router.get(
  "/attendance",
  validateRequest({ query: adminAttendanceQuerySchema }),
  adminAttendanceRecapController,
);
router.get(
  "/reports/summary",
  validateRequest({ query: adminReportQuerySchema }),
  adminReportSummaryController,
);
router.get(
  "/leave-requests",
  validateRequest({ query: leaveListQuerySchema }),
  listAdminLeaveRequestsController,
);
router.patch(
  "/leave-requests/:id/review",
  validateRequest({ params: uuidParamSchema, body: reviewLeaveRequestSchema }),
  reviewAdminLeaveRequestController,
);
router.get("/settings", getSchoolSettingsController);
router.put(
  "/settings",
  validateRequest({ body: updateSchoolSettingsSchema }),
  updateSchoolSettingsController,
);

// Notifikasi Orang Tua Saat Absensi (Admin)
router.get(
  "/parent-notifications",
  validateRequest({ query: parentNotifQuerySchema }),
  listAdminParentNotificationsController,
);
router.post(
  "/parent-notifications/send",
  validateRequest({ body: adminManualParentNotifSchema }),
  sendManualAdminParentNotificationController,
);
router.patch(
  "/parent-notifications/:id/mark-sent",
  validateRequest({ params: uuidParamSchema }),
  markParentNotificationSentController,
);

// Notifikasi Lonceng Live Admin
router.get("/notifications", listMyNotificationsController);
router.patch("/notifications/read-all", markAllMyNotificationsReadController);

// Profil Administrator
router.get("/profile", getAdminProfileController);
router.patch(
  "/profile",
  validateRequest({ body: updateAdminProfileSchema }),
  updateAdminProfileController,
);

// Koneksi WhatsApp Sekolah Otomatis (Multi-Device QR — Tanpa Gateway Berbayar)
router.get("/whatsapp/status", getWhatsAppStatusController);
router.post("/whatsapp/connect", connectWhatsAppController);
router.post("/whatsapp/disconnect", disconnectWhatsAppController);
router.post(
  "/whatsapp/test",
  validateRequest({ body: whatsappTestMessageSchema }),
  sendWhatsAppTestController,
);

// Pengumuman Sekolah (Broadcast HP Siswa + WhatsApp Orang Tua)
router.get("/announcements", listAdminAnnouncementsController);
router.post(
  "/announcements",
  validateRequest({ body: createAnnouncementSchema }),
  createAnnouncementController,
);
router.delete(
  "/announcements/:id",
  validateRequest({ params: uuidParamSchema }),
  deleteAnnouncementController,
);

export default router;
