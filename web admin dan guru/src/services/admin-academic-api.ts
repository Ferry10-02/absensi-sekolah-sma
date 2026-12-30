import { apiRequest } from "./api-client";

export interface AdminAssignmentSummary {
  assignmentId: string;
  teacherId?: string;
  teacherName?: string;
  classId?: string;
  className?: string;
  subjectId?: string;
  subjectCode?: string;
  subjectName?: string;
}

export interface AdminTeacherItem {
  id: string;
  profileId: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  nip: string;
  nuptk: string;
  title: string;
  department: string;
  bio: string;
  joinYear: number;
  status: "aktif" | "nonaktif";
  isActive: boolean;
  assignments: AdminAssignmentSummary[];
  createdAt: string;
}

export interface AdminClassItem {
  id: string;
  code: string;
  name: string;
  grade: "X" | "XI" | "XII";
  major: string;
  room: string;
  academicYear: string;
  homeroomTeacherId: string | null;
  homeroomTeacher: string;
  studentCount: number;
  assignments: AdminAssignmentSummary[];
  isActive: boolean;
}

export interface AdminStudentItem {
  id: string;
  profileId: string;
  nis: string;
  nisn: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  gender: "L" | "P";
  classId: string;
  className: string;
  grade: "X" | "XI" | "XII";
  parentName: string;
  parentPhone: string;
  mobileAccountStatus: string;
  faceEnrollmentStatus: string;
  isActive: boolean;
}

export interface AdminSubjectItem {
  id: string;
  code: string;
  name: string;
  category: "Wajib" | "Peminatan" | "Muatan Lokal";
  hoursPerWeek: number;
  kkm: number;
  semester: string;
  description: string;
  isActive: boolean;
  assignments: AdminAssignmentSummary[];
}

export type SchoolDayName =
  | "Senin"
  | "Selasa"
  | "Rabu"
  | "Kamis"
  | "Jumat"
  | "Sabtu";

