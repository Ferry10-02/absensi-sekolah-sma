import type { UserRole } from "@/contexts";
import type {
  AttendanceTrendPoint,
  ClassAttendanceItem,
  DashboardFilterParams,
  DashboardPayload,
} from "@/pages/dashboard/types";
import { apiRequest, IS_API_CONFIGURED } from "@/services/api-client";
import {
  addLocalDays,
  formatIndonesianDate,
  formatIndonesianNumber,
  formatShortDate,
  getLocalIsoDate,
  parseLocalIsoDate,
} from "@/utils";

export { formatIndonesianDate, formatIndonesianNumber, formatShortDate };

/**
 * Generator data sampel DETERMINISTIK khusus mode DEVELOPMENT (tanpa angka acak).
 * Tidak pernah dipakai pada build produksi.
 */
function buildDevTrendSeries(
  role: UserRole,
  days: number,
  endIsoDate: string,
): AttendanceTrendPoint[] {
  const isGuru = role === "guru";
  const baseTotal = isGuru ? 144 : 1080;

  // Pola deterministik realistis (tanpa Math.random) untuk pengujian grafik di mode DEV
  const ratePattern = [
    0.945, 0.932, 0.958, 0.921, 0.949, 0.962, 0.938, 0.952, 0.928, 0.944,
    0.956, 0.918, 0.941, 0.965, 0.936, 0.951, 0.947, 0.924, 0.959, 0.943,
    0.954, 0.931, 0.961, 0.948, 0.939, 0.957, 0.929, 0.946, 0.963, 0.952,
  ];
  const latePattern = [
    0.024, 0.031, 0.018, 0.035, 0.022, 0.016, 0.028, 0.021, 0.033, 0.025,
  ];

  const anchorIso = Number.isNaN(parseLocalIsoDate(endIsoDate).getTime())
    ? getLocalIsoDate()
    : endIsoDate;
  const points: AttendanceTrendPoint[] = [];

  for (let offset = days - 1; offset >= 0; offset--) {
    const iso = addLocalDays(anchorIso, -offset);
    const idx = (days - 1 - offset) % ratePattern.length;
    const lateIdx = (days - 1 - offset) % latePattern.length;

    const hadir = Math.round(baseTotal * ratePattern[idx]);
    const terlambat = Math.round(baseTotal * latePattern[lateIdx]);
    const tidakHadir = Math.max(0, baseTotal - hadir - terlambat);

    points.push({
      date: iso,
      label: formatShortDate(iso),
      hadir,
      terlambat,
      tidakHadir,
      totalTarget: baseTotal,
    });
  }

  return points;
}

const DEV_ADMIN_CLASSES: ClassAttendanceItem[] = [
  { id: "x-ipa-1", className: "X IPA 1", grade: "X", hadir: 34, terlambat: 1, izinSakit: 1, tidakHadir: 0, totalSiswa: 36, attendanceRate: 94.4 },
  { id: "x-ipa-2", className: "X IPA 2", grade: "X", hadir: 33, terlambat: 2, izinSakit: 1, tidakHadir: 0, totalSiswa: 36, attendanceRate: 91.7 },
  { id: "x-ips-1", className: "X IPS 1", grade: "X", hadir: 31, terlambat: 2, izinSakit: 1, tidakHadir: 2, totalSiswa: 36, attendanceRate: 86.1 },
  { id: "x-ips-2", className: "X IPS 2", grade: "X", hadir: 32, terlambat: 1, izinSakit: 2, tidakHadir: 1, totalSiswa: 36, attendanceRate: 88.9 },
  { id: "xi-ipa-1", className: "XI IPA 1", grade: "XI", hadir: 35, terlambat: 1, izinSakit: 0, tidakHadir: 0, totalSiswa: 36, attendanceRate: 97.2 },
  { id: "xi-ipa-2", className: "XI IPA 2", grade: "XI", hadir: 33, terlambat: 1, izinSakit: 1, tidakHadir: 1, totalSiswa: 36, attendanceRate: 91.7 },
  { id: "xi-ips-1", className: "XI IPS 1", grade: "XI", hadir: 32, terlambat: 2, izinSakit: 1, tidakHadir: 1, totalSiswa: 36, attendanceRate: 88.9 },
  { id: "xi-ips-2", className: "XI IPS 2", grade: "XI", hadir: 34, terlambat: 0, izinSakit: 1, tidakHadir: 1, totalSiswa: 36, attendanceRate: 94.4 },
  { id: "xii-ipa-1", className: "XII IPA 1", grade: "XII", hadir: 35, terlambat: 0, izinSakit: 1, tidakHadir: 0, totalSiswa: 36, attendanceRate: 97.2 },
  { id: "xii-ipa-2", className: "XII IPA 2", grade: "XII", hadir: 34, terlambat: 1, izinSakit: 0, tidakHadir: 1, totalSiswa: 36, attendanceRate: 94.4 },
  { id: "xii-ips-1", className: "XII IPS 1", grade: "XII", hadir: 33, terlambat: 1, izinSakit: 1, tidakHadir: 1, totalSiswa: 36, attendanceRate: 91.7 },
  { id: "xii-ips-2", className: "XII IPS 2", grade: "XII", hadir: 32, terlambat: 2, izinSakit: 1, tidakHadir: 1, totalSiswa: 36, attendanceRate: 88.9 },
];

