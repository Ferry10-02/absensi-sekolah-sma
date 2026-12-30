export type UserRole = "admin" | "guru" | "siswa";

export interface AuthenticatedUser {
  id: string; // UUID auth.users & profiles.id
  email: string;
  name: string;
  role: UserRole;
  avatarUrl?: string;
  isActive: boolean;
  nip?: string;
  title?: string;
  teacherId?: string;
  studentId?: string;
  studentClassId?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      accessToken?: string;
      requestId?: string;
    }
  }
}
