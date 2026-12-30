export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  message?: string;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  message: string;
  requestId?: string;
}

export type AttendanceStatus =
  | "hadir"
  | "terlambat"
  | "izin"
  | "sakit"
  | "tidak_hadir";

export type AttendanceSessionStatus =
  | "belum_dimulai"
  | "berlangsung"
  | "selesai";

export type VerificationMethod = "gps_wajah" | "manual_guru" | "belum_absen";
