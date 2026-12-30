import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  API_BASE_URL,
  buildApiUrl,
  clearStoredAccessToken,
  getStoredAccessToken,
  setStoredAccessToken,
} from "@/services/api-client";
import {
  AuthContext,
  type AuthContextValue,
  type AuthStatus,
  type LoginPayload,
  type SipsiUser,
} from "./auth-store";

const DEV_SESSION_KEY = "sipsi_dev_auth_session";
const AUTH_SYNC_KEY = "sipsi_auth_sync_ts";

function notifyAuthChanged() {
  try {
    localStorage.setItem(AUTH_SYNC_KEY, String(Date.now()));
  } catch {
    // Abaikan jika localStorage tidak tersedia
  }
}

const IS_DEV_PREVIEW_MODE = Boolean(import.meta.env.DEV && !API_BASE_URL);

const DEV_DEMO_ACCOUNTS: Record<string, { password: string; user: SipsiUser }> =
  {
    "admin@sipsi.sch.id": {
      password: "admin123",
      user: {
        id: "dev-admin-01",
        name: "Drs. Hendra Wijaya",
        email: "admin@sipsi.sch.id",
        role: "admin",
        nip: "19780514 200501 1 004",
        title: "Admin Tata Usaha",
      },
    },
    "guru@sipsi.sch.id": {
      password: "guru123",
      user: {
        id: "dev-guru-01",
        name: "Siti Rahmawati, S.Pd.",
        email: "guru@sipsi.sch.id",
        role: "guru",
        nip: "19860921 201101 2 011",
        title: "Guru Matematika",
      },
    },
  };

