import type { Response } from "express";
import type { ApiSuccessResponse, PaginationMeta } from "../types/api.js";

export function sendSuccess<T>(
  res: Response,
  data: T,
  options?: {
    statusCode?: number;
    message?: string;
    meta?: PaginationMeta;
    extra?: Record<string, unknown>;
  },
): Response {
  const payload: ApiSuccessResponse<T> & Record<string, unknown> = {
    success: true,
    ...(options?.message ? { message: options.message } : {}),
    data,
    ...(options?.meta ? { meta: options.meta } : {}),
    ...(options?.extra ?? {}),
  };

  return res.status(options?.statusCode ?? 200).json(payload);
}

export function buildPaginationMeta(
  page: number,
  limit: number,
  total: number,
): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
