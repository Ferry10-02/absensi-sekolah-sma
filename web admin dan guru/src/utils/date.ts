const ID_SHORT_DATE = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
});

const ID_FULL_DATE = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "long",
  year: "numeric",
});

const ID_FULL_DATE_WITH_DAY = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "2-digit",
  month: "long",
  year: "numeric",
});

const ID_NUMBER = new Intl.NumberFormat("id-ID");

const INDONESIAN_DAYS = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

export type IndonesianDayName = (typeof INDONESIAN_DAYS)[number];

/**
 * Mengembalikan tanggal lokal dalam format YYYY-MM-DD (menghindari pergeseran UTC pada WIB/WITA/WIT).
 */
export function getLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parse YYYY-MM-DD sebagai waktu lokal pukul 00:00:00.
 */
export function parseLocalIsoDate(isoDate: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) {
    return new Date(NaN);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(year, month, day);
}

/**
 * Menambah/mengurangi hari dari tanggal lokal YYYY-MM-DD secara aman tanpa bug timezone.
 */
export function addLocalDays(isoDate: string, deltaDays: number): string {
  const base = parseLocalIsoDate(isoDate);
  const safeDate = Number.isNaN(base.getTime()) ? new Date() : base;
  const next = new Date(
    safeDate.getFullYear(),
    safeDate.getMonth(),
    safeDate.getDate() + deltaDays,
  );
  return getLocalIsoDate(next);
}

export function getIndonesianDayName(date: Date = new Date()): IndonesianDayName {
  return INDONESIAN_DAYS[date.getDay()];
}

export function formatIndonesianNumber(value: number): string {
  return ID_NUMBER.format(value);
}

export function formatIndonesianPercent(value: number, fractionDigits = 1): string {
  return `${value.toFixed(fractionDigits).replace(".", ",")}%`;
}

export function formatIndonesianDate(isoDate: string): string {
  const parsed = parseLocalIsoDate(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return ID_FULL_DATE.format(parsed);
}

export function formatIndonesianDateWithDay(isoDate: string): string {
  const parsed = parseLocalIsoDate(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return ID_FULL_DATE_WITH_DAY.format(parsed);
}

export function formatShortDate(isoDate: string): string {
  const parsed = parseLocalIsoDate(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return ID_SHORT_DATE.format(parsed);
}