function readStoredDevSession(): SipsiUser | null {
  try {
    const raw =
      sessionStorage.getItem(DEV_SESSION_KEY) ??
      localStorage.getItem(DEV_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SipsiUser>;
    if (
      typeof parsed.id === "string" &&
      typeof parsed.name === "string" &&
      typeof parsed.email === "string" &&
      (parsed.role === "admin" || parsed.role === "guru")
    ) {
      return parsed as SipsiUser;
    }
    return null;
  } catch {
    return null;
  }
}

function saveDevSession(user: SipsiUser, persist: boolean) {
  try {
    const serialized = JSON.stringify(user);
    sessionStorage.setItem(DEV_SESSION_KEY, serialized);
    if (persist) {
      localStorage.setItem(DEV_SESSION_KEY, serialized);
    } else {
      localStorage.removeItem(DEV_SESSION_KEY);
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function clearDevSession() {
  try {
    sessionStorage.removeItem(DEV_SESSION_KEY);
    localStorage.removeItem(DEV_SESSION_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(() => {
    if (API_BASE_URL) return "checking";
    if (IS_DEV_PREVIEW_MODE) {
      return readStoredDevSession() ? "authenticated" : "unauthenticated";
    }
    return "unauthenticated";
  });

  const [user, setUser] = useState<SipsiUser | null>(() =>
    IS_DEV_PREVIEW_MODE ? readStoredDevSession() : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [checkVersion, setCheckVersion] = useState(0);

  useEffect(() => {
    if (!API_BASE_URL) {
      return;
    }

    const controller = new AbortController();

    async function verifySession() {
      setStatus("checking");
      setError(null);

      try {
        const token = getStoredAccessToken();
        const meHeaders: Record<string, string> = { Accept: "application/json" };
        if (token) {
          meHeaders.Authorization = `Bearer ${token}`;
        }
        const response = await fetch(buildApiUrl("/api/auth/me"), {
          method: "GET",
          credentials: "include",
          headers: meHeaders,
          signal: controller.signal,
        });

        if (response.status === 401 || response.status === 403) {
          clearStoredAccessToken();
          setUser(null);
          setStatus("unauthenticated");
          return;
        }

        if (!response.ok) {
          throw new Error(
            `Gagal memeriksa sesi autentikasi (HTTP ${response.status}).`,
          );
        }

        const payload = (await response.json()) as {
          data?: SipsiUser;
          user?: SipsiUser;
        } & Partial<SipsiUser>;
        const resolvedUser =
          payload.user ??
          payload.data ??
          (payload.id && payload.email ? (payload as SipsiUser) : null);

        if (!resolvedUser) {
          setUser(null);
          setStatus("unauthenticated");
          return;
        }

        setUser(resolvedUser);
        setStatus("authenticated");
      } catch (err) {
        if (controller.signal.aborted) return;
        setUser(null);
        setError(
          err instanceof Error
            ? err.message
            : "Tidak dapat terhubung ke server autentikasi SIPSI.",
        );
        setStatus("error");
      }
    }

    void verifySession();

    return () => {
      controller.abort();
    };
  }, [checkVersion]);

  // Sinkronisasi sesi lintas-tab browser: jika tab lain login sebagai peran berbeda (Admin <-> Guru)
  // atau logout, tab ini otomatis memeriksa ulang /api/auth/me agar cookie & tampilan selalu selaras.
  useEffect(() => {
    if (!API_BASE_URL) return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === AUTH_SYNC_KEY) {
        setCheckVersion((prev) => prev + 1);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const retryAuthCheck = useCallback(() => {
    if (API_BASE_URL) {
      setCheckVersion((prev) => prev + 1);
      return;
    }
    const stored = IS_DEV_PREVIEW_MODE ? readStoredDevSession() : null;
    setUser(stored);
    setError(null);
    setStatus(stored ? "authenticated" : "unauthenticated");
  }, []);

  const login = useCallback(async (payload: LoginPayload): Promise<SipsiUser> => {
    const normalizedEmail = payload.email.trim().toLowerCase();

    if (API_BASE_URL) {
      const response = await fetch(buildApiUrl("/api/auth/login"), {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          email: normalizedEmail,
          password: payload.password,
          remember: Boolean(payload.keepLoggedIn),
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        message?: string;
        user?: SipsiUser & { role: string };
        data?: {
          user?: SipsiUser & { role: string };
          accessToken?: string;
        } & Partial<SipsiUser & { role: string }>;
      };

      if (!response.ok) {
        throw new Error(
          body.message ?? "Email atau kata sandi tidak valid. Silakan coba lagi.",
        );
      }

      const rawUser =
        body.user ??
        body.data?.user ??
        (body.data?.id ? (body.data as SipsiUser & { role: string }) : null);

      if (!rawUser) {
        throw new Error("Respons autentikasi server tidak memuat data pengguna.");
      }

      if (rawUser.role !== "admin" && rawUser.role !== "guru") {
        await fetch(buildApiUrl("/api/auth/logout"), {
          method: "POST",
          credentials: "include",
        }).catch(() => undefined);
        throw new Error(
          "Akun siswa tidak dapat masuk ke portal Web. Silakan gunakan aplikasi mobile SIPSI Siswa.",
        );
      }

      const resolvedUser: SipsiUser = {
        ...rawUser,
        role: rawUser.role,
      };

      if (body.data?.accessToken) {
        setStoredAccessToken(body.data.accessToken, Boolean(payload.keepLoggedIn));
      }

      setUser(resolvedUser);
      setError(null);
      setStatus("authenticated");
      notifyAuthChanged();
      return resolvedUser;
    }

    if (IS_DEV_PREVIEW_MODE) {
      const account = DEV_DEMO_ACCOUNTS[normalizedEmail];
      if (!account || account.password !== payload.password) {
        throw new Error(
          "Email atau kata sandi tidak cocok dengan akun pratinjau development.",
        );
      }

      saveDevSession(account.user, Boolean(payload.keepLoggedIn));
      setUser(account.user);
      setError(null);
      setStatus("authenticated");
      return account.user;
    }

    throw new Error(
      "Konfigurasi server backend (VITE_API_BASE_URL) belum tersedia untuk autentikasi.",
    );
  }, []);

  const logout = useCallback(async () => {
    if (API_BASE_URL) {
      try {
        const token = getStoredAccessToken();
        const logoutHeaders: Record<string, string> = {};
        if (token) {
          logoutHeaders.Authorization = `Bearer ${token}`;
        }
        await fetch(buildApiUrl("/api/auth/logout"), {
          method: "POST",
          credentials: "include",
          headers: logoutHeaders,
        });
      } catch {
        // Proceed with client session clear even if server logout fails
      }
    }

    clearStoredAccessToken();
    clearDevSession();
    setUser(null);
    setError(null);
    setStatus("unauthenticated");
    notifyAuthChanged();
  }, []);

  const updateUser = useCallback((updates: Partial<SipsiUser>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next: SipsiUser = { ...prev, ...updates };
      if (IS_DEV_PREVIEW_MODE) {
        const persisted = Boolean(localStorage.getItem(DEV_SESSION_KEY));
        saveDevSession(next, persisted);
      }
      return next;
    });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      error,
      apiBaseUrl: API_BASE_URL,
      isDevPreviewMode: IS_DEV_PREVIEW_MODE,
      login,
      logout,
      retryAuthCheck,
      updateUser,
    }),
    [status, user, error, login, logout, retryAuthCheck, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
