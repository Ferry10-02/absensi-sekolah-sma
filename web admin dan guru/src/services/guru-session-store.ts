import type { SipsiUser } from "@/contexts";
import type {
  AttendanceSessionStatus,
  AttendanceStatus,
  CreateGuruSessionPayload,
  GuruAttendanceSession,
  GuruSessionStats,
  GuruSessionStudentRecord,
  SaveSessionAttendancePayload,
  SchoolDayName,
} from "@/types/guru";
import { addLocalDays, getIndonesianDayName, getLocalIsoDate } from "@/utils";

const DEV_SESSIONS_STORAGE_KEY = "sipsi_dev_guru_sessions_v1";

export interface DevClassBase {
  id: string;
  name: string;
  grade: "X" | "XI" | "XII";
  major: string;
  homeroomTeacher: string;
  room: string;
  academicYear: string;
  subjectsTaught: { id: string; code: string; name: string }[];
  nextScheduleLabel: string;
}

export interface DevSubjectBase {
  id: string;
  code: string;
  name: string;
  category: "Wajib" | "Peminatan" | "Muatan Lokal";
  hoursPerWeek: number;
  kkm: number;
  semester: string;
  description: string;
  classes: { id: string; name: string; grade: "X" | "XI" | "XII" }[];
  status: "aktif" | "arsip";
}

export interface DevScheduleBase {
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
}

export interface DevStudentBase {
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
}

export const DEV_SUBJECTS_BASE: DevSubjectBase[] = [
  {
    id: "mapel-mat-w",
    code: "MAT-W",
    name: "Matematika Wajib",
    category: "Wajib",
    hoursPerWeek: 12,
    kkm: 75,
    semester: "Ganjil 2026/2027",
    description:
      "Materi inti aljabar, fungsi, trigonometri, statistika, dan peluang untuk kelas X, XI, dan XII.",
    classes: [
      { id: "x-ipa-1", name: "X IPA 1", grade: "X" },
      { id: "xi-ipa-1", name: "XI IPA 1", grade: "XI" },
      { id: "xii-ipa-1", name: "XII IPA 1", grade: "XII" },
    ],
    status: "aktif",
  },
  {
    id: "mapel-mat-p",
    code: "MAT-P",
    name: "Matematika Peminatan",
    category: "Peminatan",
    hoursPerWeek: 8,
    kkm: 78,
    semester: "Ganjil 2026/2027",
    description:
      "Pendalaman kalkulus diferensial, limit fungsi trigonometri, vektor, dan distribusi normal untuk jurusan IPA.",
    classes: [
      { id: "xii-ipa-1", name: "XII IPA 1", grade: "XII" },
      { id: "xii-ipa-2", name: "XII IPA 2", grade: "XII" },
    ],
    status: "aktif",
  },
];

export const DEV_CLASSES_BASE: DevClassBase[] = [
  {
    id: "x-ipa-1",
    name: "X IPA 1",
    grade: "X",
    major: "MIPA",
    homeroomTeacher: "Drs. Bambang Santoso",
    room: "Ruang A-101",
    academicYear: "2026/2027",
    subjectsTaught: [
      { id: "mapel-mat-w", code: "MAT-W", name: "Matematika Wajib" },
    ],
    nextScheduleLabel: "Senin, 07:30 – 09:00 · Ruang A-101",
  },
  {
    id: "xi-ipa-1",
    name: "XI IPA 1",
    grade: "XI",
    major: "MIPA",
    homeroomTeacher: "Siti Rahmawati, S.Pd.",
    room: "Ruang B-203",
    academicYear: "2026/2027",
    subjectsTaught: [
      { id: "mapel-mat-w", code: "MAT-W", name: "Matematika Wajib" },
    ],
    nextScheduleLabel: "Senin, 09:30 – 11:00 · Ruang B-203",
  },
  {
    id: "xii-ipa-1",
    name: "XII IPA 1",
    grade: "XII",
    major: "MIPA",
    homeroomTeacher: "Dra. Ratna Sari Dewi",
    room: "Ruang C-301",
    academicYear: "2026/2027",
    subjectsTaught: [
      { id: "mapel-mat-w", code: "MAT-W", name: "Matematika Wajib" },
      { id: "mapel-mat-p", code: "MAT-P", name: "Matematika Peminatan" },
    ],
    nextScheduleLabel: "Selasa, 07:30 – 09:00 · Ruang C-301",
  },
  {
    id: "xii-ipa-2",
    name: "XII IPA 2",
    grade: "XII",
    major: "MIPA",
    homeroomTeacher: "Ahmad Fauzi, M.Pd.",
    room: "Ruang C-302",
    academicYear: "2026/2027",
    subjectsTaught: [
      { id: "mapel-mat-p", code: "MAT-P", name: "Matematika Peminatan" },
    ],
    nextScheduleLabel: "Rabu, 10:15 – 11:45 · Ruang C-302",
  },
];

