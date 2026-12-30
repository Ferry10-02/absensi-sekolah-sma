import rateLimit from "express-rate-limit";
import { env } from "../config/env.js";

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === "production" ? 300 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === "test",
  message: {
    success: false,
    message: "Terlalu banyak permintaan. Coba beberapa saat lagi.",
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Terlalu banyak permintaan. Coba beberapa saat lagi.",
    },
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === "production" ? 20 : 100,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === "test",
  message: {
    success: false,
    message: "Terlalu banyak percobaan login. Silakan tunggu beberapa menit.",
    error: {
      code: "AUTH_RATE_LIMITED",
      message: "Terlalu banyak percobaan login. Silakan tunggu beberapa menit.",
    },
  },
});
