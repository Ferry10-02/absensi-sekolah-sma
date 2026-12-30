import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import type { ApiErrorResponse } from "../types/api.js";
import { AppError } from "../utils/app-error.js";

export function notFoundHandler(req: Request, res: Response): void {
  const body: ApiErrorResponse = {
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
    },
    requestId: req.requestId,
  };
  res.status(404).json(body);
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ZodError) {
    const fieldErrors = err.flatten().fieldErrors;
    const firstIssue = err.issues[0]?.message ?? "Data request tidak valid.";
    const body: ApiErrorResponse = {
      success: false,
      message: firstIssue,
      error: {
        code: "VALIDATION_ERROR",
        message: firstIssue,
        details: fieldErrors,
      },
      requestId: req.requestId,
    };
    res.status(400).json(body);
    return;
  }

  if (err instanceof AppError) {
    const body: ApiErrorResponse = {
      success: false,
      message: err.message,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
      requestId: req.requestId,
    };
    res.status(err.statusCode).json(body);
    return;
  }

  // Tangani error spesifik PostgreSQL / Supabase
  const pgErr = err as { code?: string; message?: string; details?: string };
  if (pgErr?.code === "23505") {
    res.status(409).json({
      success: false,
      message:
        "Data duplikat terdeteksi (mis. sesi atau presensi untuk data tersebut sudah ada).",
      error: {
        code: "DUPLICATE_RECORD",
        message:
          "Data duplikat terdeteksi (mis. sesi atau presensi untuk data tersebut sudah ada).",
      },
      requestId: req.requestId,
    } satisfies ApiErrorResponse);
    return;
  }

  if (pgErr?.code === "P0001") {
    res.status(409).json({
      success: false,
      message: pgErr.message ?? "Operasi ditolak oleh aturan integritas data.",
      error: {
        code: "BUSINESS_RULE_VIOLATION",
        message: pgErr.message ?? "Operasi ditolak oleh aturan integritas data.",
      },
      requestId: req.requestId,
    } satisfies ApiErrorResponse);
    return;
  }

  if (env.NODE_ENV !== "test") {
    console.error(`[SIPSI Error] [${req.requestId ?? "-"}]`, err);
  }

  const safeMessage =
    env.NODE_ENV === "development" && err instanceof Error
      ? err.message
      : "Terjadi kesalahan internal pada server SIPSI.";

  res.status(500).json({
    success: false,
    message: safeMessage,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: safeMessage,
    },
    requestId: req.requestId,
  } satisfies ApiErrorResponse);
}