export const DEV_SCHEDULES_BASE: DevScheduleBase[] = [
  {
    id: "jdw-01",
    day: "Senin",
    dayOrder: 1,
    startTime: "07:30",
    endTime: "09:00",
    classId: "x-ipa-1",
    className: "X IPA 1",
    grade: "X",
    subjectId: "mapel-mat-w",
    subjectCode: "MAT-W",
    subjectName: "Matematika Wajib",
    room: "Ruang A-101",
  },
  {
    id: "jdw-02",
    day: "Senin",
    dayOrder: 1,
    startTime: "09:30",
    endTime: "11:00",
    classId: "xi-ipa-1",
    className: "XI IPA 1",
    grade: "XI",
    subjectId: "mapel-mat-w",
    subjectCode: "MAT-W",
    subjectName: "Matematika Wajib",
    room: "Ruang B-203",
  },
  {
    id: "jdw-03",
    day: "Senin",
    dayOrder: 1,
    startTime: "13:00",
    endTime: "14:30",
    classId: "xii-ipa-2",
    className: "XII IPA 2",
    grade: "XII",
    subjectId: "mapel-mat-p",
    subjectCode: "MAT-P",
    subjectName: "Matematika Peminatan",
    room: "Ruang C-302",
  },
  {
    id: "jdw-04",
    day: "Selasa",
    dayOrder: 2,
    startTime: "07:30",
    endTime: "09:00",
    classId: "xii-ipa-1",
    className: "XII IPA 1",
    grade: "XII",
    subjectId: "mapel-mat-w",
    subjectCode: "MAT-W",
    subjectName: "Matematika Wajib",
    room: "Ruang C-301",
  },
  {
    id: "jdw-05",
    day: "Selasa",
    dayOrder: 2,
    startTime: "10:15",
    endTime: "11:45",
    classId: "xii-ipa-1",
    className: "XII IPA 1",
    grade: "XII",
    subjectId: "mapel-mat-p",
    subjectCode: "MAT-P",
    subjectName: "Matematika Peminatan",
    room: "Lab Komputer 1",
  },
  {
    id: "jdw-06",
    day: "Rabu",
    dayOrder: 3,
    startTime: "08:15",
    endTime: "09:45",
    classId: "x-ipa-1",
    className: "X IPA 1",
    grade: "X",
    subjectId: "mapel-mat-w",
    subjectCode: "MAT-W",
    subjectName: "Matematika Wajib",
    room: "Ruang A-101",
  },
  {
    id: "jdw-07",
    day: "Rabu",
    dayOrder: 3,
    startTime: "10:15",
    endTime: "11:45",
    classId: "xii-ipa-2",
    className: "XII IPA 2",
    grade: "XII",
    subjectId: "mapel-mat-p",
    subjectCode: "MAT-P",
    subjectName: "Matematika Peminatan",
    room: "Ruang C-302",
  },
  {
    id: "jdw-08",
    day: "Kamis",
    dayOrder: 4,
    startTime: "07:30",
    endTime: "09:00",
    classId: "xi-ipa-1",
    className: "XI IPA 1",
    grade: "XI",
    subjectId: "mapel-mat-w",
    subjectCode: "MAT-W",
    subjectName: "Matematika Wajib",
    room: "Ruang B-203",
  },
  {
    id: "jdw-09",
    day: "Kamis",
    dayOrder: 4,
    startTime: "13:00",
    endTime: "14:30",
    classId: "xii-ipa-1",
    className: "XII IPA 1",
    grade: "XII",
    subjectId: "mapel-mat-w",
    subjectCode: "MAT-W",
    subjectName: "Matematika Wajib",
    room: "Ruang C-301",
  },
  {
    id: "jdw-10",
    day: "Jumat",
    dayOrder: 5,
    startTime: "07:30",
    endTime: "09:00",
    classId: "xii-ipa-1",
    className: "XII IPA 1",
    grade: "XII",
    subjectId: "mapel-mat-p",
    subjectCode: "MAT-P",
    subjectName: "Matematika Peminatan",
    room: "Ruang C-301",
  },
  {
    id: "jdw-11",
    day: "Jumat",
    dayOrder: 5,
    startTime: "09:30",
    endTime: "11:00",
    classId: "xii-ipa-2",
    className: "XII IPA 2",
    grade: "XII",
    subjectId: "mapel-mat-p",
    subjectCode: "MAT-P",
    subjectName: "Matematika Peminatan",
    room: "Ruang C-302",
  },
];

