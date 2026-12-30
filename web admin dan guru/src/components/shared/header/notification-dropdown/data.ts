import type { NotificationItem } from "./types";

export const notifications: NotificationItem[] = [
  {
    id: "1",
    name: "Siti Rahmawati",
    actionKey: "requestsPermission",
    project: "Sesi Absensi X IPA 1",
    timeKey: "minAgo",
    timeCount: 5,
    status: "online",
  },
  {
    id: "2",
    name: "Ahmad Fauzi",
    actionKey: "requestsPermission",
    project: "Rekap Presensi XI IPS 2",
    timeKey: "minAgo",
    timeCount: 15,
    status: "online",
  },
  {
    id: "3",
    name: "Dewi Lestari",
    actionKey: "requestsPermission",
    project: "Jadwal Matematika XII IPA 1",
    timeKey: "hrAgo",
    timeCount: 1,
    status: "offline",
  },
];
