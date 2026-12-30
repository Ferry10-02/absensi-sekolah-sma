export type TrendRangePreset = "7d" | "30d" | "custom";

export interface DashboardFilterParams {
  range: TrendRangePreset;
  startDate?: string;
  endDate?: string;
}

export interface DashboardSummaryStats {
  totalSiswa: number;
  totalGuru: number;
  totalKelas: number;
  hadirHariIni: number;
  terlambatHariIni: number;
  izinSakitHariIni: number;
  tidakHadirHariIni: number;
  sesiAktifHariIni?: number;
}

export interface AttendanceTrendPoint {
  date: string; // YYYY-MM-DD
  label: string; // e.g., "23 Nov"
  hadir: number;
  terlambat: number;
  tidakHadir: number;
  totalTarget: number;
}

export interface AttendanceCompositionData {
  hadir: number;
  terlambat: number;
  izinSakit: number;
  tidakHadir: number;
}

export interface ClassAttendanceItem {
  id: string;
  className: string;
  grade: "X" | "XI" | "XII";
  hadir: number;
  terlambat: number;
  izinSakit: number;
  tidakHadir: number;
  totalSiswa: number;
  attendanceRate: number; // 0-100
}

export interface DashboardPayload {
  summary: DashboardSummaryStats;
  trend: AttendanceTrendPoint[];
  composition: AttendanceCompositionData;
  byClass: ClassAttendanceItem[];
  updatedAt: string; // ISO timestamp
  source: "api" | "dev-sample" | "unconfigured";
}
