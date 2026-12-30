import {
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  DocIcon,
  FilePdfIcon,
  GearIcon,
  LayoutGridIcon,
  SparkIcon,
  TableIcon,
  TaskIcon,
  UserCircleIcon,
  UsersIcon,
} from "@/icons";
import type { NavItem } from "./types";

export const navItems: NavItem[] = [
  {
    icon: <LayoutGridIcon className="size-5.5" />,
    key: "dashboardAdmin",
    path: "/dashboard-admin",
    roles: ["admin"],
  },
  {
    icon: <TaskIcon className="size-5.5" />,
    key: "dashboardGuru",
    path: "/dashboard-guru",
    roles: ["admin", "guru"],
  },
  {
    icon: <ClockIcon className="size-5.5" />,
    key: "sesiAbsensi",
    path: "/sesi-absensi",
    roles: ["admin", "guru"],
  },
  {
    icon: <SparkIcon className="size-5.5" />,
    key: "tugasAi",
    path: "/tugas",
    roles: ["guru"],
  },
  {
    icon: <CheckCircleIcon className="size-5.5" />,
    key: "rekapAbsensi",
    path: "/rekap-absensi",
    roles: ["admin", "guru"],
  },
  {
    icon: <FilePdfIcon className="size-5.5" />,
    key: "laporan",
    path: "/laporan",
    roles: ["admin", "guru"],
  },
];

export const academicItems: NavItem[] = [
  {
    icon: <UsersIcon className="size-5.5" />,
    key: "dataSiswa",
    path: "/data-siswa",
    roles: ["admin", "guru"],
  },
  {
    icon: <UserCircleIcon className="size-5.5" />,
    key: "dataGuru",
    path: "/data-guru",
    roles: ["admin"],
  },
  {
    icon: <TableIcon className="size-5.5" />,
    key: "dataKelas",
    path: "/data-kelas",
    roles: ["admin", "guru"],
  },
  {
    icon: <DocIcon className="size-5.5" />,
    key: "mataPelajaran",
    path: "/mata-pelajaran",
    roles: ["admin", "guru"],
  },
  {
    icon: <CalendarIcon className="size-5.5" />,
    key: "jadwal",
    path: "/jadwal",
    roles: ["admin", "guru"],
  },
];

export const othersItems: NavItem[] = [
  {
    icon: <GearIcon className="size-5.5" />,
    key: "pengaturan",
    path: "/pengaturan",
    roles: ["admin", "guru"],
  },
];
