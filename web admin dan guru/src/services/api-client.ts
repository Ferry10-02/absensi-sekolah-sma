export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ""
)
  .trim()
  .replace(/\/+$/, "");

export const IS_API_CONFIGURED = Boolean(API_BASE_URL);

/**
 * Membangun URL endpoint backend secara aman.
 * Mendukung VITE_API_BASE_URL baik berakhiran "/api" maupun tanpa "/api".
 */
export function buildApiUrl(apiPath: string): string {
  const normalizedPath = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  if (API_BASE_URL.endsWith("/api") && normalizedPath.startsWith("/api/")) {
    return `${API_BASE_URL}${normalizedPath.slice(4)}`;
  }
  return `${API_BASE_URL}${normalizedPath}`;
}

const ACCESS_TOKEN_KEY = "sipsi_web_access_token";

export function getStoredAccessToken(): string | null {
  try {
    return (
      sessionStorage.getItem(ACCESS_TOKEN_KEY) ??
      localStorage.getItem(ACCESS_TOKEN_KEY)
    );
  } catch {
    return null;
  }
}

export function setStoredAccessToken(token: string, persist: boolean): void {
  try {
    sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
    if (persist) {
      localStorage.setItem(ACCESS_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(ACCESS_TOKEN_KEY);
    }
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

export function clearStoredAccessToken(): void {
  try {
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(ACCESS_TOKEN_KEY);
  } catch {
    // Abaikan jika storage tidak tersedia
  }
}

export async function apiRequest<T>(
  apiPath: string,
  init?: RequestInit,
): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  const token = getStoredAccessToken();
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(buildApiUrl(apiPath), {
    ...init,
    credentials: "include",
    headers,
  });

  if (!response.ok) {
    const errBody = (await response.json().catch(() => ({}))) as {
      message?: string;
      error?: { message?: string };
    };
    throw new Error(
      errBody.message ??
        errBody.error?.message ??
        `Permintaan ke server gagal (HTTP ${response.status}).`,
    );
  }

  const json = (await response.json()) as { data?: T } & T;
  return (json.data !== undefined ? json.data : json) as T;
}
