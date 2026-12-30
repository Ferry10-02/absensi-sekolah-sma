import { Router } from "express";
import {
  guruAttendanceController,
  guruClassesController,
  guruDashboardController,
  guruProfileController,
  guruSchedulesController,
  guruStudentsController,
  guruSubjectsController,
  updateGuruProfileController,
} from "../controllers/guru.controller.js";
import {
  dailyReportController,
  monthlyReportController,
  summaryReportController,
} from "../controllers/report.controller.js";
import {
  createSessionController,
  finishSessionController,
  getSessionDetailController,
  getSessionStudentsController,
  listSessionsController,
  saveSessionAttendanceController,
  startSessionController,
} from "../controllers/session.controller.js";
import {
  aiGradeAllSubmissionsController,
  aiGradeSubmissionController,
  createGuruTaskController,
  deleteGuruTaskController,
  finalizeGuruGradeController,
  getGuruTaskSubmissionsController,
  listGuruTasksController,
  shareAllTaskGradesController,
  toggleShareSingleGradeController,
  updateGuruTaskController,
} from "../controllers/task.controller.js";
import { getSchoolSettingsController } from "../controllers/admin-attendance.controller.js";
import {
  createAnnouncementController,
  deleteAnnouncementController,
  listGuruAnnouncementsController,
} from "../controllers/announcement.controller.js";
import {
  listGuruLeaveRequestsController,
  reviewGuruLeaveRequestController,
} from "../controllers/leave.controller.js";
import {
  listGuruParentNotificationsController,
  listMyNotificationsController,
  markAllMyNotificationsReadController,
  markParentNotificationSentController,
} from "../controllers/parent-notification.controller.js";
import { authenticate } from "../middleware/auth.js";
import { requireRole } from "../middleware/role.js";
import { validateRequest } from "../middleware/validate.js";
import {
  dashboardRangeQuerySchema,
  paginationQuerySchema,
  uuidParamSchema,
} from "../validators/common.validator.js";
import {
  guruAttendanceQuerySchema,
  guruReportQuerySchema,
  updateGuruProfileSchema,
} from "../validators/guru.validator.js";
import {
  createSessionSchema,
  saveAttendanceSchema,
  sessionListQuerySchema,
  startSessionSchema,
} from "../validators/session.validator.js";
import {
  createTaskSchema,
  gradeSubmissionSchema,
  shareSubmissionSchema,
  taskIdParamSchema,
  taskStudentParamSchema,
  updateTaskSchema,
} from "../validators/task.validator.js";
import {
  createAnnouncementSchema,
  leaveListQuerySchema,
  parentNotifQuerySchema,
  reviewLeaveRequestSchema,
} from "../validators/leave.validator.js";

const router = Router();

// Seluruh endpoint /api/guru/* hanya boleh diakses oleh akun dengan role 'guru'
router.use(authenticate, requireRole("guru"));

// Dashboard & Profil Guru
router.get(
  "/dashboard",
  validateRequest({ query: dashboardRangeQuerySchema }),
  guruDashboardController,
);
router.get("/profile", guruProfileController);
router.patch(
  "/profile",
  validateRequest({ body: updateGuruProfileSchema }),
  updateGuruProfileController,
);

// Modul Akademik Guru
router.get("/schedules", guruSchedulesController);
router.get("/classes", guruClassesController);
router.get("/subjects", guruSubjectsController);
router.get(
  "/students",
  validateRequest({ query: paginationQuerySchema }),
  guruStudentsController,
);

// Rekap Kehadiran Guru (termasuk alias /attendance/recap untuk kompatibilitas web)
router.get(
  "/attendance",
  validateRequest({ query: guruAttendanceQuerySchema }),
  guruAttendanceController,
);
router.get(
  "/attendance/recap",
  validateRequest({ query: guruAttendanceQuerySchema }),
  guruAttendanceController,
);