const DEV_GURU_CLASSES: ClassAttendanceItem[] = [
  DEV_ADMIN_CLASSES[0],
  DEV_ADMIN_CLASSES[4],
  DEV_ADMIN_CLASSES[8],
  DEV_ADMIN_CLASSES[9],
];

function buildDevDashboardPayload(
  role: UserRole,
  params: DashboardFilterParams,
): DashboardPayload {
  const todayIso = getLocalIsoDate();
  const endDate =
    params.range === "custom" && params.endDate ? params.endDate : todayIso;

  let days = params.range === "30d" ? 30 : 7;
  if (params.range === "custom" && params.startDate && params.endDate) {
    const start = parseLocalIsoDate(params.startDate);
    const end = parseLocalIsoDate(params.endDate);
    const diffDays = Math.round(
      (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
    );
    if (!Number.isNaN(diffDays) && diffDays >= 0) {
      days = Math.min(Math.max(diffDays + 1, 2), 60);
    }
  }

  const trend = buildDevTrendSeries(role, days, endDate);
  const isGuru = role === "guru";

  return {
    summary: isGuru
      ? {
          totalSiswa: 144,
          totalGuru: 1,
          totalKelas: 4,
          hadirHariIni: 138,
          terlambatHariIni: 3,
          izinSakitHariIni: 2,
          tidakHadirHariIni: 1,
          sesiAktifHariIni: 3,
        }
      : {
          totalSiswa: 1080,
          totalGuru: 68,
          totalKelas: 30,
          hadirHariIni: 1028,
          terlambatHariIni: 24,
          izinSakitHariIni: 16,
          tidakHadirHariIni: 12,
          sesiAktifHariIni: 18,
        },
    trend,
    composition: isGuru
      ? { hadir: 138, terlambat: 3, izinSakit: 2, tidakHadir: 1 }
      : { hadir: 1028, terlambat: 24, izinSakit: 16, tidakHadir: 12 },
    byClass: isGuru ? DEV_GURU_CLASSES : DEV_ADMIN_CLASSES,
    updatedAt: new Date().toISOString(),
    source: "dev-sample",
  };
}

export async function fetchDashboardData(
  role: UserRole,
  params: DashboardFilterParams,
  signal?: AbortSignal,
): Promise<DashboardPayload> {
  if (IS_API_CONFIGURED) {
    const query = new URLSearchParams({ range: params.range });
    if (params.range === "custom") {
      if (params.startDate) query.set("startDate", params.startDate);
      if (params.endDate) query.set("endDate", params.endDate);
    }

    const body = await apiRequest<Partial<Omit<DashboardPayload, "source">>>(
      `/api/dashboard/${role}?${query.toString()}`,
      { method: "GET", signal },
    );

    if (!body.summary || !body.composition) {
      throw new Error("Format respons dashboard backend tidak lengkap.");
    }

    return {
      summary: body.summary,
      trend: Array.isArray(body.trend) ? body.trend : [],
      composition: body.composition,
      byClass: Array.isArray(body.byClass) ? body.byClass : [],
      updatedAt: body.updatedAt ?? new Date().toISOString(),
      source: "api",
    };
  }

  // Hanya gunakan data sampel pada mode DEVELOPMENT yang ditandai jelas.
  if (import.meta.env.DEV) {
    return buildDevDashboardPayload(role, params);
  }

  // Pada produksi tanpa VITE_API_BASE_URL, jangan pernah mengarang angka.
  return {
    summary: {
      totalSiswa: 0,
      totalGuru: 0,
      totalKelas: 0,
      hadirHariIni: 0,
      terlambatHariIni: 0,
      izinSakitHariIni: 0,
      tidakHadirHariIni: 0,
    },
    trend: [],
    composition: {
      hadir: 0,
      terlambat: 0,
      izinSakit: 0,
      tidakHadir: 0,
    },
    byClass: [],
    updatedAt: new Date().toISOString(),
    source: "unconfigured",
  };
}
