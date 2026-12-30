import { createContext, useContext } from "react";

export type UserRole = "admin" | "guru";

export interface SipsiUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  nip?: string;
  title?: string;
}

export type AuthStatus =
  | "checking"
  | "authenticated"
  | "unauthenticated"
  | "error";

export interface LoginPayload {
  email: string;
  password: string;
  keepLoggedIn?: boolean;
}

export interface AuthContextValue {
  status: AuthStatus;
  user: SipsiUser | null;
  error: string | null;
  apiBaseUrl: string;
  isDevPreviewMode: boolean;
  login: (payload: LoginPayload) => Promise<SipsiUser>;
  logout: () => Promise<void>;
  retryAuthCheck: () => void;
  updateUser: (updates: Partial<SipsiUser>) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return ctx;
}
