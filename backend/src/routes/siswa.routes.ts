import { Router } from "express";
import {
  siswaActiveSessionsController,
  siswaAttendanceHistoryController,
  siswaCheckInController,
  siswaDashboardController,
  siswaEnrollFaceController,
  siswaMarkAllNotificationsReadController,
  siswaMarkNotificationReadController,
  siswaMeController,
  siswaNotificationsController,
  siswaSchedulesController,
  siswaStatisticsController,
  siswaUpdateProfileController,
} from "../controllers/siswa.controller.js";
import {
  listSiswaTasksController,
  submitSiswaTaskController,
} from "../controllers/task.controller.js";
import { listSiswaAnnouncementsController } from "../controllers/announcement.controller.js";
import {
  listSiswaLeaveRequestsController,
  submitSiswaLeaveRequestController,
} from "../controllers/leave.controller.js";
import { authenticate } from "../middleware/auth.js";
import { requireRole } from "../middleware/role.js";
import { validateRequest } from "../middleware/validate.js";
import {
  siswaCheckInSchema,
  siswaFaceEnrollSchema,
  siswaHistoryQuerySchema,
  siswaNotificationParamSchema,
  siswaScheduleQuerySchema,
  siswaUpdateProfileSchema,
} from "../validators/siswa.validator.js";
import {
  submitSiswaTaskSchema,
  taskIdParamSchema,
} from "../validators/task.validator.js";
import { createLeaveRequestSchema } from "../validators/leave.validator.js";

const router = Router();

// Seluruh endpoint /api/siswa/* hanya boleh diakses oleh akun dengan role 'siswa' (Mobile SIPSI Student)
router.use(authenticate, requireRole("siswa"));

router.get("/me", siswaMeController);
router.patch(
  "/profile",
  validateRequest({ body: siswaUpdateProfileSchema }),
  siswaUpdateProfileController,
);
router.get("/dashboard", siswaDashboardController);
router.get(
  "/schedules",
  validateRequest({ query: siswaScheduleQuerySchema }),
  siswaSchedulesController,
);
router.get("/sessions/active", siswaActiveSessionsController);
router.post(
  "/face/enroll",
  validateRequest({ body: siswaFaceEnrollSchema }),
  siswaEnrollFaceController,
);
router.post(
  "/attendance/check-in",
  validateRequest({ body: siswaCheckInSchema }),
  siswaCheckInController,
);
router.get(
  "/attendance/history",
  validateRequest({ query: siswaHistoryQuerySchema }),
  siswaAttendanceHistoryController,
);
router.get("/statistics", siswaStatisticsController);
router.get("/notifications", siswaNotificationsController);
router.patch("/notifications/read-all", siswaMarkAllNotificationsReadController);
router.patch(
  "/notifications/:id/read",
  validateRequest({ params: siswaNotificationParamSchema }),
  siswaMarkNotificationReadController,
);

// Pengumpulan Tugas Siswa (Mobile)
router.get("/tasks", listSiswaTasksController);
router.post(
  "/tasks/:id/submit",
  validateRequest({ params: taskIdParamSchema, body: submitSiswaTaskSchema }),
  submitSiswaTaskController,
);

// Pengajuan Izin & Sakit Siswa (Mobile)
router.get("/leave-requests", listSiswaLeaveRequestsController);
router.post(
  "/leave-requests",
  validateRequest({ body: createLeaveRequestSchema }),
  submitSiswaLeaveRequestController,
);

// Pengumuman Sekolah untuk Siswa
router.get("/announcements", listSiswaAnnouncementsController);

export default router;