// Sesi Absensi Guru
router.get(
  "/sessions",
  validateRequest({ query: sessionListQuerySchema }),
  listSessionsController,
);
router.post(
  "/sessions",
  validateRequest({ body: createSessionSchema }),
  createSessionController,
);
router.get(
  "/sessions/:id",
  validateRequest({ params: uuidParamSchema }),
  getSessionDetailController,
);
router.patch(
  "/sessions/:id/start",
  validateRequest({ params: uuidParamSchema, body: startSessionSchema }),
  startSessionController,
);
router.patch(
  "/sessions/:id/finish",
  validateRequest({ params: uuidParamSchema }),
  finishSessionController,
);
router.get(
  "/sessions/:id/students",
  validateRequest({ params: uuidParamSchema }),
  getSessionStudentsController,
);
router.put(
  "/sessions/:id/attendance",
  validateRequest({ params: uuidParamSchema, body: saveAttendanceSchema }),
  saveSessionAttendanceController,
);

// Laporan Guru
router.get(
  "/reports/daily",
  validateRequest({ query: guruReportQuerySchema }),
  dailyReportController,
);
router.get(
  "/reports/monthly",
  validateRequest({ query: guruReportQuerySchema }),
  monthlyReportController,
);
router.get(
  "/reports/summary",
  validateRequest({ query: guruReportQuerySchema }),
  summaryReportController,
);

// Modul Pengumpulan Tugas & AI Koreksi Guru
router.get("/tasks", listGuruTasksController);
router.post(
  "/tasks",
  validateRequest({ body: createTaskSchema }),
  createGuruTaskController,
);
router.put(
  "/tasks/:id",
  validateRequest({ params: taskIdParamSchema, body: updateTaskSchema }),
  updateGuruTaskController,
);
router.delete(
  "/tasks/:id",
  validateRequest({ params: taskIdParamSchema }),
  deleteGuruTaskController,
);
router.get(
  "/tasks/:id/submissions",
  validateRequest({ params: taskIdParamSchema }),
  getGuruTaskSubmissionsController,
);
router.post(
  "/tasks/:id/ai-grade-all",
  validateRequest({ params: taskIdParamSchema }),
  aiGradeAllSubmissionsController,
);
router.post(
  "/tasks/:id/share-all",
  validateRequest({ params: taskIdParamSchema }),
  shareAllTaskGradesController,
);
router.post(
  "/tasks/:id/submissions/:studentId/ai-grade",
  validateRequest({ params: taskStudentParamSchema }),
  aiGradeSubmissionController,
);
router.put(
  "/tasks/:id/submissions/:studentId/grade",
  validateRequest({ params: taskStudentParamSchema, body: gradeSubmissionSchema }),
  finalizeGuruGradeController,
);
router.patch(
  "/tasks/:id/submissions/:studentId/share",
  validateRequest({
    params: taskStudentParamSchema,
    body: shareSubmissionSchema,
  }),
  toggleShareSingleGradeController,
);

// Pengajuan Izin / Sakit Siswa & Pengaturan Sekolah (Read-Only)
router.get(
  "/leave-requests",
  validateRequest({ query: leaveListQuerySchema }),
  listGuruLeaveRequestsController,
);
router.patch(
  "/leave-requests/:id/review",
  validateRequest({ params: uuidParamSchema, body: reviewLeaveRequestSchema }),
  reviewGuruLeaveRequestController,
);
router.get("/settings", getSchoolSettingsController);

// Notifikasi Orang Tua kelas yang diampu Guru
router.get(
  "/parent-notifications",
  validateRequest({ query: parentNotifQuerySchema }),
  listGuruParentNotificationsController,
);
router.patch(
  "/parent-notifications/:id/mark-sent",
  validateRequest({ params: uuidParamSchema }),
  markParentNotificationSentController,
);

// Notifikasi Lonceng Live Guru
router.get("/notifications", listMyNotificationsController);
router.patch("/notifications/read-all", markAllMyNotificationsReadController);

// Pengumuman Kelas oleh Guru
router.get("/announcements", listGuruAnnouncementsController);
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
