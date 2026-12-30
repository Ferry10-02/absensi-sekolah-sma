import { Router } from "express";
import { isSupabaseConfigured } from "../config/env.js";
import { adminDashboardController } from "../controllers/admin.controller.js";
import { guruDashboardController } from "../controllers/guru.controller.js";
import { parentPortalLookupController } from "../controllers/parent-notification.controller.js";
import { authenticate } from "../middleware/auth.js";
import { authRateLimiter } from "../middleware/rate-limit.js";
import { requireRole } from "../middleware/role.js";
import { validateRequest } from "../middleware/validate.js";
import { sendSuccess } from "../utils/response.js";
import { dashboardRangeQuerySchema } from "../validators/common.validator.js";
import { parentPortalLookupSchema } from "../validators/leave.validator.js";
import adminRoutes from "./admin.routes.js";
import authRoutes from "./auth.routes.js";
import guruRoutes from "./guru.routes.js";
import siswaRoutes from "./siswa.routes.js";

const router = Router();

// Health check publik (tanpa pernah membocorkan kredensial/secret key)
router.get("/health", (_req, res) => {
  sendSuccess(res, {
    service: "sipsi-absensi-backend",
    status: "ok",
    supabaseConfigured: isSupabaseConfigured(),
    mlServiceConfigured: Boolean(process.env.ML_SERVICE_URL?.trim()),
    timestamp: new Date().toISOString(),
  });
});

router.use("/auth", authRoutes);
router.use("/admin", adminRoutes);
router.use("/guru", guruRoutes);
router.use("/siswa", siswaRoutes);

// Portal Pantau Orang Tua / Wali (berdasarkan No. HP Orang Tua yang dicantumkan Admin)
router.post(
  "/public/parent-portal",
  authRateLimiter,
  validateRequest({ body: parentPortalLookupSchema }),
  parentPortalLookupController,
);

// Alias kompatibilitas dengan kontrak dashboard frontend (/api/dashboard/:role)
router.get(
  "/dashboard/admin",
  authenticate,
  requireRole("admin"),
  validateRequest({ query: dashboardRangeQuerySchema }),
  adminDashboardController,
);
router.get(
  "/dashboard/guru",
  authenticate,
  requireRole("guru"),
  validateRequest({ query: dashboardRangeQuerySchema }),
  guruDashboardController,
);

export default router;