export interface AdminScheduleItem {
  id: string;
  assignmentId: string | null;
  teacherId: string;
  teacherName: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  dayOfWeek: number;
  dayName: SchoolDayName;
  startTime: string;
  endTime: string;
  room: string;
  isActive: boolean;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && String(v).length > 0) {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

// ---------- DATA GURU ----------
export function fetchAdminTeachers(
  params: { search?: string; status?: "ALL" | "aktif" | "nonaktif"; limit?: number } = {},
  signal?: AbortSignal,
): Promise<AdminTeacherItem[]> {
  return apiRequest<AdminTeacherItem[]>(
    `/api/admin/teachers${buildQuery({ limit: params.limit ?? 100, search: params.search, status: params.status })}`,
    { signal },
  );
}

export function createAdminTeacherApi(payload: {
  email: string;
  password: string;
  fullName: string;
  nip: string;
  nuptk?: string;
  title?: string;
  department?: string;
  phone?: string;
  address?: string;
  assignClassId?: string | null;
  assignSubjectId?: string | null;
}) {
  return apiRequest<AdminTeacherItem>("/api/admin/teachers", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAdminTeacherApi(
  id: string,
  payload: {
    fullName?: string;
    nip?: string;
    nuptk?: string;
    title?: string;
    department?: string;
    phone?: string;
    address?: string;
    status?: "aktif" | "nonaktif";
  },
) {
  return apiRequest<AdminTeacherItem>(`/api/admin/teachers/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteAdminTeacherApi(id: string) {
  return apiRequest<{ id: string; mode: string; message: string }>(
    `/api/admin/teachers/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

// ---------- DATA KELAS ----------
export function fetchAdminClasses(
  params: { search?: string; grade?: "ALL" | "X" | "XI" | "XII"; limit?: number } = {},
  signal?: AbortSignal,
): Promise<AdminClassItem[]> {
  return apiRequest<AdminClassItem[]>(
    `/api/admin/classes${buildQuery({ limit: params.limit ?? 100, search: params.search, grade: params.grade })}`,
    { signal },
  );
}

export function createAdminClassApi(payload: {
  code: string;
  name: string;
  grade: "X" | "XI" | "XII";
  major: string;
  room?: string;
  academicYear: string;
  homeroomTeacherId?: string | null;
  assignTeacherId?: string | null;
  assignSubjectId?: string | null;
}) {
  return apiRequest<AdminClassItem>("/api/admin/classes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAdminClassApi(
  id: string,
  payload: {
    code?: string;
    name?: string;
    grade?: "X" | "XI" | "XII";
    major?: string;
    room?: string;
    academicYear?: string;
    homeroomTeacherId?: string | null;
    isActive?: boolean;
  },
) {
  return apiRequest<AdminClassItem>(`/api/admin/classes/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteAdminClassApi(id: string) {
  return apiRequest<{ id: string; mode: string; message: string }>(
    `/api/admin/classes/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

// ---------- DATA SISWA ----------
export function fetchAdminStudents(
  params: {
    search?: string;
    classId?: string;
    grade?: "ALL" | "X" | "XI" | "XII";
    limit?: number;
  } = {},
  signal?: AbortSignal,
): Promise<AdminStudentItem[]> {
  return apiRequest<AdminStudentItem[]>(
    `/api/admin/students${buildQuery({
      limit: params.limit ?? 100,
      search: params.search,
      classId: params.classId,
      grade: params.grade,
    })}`,
    { signal },
  );
}

export function createAdminStudentApi(payload: {
  email: string;
  password: string;
  fullName: string;
  nis: string;
  nisn: string;
  gender: "L" | "P";
  classId: string;
  phone?: string;
  address?: string;
  parentName?: string;
  parentPhone?: string;
}) {
  return apiRequest<AdminStudentItem>("/api/admin/students", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAdminStudentApi(
  id: string,
  payload: {
    fullName?: string;
    nis?: string;
    nisn?: string;
    gender?: "L" | "P";
    classId?: string;
    phone?: string;
    address?: string;
    parentName?: string;
    parentPhone?: string;
    isActive?: boolean;
  },
) {
  return apiRequest<AdminStudentItem>(`/api/admin/students/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteAdminStudentApi(id: string) {
  return apiRequest<{ id: string; mode: string; message: string }>(
    `/api/admin/students/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

// ---------- MATA PELAJARAN ----------
export function fetchAdminSubjects(
  params: {
    search?: string;
    category?: "ALL" | "Wajib" | "Peminatan" | "Muatan Lokal";
    limit?: number;
  } = {},
  signal?: AbortSignal,
): Promise<AdminSubjectItem[]> {
  return apiRequest<AdminSubjectItem[]>(
    `/api/admin/subjects${buildQuery({
      limit: params.limit ?? 100,
      search: params.search,
      category: params.category,
    })}`,
    { signal },
  );
}

export function createAdminSubjectApi(payload: {
  code: string;
  name: string;
  category: "Wajib" | "Peminatan" | "Muatan Lokal";
  hoursPerWeek: number;
  kkm: number;
  semester?: string;
  description?: string;
  assignTeacherId?: string | null;
  assignClassId?: string | null;
}) {
  return apiRequest<AdminSubjectItem>("/api/admin/subjects", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAdminSubjectApi(
  id: string,
  payload: {
    code?: string;
    name?: string;
    category?: "Wajib" | "Peminatan" | "Muatan Lokal";
    hoursPerWeek?: number;
    kkm?: number;
    semester?: string;
    description?: string;
    isActive?: boolean;
  },
) {
  return apiRequest<AdminSubjectItem>(`/api/admin/subjects/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function deleteAdminSubjectApi(id: string) {
  return apiRequest<{ id: string; mode: string; message: string }>(
    `/api/admin/subjects/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

// ---------- JADWAL PELAJARAN ----------
export function fetchAdminSchedules(
  params: {
    search?: string;
    dayName?: "ALL" | SchoolDayName;
    classId?: string;
    teacherId?: string;
    limit?: number;
  } = {},
  signal?: AbortSignal,
): Promise<AdminScheduleItem[]> {
  return apiRequest<AdminScheduleItem[]>(
    `/api/admin/schedules${buildQuery({
      limit: params.limit ?? 100,
      search: params.search,
      dayName: params.dayName,
      classId: params.classId,
      teacherId: params.teacherId,
    })}`,
    { signal },
  );
}

export function createAdminScheduleApi(payload: {
  teacherId: string;
  classId: string;
  subjectId: string;
  dayName: SchoolDayName;
  startTime: string;
  endTime: string;
  room?: string;
}) {
  return apiRequest<{ id: string; assignmentId: string }>("/api/admin/schedules", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAdminScheduleApi(
  id: string,
  payload: {
    teacherId?: string;
    classId?: string;
    subjectId?: string;
    dayName?: SchoolDayName;
    startTime?: string;
    endTime?: string;
    room?: string;
  },
) {
  return apiRequest<{ id: string; assignmentId: string }>(
    `/api/admin/schedules/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      body: JSON.stringify(payload),
    },
  );
}

export function deleteAdminScheduleApi(id: string) {
  return apiRequest<{ id: string; message: string }>(
    `/api/admin/schedules/${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
}

// ---------- PENUGASAN GURU <-> KELAS <-> MAPEL ----------
export function createAdminAssignmentApi(payload: {
  teacherId: string;
  classId: string;
  subjectId: string;
  academicYear?: string;
}) {
  return apiRequest<{ id: string }>("/api/admin/assignments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteAdminAssignmentApi(assignmentId: string) {
  return apiRequest<{ id: string; message: string }>(
    `/api/admin/assignments/${encodeURIComponent(assignmentId)}`,
    { method: "DELETE" },
  );
}

// ---------- PROFIL ADMIN & RESET KATA SANDI ----------
export interface AdminProfileData {
  id: string;
  email: string;
  name: string;
  role: string;
  title: string;
  avatarUrl: string;
  phone: string;
  address: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  stats: {
    totalStudents: number;
    totalTeachers: number;
    totalClasses: number;
  };
}

export function fetchAdminProfileApi(signal?: AbortSignal) {
  return apiRequest<AdminProfileData>("/api/admin/profile", { signal });
}

export function updateAdminProfileApi(payload: {
  fullName?: string;
  phone?: string;
  address?: string;
  avatarUrl?: string;
}) {
  return apiRequest<AdminProfileData>("/api/admin/profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function changeAccountPasswordApi(payload: {
  currentPassword: string;
  newPassword: string;
}) {
  return apiRequest<{ updated: boolean }>("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function resetAdminStudentPasswordApi(
  studentId: string,
  newPassword: string,
) {
  return apiRequest<{
    studentId: string;
    studentName: string;
    email: string;
    message: string;
  }>(`/api/admin/students/${encodeURIComponent(studentId)}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ newPassword }),
  });
}

export function resetAdminTeacherPasswordApi(
  teacherId: string,
  newPassword: string,
) {
  return apiRequest<{
    teacherId: string;
    teacherName: string;
    email: string;
    message: string;
  }>(`/api/admin/teachers/${encodeURIComponent(teacherId)}/reset-password`, {
    method: "POST",
    body: JSON.stringify({ newPassword }),
  });
}
