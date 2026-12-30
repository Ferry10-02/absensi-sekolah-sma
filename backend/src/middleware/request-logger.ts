import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";

export function requestLogger(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const requestId = crypto.randomUUID().slice(0, 8);
  const startMs = Date.now();
  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  res.on("finish", () => {
    if (env.NODE_ENV === "test") return;
    const durationMs = Date.now() - startMs;
    const actor = req.user ? `${req.user.role}:${req.user.id.slice(0, 8)}` : "anon";
    console.info(
      `[${new Date().toISOString()}] [${requestId}] ${req.method} ${req.originalUrl} ${res.statusCode} ${durationMs}ms (${actor})`,
    );
  });

  next();
}
