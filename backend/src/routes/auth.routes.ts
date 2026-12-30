import { Router } from "express";
import {
  changePasswordController,
  loginController,
  logoutController,
  meController,
  refreshTokenController,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.js";
import { authRateLimiter } from "../middleware/rate-limit.js";
import { validateRequest } from "../middleware/validate.js";
import {
  changePasswordSchema,
  loginSchema,
  refreshTokenSchema,
} from "../validators/auth.validator.js";

const router = Router();

router.post(
  "/login",
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  loginController,
);

router.post(
  "/refresh",
  authRateLimiter,
  validateRequest({ body: refreshTokenSchema }),
  refreshTokenController,
);

router.post("/logout", logoutController);

router.get("/me", authenticate, meController);

router.post(
  "/change-password",
  authenticate,
  validateRequest({ body: changePasswordSchema }),
  changePasswordController,
);

export default router;
