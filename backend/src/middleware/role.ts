import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "../types/auth.js";
import { forbidden, unauthorized } from "../utils/app-error.js";

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized());
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        forbidden(
          `Akses ditolak. Endpoint ini hanya tersedia untuk peran: ${allowedRoles.join(", ")}.`,
        ),
      );
      return;
    }

    if (req.user.role === "guru" && !req.user.teacherId) {
      next(
        forbidden(
          "Akun guru belum memiliki profil pendidik yang terdaftar pada tabel teachers.",
        ),
      );
      return;
    }

    if (req.user.role === "siswa" && !req.user.studentId) {
      next(
        forbidden(
          "Akun siswa belum terdaftar pada tabel students. Hubungi admin sekolah.",
        ),
      );
      return;
    }

    next();
  };
}
