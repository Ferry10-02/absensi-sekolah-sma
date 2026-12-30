import type { AttendanceSessionStatus, AttendanceStatus } from "@/types/guru";

export const SESSION_STATUS_META: Record<
  AttendanceSessionStatus,
  {
    label: string;
    color: "warning" | "primary" | "success";
    description: string;
  }
> = {
  belum_dimulai: {
    label: "Belum Dimulai",
    color: "warning",
    description: "Sesi telah dijadwalkan dan siap dimulai oleh guru.",
  },
  berlangsung: {
    label: "Berlangsung",
    color: "primary",
    description: "Sesi aktif menerima presensi siswa dan pembaruan guru.",
  },
  selesai: {
    label: "Selesai",
    color: "success",
    description: "Sesi telah ditutup dan data kehadiran dikunci.",
  },
};

export const STUDENT_STATUS_META: Record<
  AttendanceStatus,
  {
    label: string;
    shortLabel: string;
    badgeColor: "success" | "warning" | "info" | "error";
    activeButtonClass: string;
  }
> = {
  hadir: {
    label: "Hadir",
    shortLabel: "Hadir",
    badgeColor: "success",
    activeButtonClass:
      "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 dark:border-emerald-500 dark:bg-emerald-600",
  },
  terlambat: {
    label: "Terlambat",
    shortLabel: "Telat",
    badgeColor: "warning",
    activeButtonClass:
      "border-amber-500 bg-amber-500 text-white hover:bg-amber-600 dark:border-amber-500 dark:bg-amber-600",
  },
  izin: {
    label: "Izin",
    shortLabel: "Izin",
    badgeColor: "info",
    activeButtonClass:
      "border-sky-600 bg-sky-600 text-white hover:bg-sky-700 dark:border-sky-500 dark:bg-sky-600",
  },
  sakit: {
    label: "Sakit",
    shortLabel: "Sakit",
    badgeColor: "info",
    activeButtonClass:
      "border-blue-600 bg-blue-600 text-white hover:bg-blue-700 dark:border-blue-500 dark:bg-blue-600",
  },
  tidak_hadir: {
    label: "Alpa",
    shortLabel: "Alpa",
    badgeColor: "error",
    activeButtonClass:
      "border-red-600 bg-red-600 text-white hover:bg-red-700 dark:border-red-500 dark:bg-red-600",
  },
};

export const STUDENT_STATUS_ORDER: AttendanceStatus[] = [
  "hadir",
  "terlambat",
  "izin",
  "sakit",
  "tidak_hadir",
];

export function formatIsoTimeWib(isoString: string | null): string {
  if (!isoString) return "-";
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  const hh = String(parsed.getHours()).padStart(2, "0");
  const mm = String(parsed.getMinutes()).padStart(2, "0");
  return `${hh}:${mm} WIB`;
}

export function calcDurationMinutes(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  if (
    Number.isNaN(sh) ||
    Number.isNaN(sm) ||
    Number.isNaN(eh) ||
    Number.isNaN(em)
  ) {
    return 90;
  }
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : 90;
}