export const DEV_STUDENTS_BASE: DevStudentBase[] = [
  // X IPA 1 (6 siswa sampel deterministik)
  {
    id: "std-101",
    nis: "24101001",
    nisn: "0091234501",
    name: "Alya Putri Ramadhani",
    gender: "P",
    classId: "x-ipa-1",
    className: "X IPA 1",
    grade: "X",
    email: "alya.ramadhani@siswa.sipsi.sch.id",
    phone: "0812-3401-1001",
    parentName: "Budi Santoso",
    parentPhone: "0812-9001-1001",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-102",
    nis: "24101002",
    nisn: "0091234502",
    name: "Bagas Pratama Nugroho",
    gender: "L",
    classId: "x-ipa-1",
    className: "X IPA 1",
    grade: "X",
    email: "bagas.nugroho@siswa.sipsi.sch.id",
    phone: "0812-3401-1002",
    parentName: "Heri Nugroho",
    parentPhone: "0812-9001-1002",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-103",
    nis: "24101003",
    nisn: "0091234503",
    name: "Citra Lestari Wijaya",
    gender: "P",
    classId: "x-ipa-1",
    className: "X IPA 1",
    grade: "X",
    email: "citra.wijaya@siswa.sipsi.sch.id",
    phone: "0812-3401-1003",
    parentName: "Slamet Wijaya",
    parentPhone: "0812-9001-1003",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-104",
    nis: "24101004",
    nisn: "0091234504",
    name: "Dimas Arya Saputra",
    gender: "L",
    classId: "x-ipa-1",
    className: "X IPA 1",
    grade: "X",
    email: "dimas.saputra@siswa.sipsi.sch.id",
    phone: "0812-3401-1004",
    parentName: "Agus Saputra",
    parentPhone: "0812-9001-1004",
    mobileAccountStatus: "belum_aktivasi",
    faceEnrollmentStatus: "belum_daftar",
  },
  {
    id: "std-105",
    nis: "24101005",
    nisn: "0091234505",
    name: "Eka Rahma Safitri",
    gender: "P",
    classId: "x-ipa-1",
    className: "X IPA 1",
    grade: "X",
    email: "eka.safitri@siswa.sipsi.sch.id",
    phone: "0812-3401-1005",
    parentName: "Wahyu Hidayat",
    parentPhone: "0812-9001-1005",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-106",
    nis: "24101006",
    nisn: "0091234506",
    name: "Farhan Aditya Pratama",
    gender: "L",
    classId: "x-ipa-1",
    className: "X IPA 1",
    grade: "X",
    email: "farhan.pratama@siswa.sipsi.sch.id",
    phone: "0812-3401-1006",
    parentName: "Suryadi",
    parentPhone: "0812-9001-1006",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  // XI IPA 1 (6 siswa)
  {
    id: "std-201",
    nis: "23111001",
    nisn: "0082234601",
    name: "Fajar Kurniawan",
    gender: "L",
    classId: "xi-ipa-1",
    className: "XI IPA 1",
    grade: "XI",
    email: "fajar.kurniawan@siswa.sipsi.sch.id",
    phone: "0813-4501-2001",
    parentName: "Taufik Kurniawan",
    parentPhone: "0813-9101-2001",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-202",
    nis: "23111002",
    nisn: "0082234602",
    name: "Gita Nirmala Putri",
    gender: "P",
    classId: "xi-ipa-1",
    className: "XI IPA 1",
    grade: "XI",
    email: "gita.nirmala@siswa.sipsi.sch.id",
    phone: "0813-4501-2002",
    parentName: "Rudi Hartono",
    parentPhone: "0813-9101-2002",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-203",
    nis: "23111003",
    nisn: "0082234603",
    name: "Hafiz Maulana Akbar",
    gender: "L",
    classId: "xi-ipa-1",
    className: "XI IPA 1",
    grade: "XI",
    email: "hafiz.akbar@siswa.sipsi.sch.id",
    phone: "0813-4501-2003",
    parentName: "Imam Syafii",
    parentPhone: "0813-9101-2003",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-204",
    nis: "23111004",
    nisn: "0082234604",
    name: "Intan Permata Sari",
    gender: "P",
    classId: "xi-ipa-1",
    className: "XI IPA 1",
    grade: "XI",
    email: "intan.permata@siswa.sipsi.sch.id",
    phone: "0813-4501-2004",
    parentName: "Dedi Kusuma",
    parentPhone: "0813-9101-2004",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-205",
    nis: "23111005",
    nisn: "0082234605",
    name: "Kirana Dewi Puspita",
    gender: "P",
    classId: "xi-ipa-1",
    className: "XI IPA 1",
    grade: "XI",
    email: "kirana.puspita@siswa.sipsi.sch.id",
    phone: "0813-4501-2005",
    parentName: "Haryanto",
    parentPhone: "0813-9101-2005",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-206",
    nis: "23111006",
    nisn: "0082234606",
    name: "Maulana Yusuf Ibrahim",
    gender: "L",
    classId: "xi-ipa-1",
    className: "XI IPA 1",
    grade: "XI",
    email: "maulana.ibrahim@siswa.sipsi.sch.id",
    phone: "0813-4501-2006",
    parentName: "Hasan Basri",
    parentPhone: "0813-9101-2006",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "belum_daftar",
  },
  // XII IPA 1 (5 siswa)
  {
    id: "std-301",
    nis: "22121001",
    nisn: "0073234701",
    name: "Jihan Aulia Zahra",
    gender: "P",
    classId: "xii-ipa-1",
    className: "XII IPA 1",
    grade: "XII",
    email: "jihan.zahra@siswa.sipsi.sch.id",
    phone: "0815-5601-3001",
    parentName: "Hendro Purnomo",
    parentPhone: "0815-9201-3001",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-302",
    nis: "22121002",
    nisn: "0073234702",
    name: "Kevin Mahendra Putra",
    gender: "L",
    classId: "xii-ipa-1",
    className: "XII IPA 1",
    grade: "XII",
    email: "kevin.mahendra@siswa.sipsi.sch.id",
    phone: "0815-5601-3002",
    parentName: "Yudi Mahendra",
    parentPhone: "0815-9201-3002",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-303",
    nis: "22121003",
    nisn: "0073234703",
    name: "Lutfiah Nur Azizah",
    gender: "P",
    classId: "xii-ipa-1",
    className: "XII IPA 1",
    grade: "XII",
    email: "lutfiah.azizah@siswa.sipsi.sch.id",
    phone: "0815-5601-3003",
    parentName: "Abdul Rohman",
    parentPhone: "0815-9201-3003",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-304",
    nis: "22121004",
    nisn: "0073234704",
    name: "Muhammad Rafi Alfarizi",
    gender: "L",
    classId: "xii-ipa-1",
    className: "XII IPA 1",
    grade: "XII",
    email: "rafi.alfarizi@siswa.sipsi.sch.id",
    phone: "0815-5601-3004",
    parentName: "Zainal Abidin",
    parentPhone: "0815-9201-3004",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "belum_daftar",
  },
  {
    id: "std-305",
    nis: "22121005",
    nisn: "0073234705",
    name: "Salsabila Nurul Huda",
    gender: "P",
    classId: "xii-ipa-1",
    className: "XII IPA 1",
    grade: "XII",
    email: "salsabila.huda@siswa.sipsi.sch.id",
    phone: "0815-5601-3005",
    parentName: "Nurul Huda",
    parentPhone: "0815-9201-3005",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  // XII IPA 2 (5 siswa)
  {
    id: "std-401",
    nis: "22122001",
    nisn: "0073234801",
    name: "Nadia Kusuma Wardhani",
    gender: "P",
    classId: "xii-ipa-2",
    className: "XII IPA 2",
    grade: "XII",
    email: "nadia.wardhani@siswa.sipsi.sch.id",
    phone: "0817-6701-4001",
    parentName: "Eko Wardhani",
    parentPhone: "0817-9301-4001",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-402",
    nis: "22122002",
    nisn: "0073234802",
    name: "Oktavianus Dwi Putra",
    gender: "L",
    classId: "xii-ipa-2",
    className: "XII IPA 2",
    grade: "XII",
    email: "okta.putra@siswa.sipsi.sch.id",
    phone: "0817-6701-4002",
    parentName: "Yohanes Susanto",
    parentPhone: "0817-9301-4002",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-403",
    nis: "22122003",
    nisn: "0073234803",
    name: "Putri Maharani Salsabila",
    gender: "P",
    classId: "xii-ipa-2",
    className: "XII IPA 2",
    grade: "XII",
    email: "putri.salsabila@siswa.sipsi.sch.id",
    phone: "0817-6701-4003",
    parentName: "Mulyadi",
    parentPhone: "0817-9301-4003",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
  {
    id: "std-404",
    nis: "22122004",
    nisn: "0073234804",
    name: "Rizky Ramadhan Hakim",
    gender: "L",
    classId: "xii-ipa-2",
    className: "XII IPA 2",
    grade: "XII",
    email: "rizky.hakim@siswa.sipsi.sch.id",
    phone: "0817-6701-4004",
    parentName: "Lukman Hakim",
    parentPhone: "0817-9301-4004",
    mobileAccountStatus: "belum_aktivasi",
    faceEnrollmentStatus: "belum_daftar",
  },
  {
    id: "std-405",
    nis: "22122005",
    nisn: "0073234805",
    name: "Tiara Anindya Putri",
    gender: "P",
    classId: "xii-ipa-2",
    className: "XII IPA 2",
    grade: "XII",
    email: "tiara.anindya@siswa.sipsi.sch.id",
    phone: "0817-6701-4005",
    parentName: "Bambang Wijaya",
    parentPhone: "0817-9301-4005",
    mobileAccountStatus: "aktif",
    faceEnrollmentStatus: "terdaftar",
  },
];

export const VALID_ATTENDANCE_STATUSES: AttendanceStatus[] = [
  "hadir",
  "terlambat",
  "izin",
  "sakit",
  "tidak_hadir",
];

export function resolveActiveSchoolDay(): SchoolDayName {
  const todayName = getIndonesianDayName();
  if (todayName === "Minggu" || todayName === "Sabtu") {
    return "Senin";
  }
  return todayName;
}

export function computeSessionStats(
  students: GuruSessionStudentRecord[],
): GuruSessionStats {
  let hadir = 0;
  let terlambat = 0;
  let izin = 0;
  let sakit = 0;
  let alpa = 0;

  for (const s of students) {
    if (s.status === "hadir") hadir += 1;
    else if (s.status === "terlambat") terlambat += 1;
    else if (s.status === "izin") izin += 1;
    else if (s.status === "sakit") sakit += 1;
    else alpa += 1;
  }

  const totalStudents = students.length;
  const attendanceRate =
    totalStudents > 0
      ? Number((((hadir + terlambat) / totalStudents) * 100).toFixed(1))
      : 0;

  return {
    totalStudents,
    hadir,
    terlambat,
    izin,
    sakit,
    alpa,
    attendanceRate,
  };
}

function buildStudentRecordsForClass(
  classId: string,
  overrides: Record<
    string,
    {
      status: AttendanceStatus;
      checkInTime?: string | null;
      gpsDistanceMeters?: number | null;
      verificationMethod?: "gps_wajah" | "manual_guru" | "belum_absen";
      notes?: string;
    }
  >,
  defaultStatus: AttendanceStatus,
  defaultCheckIn: string | null,
  timestampIso: string,
): GuruSessionStudentRecord[] {
  return DEV_STUDENTS_BASE.filter((s) => s.classId === classId).map(
    (student, idx) => {
      const ov = overrides[student.id];
      const status = ov?.status ?? defaultStatus;
      const isPresent = status === "hadir" || status === "terlambat";
      const checkInTime =
        ov?.checkInTime !== undefined
          ? ov.checkInTime
          : isPresent
            ? defaultCheckIn
            : null;
      const verificationMethod =
        ov?.verificationMethod ??
        (isPresent
          ? student.mobileAccountStatus === "aktif"
            ? "gps_wajah"
            : "manual_guru"
          : status === "tidak_hadir"
            ? "belum_absen"
            : "manual_guru");
      const gpsDistanceMeters =
        ov?.gpsDistanceMeters !== undefined
          ? ov.gpsDistanceMeters
          : verificationMethod === "gps_wajah"
            ? 12 + ((idx * 5) % 21)
            : null;

      return {
        studentId: student.id,
        nis: student.nis,
        nisn: student.nisn,
        studentName: student.name,
        gender: student.gender,
        status,
        checkInTime,
        gpsDistanceMeters,
        verificationMethod,
        notes: ov?.notes ?? (status === "hadir" ? "Tepat waktu" : ""),
        updatedAt: timestampIso,
      };
    },
  );
}

function createSessionObject(params: {
  id: string;
  scheduleId: string | null;
  classId: string;
  subjectId: string;
  room?: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  radiusMeters: number;
  status: AttendanceSessionStatus;
  startedAt: string | null;
  finishedAt: string | null;
  notes: string;
  students: GuruSessionStudentRecord[];
  teacherName?: string;
  teacherNip?: string;
  teacherId?: string;
}): GuruAttendanceSession {
  const cls =
    DEV_CLASSES_BASE.find((c) => c.id === params.classId) ??
    DEV_CLASSES_BASE[0];
  const subj =
    DEV_SUBJECTS_BASE.find((m) => m.id === params.subjectId) ??
    DEV_SUBJECTS_BASE[0];
  const nowIso = new Date().toISOString();

  return {
    id: params.id,
    scheduleId: params.scheduleId,
    teacherId: params.teacherId ?? "dev-guru-01",
    teacherName: params.teacherName ?? "Siti Rahmawati, S.Pd.",
    teacherNip: params.teacherNip ?? "19860921 201101 2 011",
    classId: cls.id,
    className: cls.name,
    grade: cls.grade,
    subjectId: subj.id,
    subjectCode: subj.code,
    subjectName: subj.name,
    room: params.room ?? cls.room,
    date: params.date,
    startTime: params.startTime,
    endTime: params.endTime,
    durationMinutes: params.durationMinutes,
    radiusMeters: params.radiusMeters,
    status: params.status,
    startedAt: params.startedAt,
    finishedAt: params.finishedAt,
    notes: params.notes,
    createdAt: params.startedAt ?? nowIso,
    updatedAt: params.finishedAt ?? params.startedAt ?? nowIso,
    stats: computeSessionStats(params.students),
    students: params.students,
  };
}

function buildSeedDevSessions(): GuruAttendanceSession[] {
  const todayIso = getLocalIsoDate();
  const yesterdayIso = addLocalDays(todayIso, -1);
  const twoDaysAgoIso = addLocalDays(todayIso, -2);
  const fourDaysAgoIso = addLocalDays(todayIso, -4);
  const sixDaysAgoIso = addLocalDays(todayIso, -6);
  const activeDay = resolveActiveSchoolDay();
  const todaySchedules = DEV_SCHEDULES_BASE.filter((s) => s.day === activeDay);

  const firstToday = todaySchedules[0] ?? DEV_SCHEDULES_BASE[0];
  const secondToday = todaySchedules[1] ?? DEV_SCHEDULES_BASE[1];

  const sessions: GuruAttendanceSession[] = [];

  // 1. Sesi Hari Ini #1 — SUDAH SELESAI
  sessions.push(
    createSessionObject({
      id: "sesi-dev-today-01",
      scheduleId: firstToday.id,
      classId: firstToday.classId,
      subjectId: firstToday.subjectId,
      room: firstToday.room,
      date: todayIso,
      startTime: firstToday.startTime,
      endTime: firstToday.endTime,
      durationMinutes: 90,
      radiusMeters: 100,
      status: "selesai",
      startedAt: `${todayIso}T${firstToday.startTime}:00`,
      finishedAt: `${todayIso}T${firstToday.endTime}:00`,
      notes: "Materi Persamaan Linear & Evaluasi Latihan Soal",
      students: buildStudentRecordsForClass(
        firstToday.classId,
        {
          "std-102": {
            status: "terlambat",
            checkInTime: "07:38",
            notes: "Terlambat 8 menit",
          },
          "std-103": {
            status: "sakit",
            checkInTime: null,
            notes: "Surat keterangan orang tua diterima",
          },
          "std-202": {
            status: "terlambat",
            checkInTime: "07:39",
            notes: "Dari UKS",
          },
          "std-302": {
            status: "izin",
            checkInTime: null,
            notes: "Dispensasi lomba OSN Matematika",
          },
          "std-402": {
            status: "tidak_hadir",
            checkInTime: null,
            notes: "Tanpa keterangan",
          },
        },
        "hadir",
        firstToday.startTime,
        `${todayIso}T${firstToday.endTime}:00`,
      ),
    }),
  );

  // 2. Sesi Hari Ini #2 — SEDANG BERLANGSUNG (jika ada jadwal ke-2 hari ini)
  if (secondToday) {
    sessions.push(
      createSessionObject({
        id: "sesi-dev-today-02",
        scheduleId: secondToday.id,
        classId: secondToday.classId,
        subjectId: secondToday.subjectId,
        room: secondToday.room,
        date: todayIso,
        startTime: secondToday.startTime,
        endTime: secondToday.endTime,
        durationMinutes: 90,
        radiusMeters: 100,
        status: "berlangsung",
        startedAt: `${todayIso}T${secondToday.startTime}:00`,
        finishedAt: null,
        notes: "Sesi aktif berjalan — menunggu konfirmasi seluruh siswa",
        students: buildStudentRecordsForClass(
          secondToday.classId,
          {
            "std-202": {
              status: "terlambat",
              checkInTime: "09:38",
              notes: "Terlambat 8 menit dari UKS",
            },
            "std-206": {
              status: "tidak_hadir",
              checkInTime: null,
              notes: "Belum melakukan presensi",
            },
            "std-104": {
              status: "tidak_hadir",
              checkInTime: null,
              notes: "Belum hadir",
            },
            "std-304": {
              status: "terlambat",
              checkInTime: "10:24",
              notes: "Terlambat 9 menit",
            },
            "std-402": {
              status: "tidak_hadir",
              checkInTime: null,
              notes: "Belum ada kabar",
            },
          },
          "hadir",
          secondToday.startTime,
          `${todayIso}T${secondToday.startTime}:15`,
        ),
      }),
    );
  }

  // 3. Riwayat Kemarin — XII IPA 1 (Matematika Wajib)
  sessions.push(
    createSessionObject({
      id: "sesi-dev-hist-01",
      scheduleId: "jdw-04",
      classId: "xii-ipa-1",
      subjectId: "mapel-mat-w",
      room: "Ruang C-301",
      date: yesterdayIso,
      startTime: "07:30",
      endTime: "09:00",
      durationMinutes: 90,
      radiusMeters: 100,
      status: "selesai",
      startedAt: `${yesterdayIso}T07:30:00`,
      finishedAt: `${yesterdayIso}T09:00:00`,
      notes: "Pembahasan Statistika & Distribusi Data Kelompok",
      students: buildStudentRecordsForClass(
        "xii-ipa-1",
        {
          "std-302": {
            status: "izin",
            checkInTime: null,
            notes: "Dispensasi lomba OSN Matematika",
          },
          "std-304": {
            status: "terlambat",
            checkInTime: "07:39",
            notes: "Terlambat 9 menit",
          },
        },
        "hadir",
        "07:25",
        `${yesterdayIso}T09:00:00`,
      ),
    }),
  );

  // 4. Riwayat Kemarin — XII IPA 2 (Matematika Peminatan)
  sessions.push(
    createSessionObject({
      id: "sesi-dev-hist-02",
      scheduleId: "jdw-07",
      classId: "xii-ipa-2",
      subjectId: "mapel-mat-p",
      room: "Ruang C-302",
      date: yesterdayIso,
      startTime: "10:15",
      endTime: "11:45",
      durationMinutes: 90,
      radiusMeters: 120,
      status: "selesai",
      startedAt: `${yesterdayIso}T10:15:00`,
      finishedAt: `${yesterdayIso}T11:45:00`,
      notes: "Turunan Fungsi Trigonometri",
      students: buildStudentRecordsForClass(
        "xii-ipa-2",
        {
          "std-402": {
            status: "tidak_hadir",
            checkInTime: null,
            notes: "Tanpa keterangan",
          },
          "std-404": {
            status: "izin",
            checkInTime: null,
            notes: "Urusan keluarga (izin wali)",
          },
        },
        "hadir",
        "10:12",
        `${yesterdayIso}T11:45:00`,
      ),
    }),
  );

  // 5. Riwayat 2 Hari Lalu — X IPA 1
  sessions.push(
    createSessionObject({
      id: "sesi-dev-hist-03",
      scheduleId: "jdw-06",
      classId: "x-ipa-1",
      subjectId: "mapel-mat-w",
      room: "Ruang A-101",
      date: twoDaysAgoIso,
      startTime: "08:15",
      endTime: "09:45",
      durationMinutes: 90,
      radiusMeters: 100,
      status: "selesai",
      startedAt: `${twoDaysAgoIso}T08:15:00`,
      finishedAt: `${twoDaysAgoIso}T09:45:00`,
      notes: "Latihan Fungsi Kuadrat",
      students: buildStudentRecordsForClass(
        "x-ipa-1",
        {
          "std-104": {
            status: "tidak_hadir",
            checkInTime: null,
            notes: "Belum ada konfirmasi orang tua",
          },
        },
        "hadir",
        "08:11",
        `${twoDaysAgoIso}T09:45:00`,
      ),
    }),
  );

  // 6. Riwayat 4 Hari Lalu — XI IPA 1
  sessions.push(
    createSessionObject({
      id: "sesi-dev-hist-04",
      scheduleId: "jdw-08",
      classId: "xi-ipa-1",
      subjectId: "mapel-mat-w",
      room: "Ruang B-203",
      date: fourDaysAgoIso,
      startTime: "07:30",
      endTime: "09:00",
      durationMinutes: 90,
      radiusMeters: 100,
      status: "selesai",
      startedAt: `${fourDaysAgoIso}T07:30:00`,
      finishedAt: `${fourDaysAgoIso}T09:00:00`,
      notes: "Matriks & Determinan Ordo 3x3",
      students: buildStudentRecordsForClass(
        "xi-ipa-1",
        {
          "std-203": {
            status: "sakit",
            checkInTime: null,
            notes: "Demam ringan (izin orang tua)",
          },
        },
        "hadir",
        "07:24",
        `${fourDaysAgoIso}T09:00:00`,
      ),
    }),
  );

  // 7. Riwayat 6 Hari Lalu — XII IPA 2 & XII IPA 1
  sessions.push(
    createSessionObject({
      id: "sesi-dev-hist-05",
      scheduleId: "jdw-10",
      classId: "xii-ipa-1",
      subjectId: "mapel-mat-p",
      room: "Ruang C-301",
      date: sixDaysAgoIso,
      startTime: "07:30",
      endTime: "09:00",
      durationMinutes: 90,
      radiusMeters: 100,
      status: "selesai",
      startedAt: `${sixDaysAgoIso}T07:30:00`,
      finishedAt: `${sixDaysAgoIso}T09:00:00`,
      notes: "Limit Tak Hingga",
      students: buildStudentRecordsForClass(
        "xii-ipa-1",
        {
          "std-304": {
            status: "tidak_hadir",
            checkInTime: null,
            notes: "Tanpa keterangan",
          },
        },
        "hadir",
        "07:26",
        `${sixDaysAgoIso}T09:00:00`,
      ),
    }),
  );

  sessions.push(
    createSessionObject({
      id: "sesi-dev-hist-06",
      scheduleId: "jdw-11",
      classId: "xii-ipa-2",
      subjectId: "mapel-mat-p",
      room: "Ruang C-302",
      date: sixDaysAgoIso,
      startTime: "09:30",
      endTime: "11:00",
      durationMinutes: 90,
      radiusMeters: 100,
      status: "selesai",
      startedAt: `${sixDaysAgoIso}T09:30:00`,
      finishedAt: `${sixDaysAgoIso}T11:00:00`,
      notes: "Evaluasi Bab Limit Trigonometri",
      students: buildStudentRecordsForClass(
        "xii-ipa-2",
        {
          "std-402": {
            status: "sakit",
            checkInTime: null,
            notes: "Surat keterangan dokter",
          },
          "std-404": {
            status: "terlambat",
            checkInTime: "09:42",
            notes: "Terlambat 12 menit",
          },
        },
        "hadir",
        "09:25",
        `${sixDaysAgoIso}T11:00:00`,
      ),
    }),
  );

  return sessions;
}

export function loadDevSessions(): GuruAttendanceSession[] {
  try {
    const raw = sessionStorage.getItem(DEV_SESSIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GuruAttendanceSession[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((session) => ({
          ...session,
          stats: computeSessionStats(session.students),
        }));
      }
    }
  } catch {
    // Fallback ke seed
  }

  const seeded = buildSeedDevSessions();
  saveDevSessions(seeded);
  return seeded;
}

export function saveDevSessions(sessions: GuruAttendanceSession[]): void {
  try {
    sessionStorage.setItem(DEV_SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Abaikan jika storage penuh / private mode
  }
}

export function devCreateSession(
  payload: CreateGuruSessionPayload,
  user: SipsiUser | null,
): GuruAttendanceSession {
  const cls = DEV_CLASSES_BASE.find((c) => c.id === payload.classId);
  if (!cls) {
    throw new Error(
      "Kelas tidak valid atau bukan merupakan kelas yang ditugaskan kepada Anda.",
    );
  }

  const assignedSubject = cls.subjectsTaught.find(
    (s) => s.id === payload.subjectId,
  );
  if (!assignedSubject) {
    throw new Error(
      `Mata pelajaran yang dipilih tidak ditugaskan kepada Anda pada kelas ${cls.name}.`,
    );
  }

  if (!payload.startTime || !payload.endTime || payload.startTime >= payload.endTime) {
    throw new Error("Jam selesai harus lebih besar dari jam mulai.");
  }

  if (payload.durationMinutes < 10 || payload.durationMinutes > 240) {
    throw new Error("Durasi sesi harus antara 10 hingga 240 menit.");
  }

  if (payload.radiusMeters < 20 || payload.radiusMeters > 500) {
    throw new Error("Radius lokasi GPS harus antara 20 hingga 500 meter.");
  }

  const existing = loadDevSessions();

  // Cegah sesi ganda pada jadwal yang sama atau kombinasi kelas+mapel+tanggal+jam mulai yang sama
  const duplicate = existing.find((item) => {
    if (item.date !== payload.date) return false;
    if (
      payload.scheduleId &&
      item.scheduleId &&
      item.scheduleId === payload.scheduleId
    ) {
      return true;
    }
    return (
      item.classId === payload.classId &&
      item.subjectId === payload.subjectId &&
      item.startTime === payload.startTime
    );
  });

  if (duplicate) {
    throw new Error(
      `Sesi untuk ${cls.name} (${assignedSubject.name}) pada tanggal & jadwal ini sudah ada dengan status "${duplicate.status === "belum_dimulai" ? "Belum Dimulai" : duplicate.status === "berlangsung" ? "Berlangsung" : "Selesai"}".`,
    );
  }

  const nowIso = new Date().toISOString();
  const initialStudents = buildStudentRecordsForClass(
    cls.id,
    {},
    "tidak_hadir",
    null,
    nowIso,
  ).map((s) => ({
    ...s,
    verificationMethod: "belum_absen" as const,
    notes: "Menunggu sesi dimulai",
  }));

  const created = createSessionObject({
    id: `sesi-dev-${Date.now()}`,
    scheduleId: payload.scheduleId ?? null,
    classId: cls.id,
    subjectId: assignedSubject.id,
    room: payload.room?.trim() || cls.room,
    date: payload.date,
    startTime: payload.startTime,
    endTime: payload.endTime,
    durationMinutes: payload.durationMinutes,
    radiusMeters: payload.radiusMeters,
    status: "belum_dimulai",
    startedAt: null,
    finishedAt: null,
    notes: payload.notes?.trim() ?? "",
    students: initialStudents,
    teacherId: user?.id ?? "dev-guru-01",
    teacherName: user?.name ?? "Siti Rahmawati, S.Pd.",
    teacherNip: user?.nip ?? "19860921 201101 2 011",
  });

  saveDevSessions([created, ...existing]);
  return created;
}

export function devStartSession(sessionId: string): GuruAttendanceSession {
  const sessions = loadDevSessions();
  const targetIndex = sessions.findIndex((s) => s.id === sessionId);
  if (targetIndex === -1) {
    throw new Error("Sesi absensi tidak ditemukan.");
  }

  const target = sessions[targetIndex];
  if (target.status === "selesai") {
    throw new Error("Sesi yang sudah selesai tidak dapat dimulai ulang.");
  }
  if (target.status === "berlangsung") {
    return target;
  }

  // Validasi: tidak ada sesi lain yang masih berlangsung pada kelas & tanggal yang sama
  const conflictingActive = sessions.find(
    (s) =>
      s.id !== target.id &&
      s.classId === target.classId &&
      s.date === target.date &&
      s.status === "berlangsung",
  );
  if (conflictingActive) {
    throw new Error(
      `Masih ada sesi berlangsung pada kelas ${target.className}. Akhiri sesi sebelumnya terlebih dahulu.`,
    );
  }

  const nowIso = new Date().toISOString();
  const updated: GuruAttendanceSession = {
    ...target,
    status: "berlangsung",
    startedAt: nowIso,
    updatedAt: nowIso,
    students: target.students.map((s) => ({
      ...s,
      notes: s.notes === "Menunggu sesi dimulai" ? "" : s.notes,
      updatedAt: nowIso,
    })),
  };
  updated.stats = computeSessionStats(updated.students);

  const next = [...sessions];
  next[targetIndex] = updated;
  saveDevSessions(next);
  return updated;
}

export function devSaveSessionAttendance(
  sessionId: string,
  payload: SaveSessionAttendancePayload,
): GuruAttendanceSession {
  const sessions = loadDevSessions();
  const targetIndex = sessions.findIndex((s) => s.id === sessionId);
  if (targetIndex === -1) {
    throw new Error("Sesi absensi tidak ditemukan.");
  }

  const target = sessions[targetIndex];
  if (target.status === "selesai") {
    throw new Error(
      "Sesi absensi sudah selesai dan terkunci. Perubahan kehadiran tidak diizinkan.",
    );
  }
  if (target.status !== "berlangsung") {
    throw new Error(
      "Sesi absensi belum dimulai. Mulai sesi terlebih dahulu sebelum mengisi kehadiran.",
    );
  }

  // Validasi seluruh status & cegah duplikasi studentId dalam payload
  const seenIds = new Set<string>();
  const updateMap = new Map<
    string,
    { status: AttendanceStatus; notes: string }
  >();
  for (const rec of payload.records) {
    if (seenIds.has(rec.studentId)) {
      throw new Error("Terdeteksi data siswa ganda dalam permintaan simpan.");
    }
    if (!VALID_ATTENDANCE_STATUSES.includes(rec.status)) {
      throw new Error(`Status kehadiran tidak valid untuk siswa ${rec.studentId}.`);
    }
    seenIds.add(rec.studentId);
    updateMap.set(rec.studentId, {
      status: rec.status,
      notes: rec.notes.trim().slice(0, 200),
    });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;

  const updatedStudents = target.students.map((student) => {
    const incoming = updateMap.get(student.studentId);
    if (!incoming) return student;

    const statusChanged = incoming.status !== student.status;
    const isPresent =
      incoming.status === "hadir" || incoming.status === "terlambat";

    return {
      ...student,
      status: incoming.status,
      notes: incoming.notes,
      checkInTime: isPresent
        ? student.checkInTime ?? hhmm
        : null,
      verificationMethod: statusChanged
        ? incoming.status === "tidak_hadir"
          ? ("belum_absen" as const)
          : ("manual_guru" as const)
        : student.verificationMethod,
      gpsDistanceMeters:
        statusChanged && incoming.status === "tidak_hadir"
          ? null
          : student.gpsDistanceMeters,
      updatedAt: nowIso,
    };
  });

  const updated: GuruAttendanceSession = {
    ...target,
    students: updatedStudents,
    stats: computeSessionStats(updatedStudents),
    updatedAt: nowIso,
  };

  const next = [...sessions];
  next[targetIndex] = updated;
  saveDevSessions(next);
  return updated;
}

export function devFinishSession(sessionId: string): GuruAttendanceSession {
  const sessions = loadDevSessions();
  const targetIndex = sessions.findIndex((s) => s.id === sessionId);
  if (targetIndex === -1) {
    throw new Error("Sesi absensi tidak ditemukan.");
  }

  const target = sessions[targetIndex];
  if (target.status === "selesai") {
    return target;
  }
  if (target.status !== "berlangsung") {
    throw new Error(
      "Hanya sesi yang sedang berlangsung yang dapat diakhiri.",
    );
  }

  const nowIso = new Date().toISOString();
  const updated: GuruAttendanceSession = {
    ...target,
    status: "selesai",
    finishedAt: nowIso,
    updatedAt: nowIso,
    stats: computeSessionStats(target.students),
  };

  const next = [...sessions];
  next[targetIndex] = updated;
  saveDevSessions(next);
  return updated;
}
