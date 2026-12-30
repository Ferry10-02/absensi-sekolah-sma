import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import {
  invalidateAuthCacheByProfileId,
  invalidateAuthCacheByToken,
  primeAuthCache,
} from "../middleware/auth.js";
import { recordAuditLog } from "../services/audit.service.js";
import {
  changeUserPassword,
  loginWithEmailPassword,
  refreshSessionWithToken,
} from "../services/auth.service.js";
import { unauthorized } from "../utils/app-error.js";
import { sendSuccess } from "../utils/response.js";

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { email, password, remember } = req.body as {
      email: string;
      password: string;
      remember?: boolean;
    };

    const result = await loginWithEmailPassword(email, password);
    primeAuthCache(result.accessToken, result.user);

    // Cookie HttpOnly untuk portal Web (React)
    // Gunakan SameSite=None; Secure di production/HTTPS agar cookie tetap dikirim lintas domain (Vercel <-> Railway)
    const isSecureCookie =
      env.AUTH_COOKIE_SECURE || env.NODE_ENV === "production";
    res.cookie(env.AUTH_COOKIE_NAME, result.accessToken, {
      httpOnly: true,
      secure: isSecureCookie,
      sameSite: isSecureCookie ? "none" : "lax",
      path: "/",
      maxAge: (remember ? 7 * 24 * 60 * 60 : result.expiresIn) * 1000,
    });

    void recordAuditLog({
      req,
      actorProfileId: result.user.id,
      actorRole: result.user.role,
      action: "AUTH_LOGIN",
      entityType: "auth",
      entityId: result.user.id,
    });

    sendSuccess(
      res,
      {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        tokenType: "Bearer",
        expiresIn: result.expiresIn,
      },
      {
        message: "Login berhasil.",
        extra: { user: result.user },
      },
    );
  } catch (err) {
    next(err);
  }
}

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const isSecureCookie =
      env.AUTH_COOKIE_SECURE || env.NODE_ENV === "production";
    res.clearCookie(env.AUTH_COOKIE_NAME, {
      httpOnly: true,
      secure: isSecureCookie,
      sameSite: isSecureCookie ? "none" : "lax",
      path: "/",
    });

    invalidateAuthCacheByToken(req.accessToken);
    if (req.user) {
      invalidateAuthCacheByProfileId(req.user.id);
      void recordAuditLog({
        req,
        action: "AUTH_LOGOUT",
        entityType: "auth",
        entityId: req.user.id,
      });
    }

    sendSuccess(res, { loggedOut: true }, { message: "Logout berhasil." });
  } catch (err) {
    next(err);
  }
}

export async function meController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      next(unauthorized());
      return;
    }

    sendSuccess(res, req.user, {
      extra: { user: req.user },
    });
  } catch (err) {
    next(err);
  }
}

export async function changePasswordController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      next(unauthorized());
      return;
    }

    const { currentPassword, newPassword } = req.body as {
      currentPassword: string;
      newPassword: string;
    };

    await changeUserPassword(
      req.user.email,
      req.user.id,
      currentPassword,
      newPassword,
    );

    await recordAuditLog({
      req,
      action: "AUTH_CHANGE_PASSWORD",
      entityType: "profiles",
      entityId: req.user.id,
    });

    sendSuccess(
      res,
      { updated: true },
      { message: "Kata sandi berhasil diperbarui." },
    );
  } catch (err) {
    next(err);
  }
}

export async function refreshTokenController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { refreshToken } = req.body as { refreshToken: string };
    const result = await refreshSessionWithToken(refreshToken);
    primeAuthCache(result.accessToken, result.user);

    sendSuccess(
      res,
      {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        tokenType: "Bearer",
        expiresIn: result.expiresIn,
      },
      {
        message: "Token sesi berhasil diperbarui.",
        extra: { user: result.user },
      },
    );
  } catch (err) {
    next(err);
  }
}
