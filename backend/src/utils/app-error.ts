export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function badRequest(message: string, details?: unknown): AppError {
  return new AppError(400, "BAD_REQUEST", message, details);
}

export function unauthorized(
  message = "Autentikasi diperlukan. Silakan login terlebih dahulu.",
): AppError {
  return new AppError(401, "UNAUTHORIZED", message);
}

export function forbidden(
  message = "Anda tidak memiliki izin untuk mengakses sumber daya ini.",
): AppError {
  return new AppError(403, "FORBIDDEN", message);
}

export function notFound(message = "Data tidak ditemukan."): AppError {
  return new AppError(404, "NOT_FOUND", message);
}

export function conflict(message: string, details?: unknown): AppError {
  return new AppError(409, "CONFLICT", message, details);
}
