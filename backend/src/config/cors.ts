import type { CorsOptions } from "cors";
import { env } from "./env.js";

export const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    // Izinkan request non-browser (Mobile Flutter/Android, curl, Postman, server-to-server)
    if (!origin) {
      callback(null, true);
      return;
    }

    if (env.corsOriginList.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(
      new Error(`Origin "${origin}" tidak diizinkan oleh kebijakan CORS SIPSI.`),
    );
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Accept", "X-Requested-With"],
  exposedHeaders: ["X-Request-Id"],
  maxAge: 600,
};
