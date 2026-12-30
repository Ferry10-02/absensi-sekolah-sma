import type {
  AttendanceCompositionData,
  AttendanceTrendPoint,
  ClassAttendanceItem,
  DashboardFilterParams,
} from "@/pages/dashboard/types";

export type DataSourceMode = "api" | "dev-sample" | "unconfigured";

export interface GuruDataEnvelope<T> {
  data: T;
  source: DataSourceMode;
  updatedAt: string;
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

export type SchoolDayName =
  | "Senin"
  | "Selasa"
  | "Rabu"
  | "Kamis"
  | "Jumat"
  | "Sabtu";

export type ScheduleSessionState =
  | "belum_dimulai"
  | "berlangsung"
  | "akan_datang"
  | "selesai"
  | "terjadwal";

export interface GuruProfileData {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  nip: string;
  nuptk: string;
  title: string;
  department: string;
  phone: string;
  address: string;
  bio: string;
  joinYear: number;
  status: "aktif" | "nonaktif";
  totalWeeklyHours: number;
  classesCount: number;
  subjectsCount: number;
  studentsCount: number;
  homeroomClass?: string;
  assignedSubjects: { id: string; code: string; name: string }[];
  assignedClasses: { id: string; name: string; grade: "X" | "XI" | "XII" }[];
  sessionReminderEnabled: boolean;
  emailDigestEnabled: boolean;
}

export interface GuruProfileUpdatePayload {
  name: string;
  phone: string;
  address: string;
  bio: string;
  title: string;
  avatarUrl?: string;
  sessionReminderEnabled?: boolean;
  emailDigestEnabled?: boolean;
}

export interface GuruClassItem {
  id: string;
  name: string;
  grade: "X" | "XI" | "XII";
  major: string;
  homeroomTeacher: string;
  room: string;
  academicYear: string;
  studentCount: number;
  hadirHariIni: number;
  terlambatHariIni: number;
  izinSakitHariIni: number;
  tidakHadirHariIni: number;
  attendanceRateToday: number;
  attendanceRateMonth: number;
  subjectsTaught: { id: string; code: string; name: string }[];
  nextScheduleLabel: string;
}

export interface GuruSubjectItem {
  id: string;
  code: string;
  name: string;
  category: "Wajib" | "Peminatan" | "Muatan Lokal";
  hoursPerWeek: number;
  kkm: number;
  semester: string;
  description: string;
  classes: { id: string; name: string; grade: "X" | "XI" | "XII" }[];
  totalStudents: number;
  averageAttendanceRate: number;
  status: "aktif" | "arsip";
}

export interface GuruScheduleItem {
  id: string;
  day: SchoolDayName;
  dayOrder: number;
  startTime: string;
  endTime: string;
  classId: string;
  className: string;
  grade: "X" | "XI" | "XII";
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  room: string;
  totalStudents: number;
  sessionState: ScheduleSessionState;
  activeSessionId?: string;
  hadirCount?: number;
  terlambatCount?: number;
  izinSakitCount?: number;
  tidakHadirCount?: number;
}

export interface GuruStudentItem {
  id: string;
  nis: string;
  nisn: string;
  name: string;
  gender: "L" | "P";
  classId: string;
  className: string;
  grade: "X" | "XI" | "XII";
  email: string;
  phone: string;
  parentName: string;
  parentPhone: string;
  mobileAccountStatus: "aktif" | "belum_aktivasi";
  faceEnrollmentStatus: "terdaftar" | "belum_daftar";
  hadirCount: number;
  terlambatCount: number;
  izinCount: number;
  sakitCount: number;
  tidakHadirCount: number;
  attendanceRate: number;
  lastCheckInLabel: string;
}

export interface GuruAttendanceRecord {
  id: string;
  sessionId: string;
  date: string; // YYYY-MM-DD (local)
  sessionTime: string;
  classId: string;
  className: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  studentId: string;
  nis: string;
  studentName: string;
  status: AttendanceStatus;
  checkInTime: string | null;
  gpsDistanceMeters: number | null;
  verificationMethod: "gps_wajah" | "manual_guru" | "belum_absen";
  notes: string;
}

export interface GuruSessionStats {
  totalStudents: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  alpa: number;
  attendanceRate: number;
}

export interface GuruSessionStudentRecord {
  studentId: string;
  nis: string;
  nisn: string;
  studentName: string;
  gender: "L" | "P";
  status: AttendanceStatus;
  checkInTime: string | null;
  gpsDistanceMeters: number | null;
  verificationMethod: "gps_wajah" | "manual_guru" | "belum_absen";
  notes: string;
  updatedAt: string;
}

export interface GuruAttendanceSession {
  id: string;
  scheduleId: string | null;
  teacherId: string;
  teacherName: string;
  teacherNip: string;
  classId: string;
  className: string;
  grade: "X" | "XI" | "XII";
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  room: string;
  date: string; // YYYY-MM-DD (local)
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  radiusMeters: number;
  schoolLat?: number;
  schoolLng?: number;
  status: AttendanceSessionStatus;
  startedAt: string | null;
  finishedAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  stats: GuruSessionStats;
  students: GuruSessionStudentRecord[];
}

export interface CreateGuruSessionPayload {
  scheduleId?: string | null;
  classId: string;
  subjectId: string;
  date: string;
  startTime: string;
  endTime: string;
  room?: string;
  durationMinutes: number;
  radiusMeters: number;
  schoolLat?: number;
  schoolLng?: number;
  notes?: string;
}

export interface StartGuruSessionPayload {
  schoolLat?: number;
  schoolLng?: number;
  radiusMeters?: number;
}

export interface SaveSessionAttendancePayload {
  records: {
    studentId: string;
    status: AttendanceStatus;
    notes: string;
  }[];
}

export interface GuruSessionListFilter {
  startDate?: string;
  endDate?: string;
  classId?: string;
  subjectId?: string;
  status?: AttendanceSessionStatus | "ALL";
  search?: string;
}

export interface GuruActivityItem {
  id: string;
  studentName: string;
  nis: string;
  className: string;
  subjectName: string;
  status: AttendanceStatus;
  timeLabel: string;
  detail: string;
}

export interface GuruDashboardSummary {
  totalSiswaDiampu: number;
  totalKelasDiampu: number;
  totalMapelDiampu: number;
  jadwalHariIniCount: number;
  sesiAktifCount: number;
  hadirHariIni: number;
  terlambatHariIni: number;
  izinSakitHariIni: number;
  tidakHadirHariIni: number;
}

export interface GuruDashboardPayload {
  summary: GuruDashboardSummary;
  todayDayName: string;
  todaySchedules: GuruScheduleItem[];
  assignedClasses: GuruClassItem[];
  recentActivities: GuruActivityItem[];
  trend: AttendanceTrendPoint[];
  composition: AttendanceCompositionData;
  byClass: ClassAttendanceItem[];
  updatedAt: string;
  source: DataSourceMode;
}

export type ReportPeriodPreset =
  | "harian"
  | "mingguan"
  | "bulanan"
  | "semester"
  | "kustom";

export interface GuruReportClassSummary {
  classId: string;
  className: string;
  grade: "X" | "XI" | "XII";
  subjectName: string;
  totalSessions: number;
  studentCount: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  tidakHadir: number;
  attendanceRate: number;
}

export interface GuruReportPayload {
  periodLabel: string;
  startDate: string;
  endDate: string;
  totalSessions: number;
  totalRecords: number;
  averageAttendanceRate: number;
  totals: {
    hadir: number;
    terlambat: number;
    izin: number;
    sakit: number;
    tidakHadir: number;
  };
  byClass: GuruReportClassSummary[];
  attentionStudents: GuruStudentItem[];
}

export interface GuruNotificationItem {
  id: string;
  title: string;
  message: string;
  category: "jadwal" | "sesi" | "izin" | "sistem";
  timeLabel: string;
  read: boolean;
  linkTo: string;
}

export type GuruDashboardQuery = DashboardFilterParams;
