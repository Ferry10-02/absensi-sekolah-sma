import { DevDataNotice } from "@/components/shared/dev-data-notice";
import {
  EmptyStateCard,
  ErrorStateCard,
  TableSkeleton,
} from "@/components/shared/motion/loading-states";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/contexts";
import {
  CalendarIcon,
  ClockIcon,
  DownloadIcon,
  EyeIcon,
  PlayIcon,
  SearchIcon,
  TableIcon,
} from "@/icons";
import { fetchGuruSchedules } from "@/services/guru-api";
import type {
  DataSourceMode,
  GuruScheduleItem,
  ScheduleSessionState,
  SchoolDayName,
} from "@/types/guru";
import {
  cn,
  downloadCsvFile,
  formatIndonesianNumber,
  getIndonesianDayName,
  getLocalIsoDate,
} from "@/utils";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";

const DAY_TABS: ("ALL" | SchoolDayName)[] = [
  "ALL",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

const SESSION_BADGE: Record<
  ScheduleSessionState,
  { label: string; color: "primary" | "success" | "warning" | "gray" }
> = {
  belum_dimulai: { label: "Belum Dimulai", color: "warning" },
  berlangsung: { label: "Berlangsung", color: "primary" },
  selesai: { label: "Selesai", color: "success" },
  akan_datang: { label: "Belum Dibuat", color: "gray" },
  terjadwal: { label: "Terjadwal", color: "gray" },
};

interface FetchState {
  loading: boolean;
  error: string | null;
  items: GuruScheduleItem[];
  source: DataSourceMode;
}

export function GuruJadwalView() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const initialMapelParam = searchParams.get("mapel") ?? "ALL";
  const initialKelasParam = searchParams.get("kelas") ?? "ALL";

  const [selectedDay, setSelectedDay] = useState<"ALL" | SchoolDayName>("ALL");
  const [selectedClass, setSelectedClass] = useState<string>(initialKelasParam);
  const [selectedSubject, setSelectedSubject] =
    useState<string>(initialMapelParam);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [detailSchedule, setDetailSchedule] = useState<GuruScheduleItem | null>(
    null,
  );
  const [reloadNonce, setReloadNonce] = useState(0);

  const [state, setState] = useState<FetchState>({
    loading: true,
    error: null,
    items: [],
    source: "dev-sample",
  });

  useEffect(() => {
    const controller = new AbortController();
    fetchGuruSchedules(controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          error: null,
          items: res.data,
          source: res.source,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error:
            err instanceof Error
              ? err.message
              : "Gagal mengambil jadwal mengajar.",
        }));
      });
    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  const todayName = getIndonesianDayName();

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of state.items) {
      map.set(item.classId, item.className);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [state.items]);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of state.items) {
      map.set(item.subjectId, `${item.subjectCode} - ${item.subjectName}`);
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [state.items]);

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.items
      .filter((item) => {
        if (selectedDay !== "ALL" && item.day !== selectedDay) return false;
        if (selectedClass !== "ALL" && item.classId !== selectedClass)
          return false;
        if (selectedSubject !== "ALL" && item.subjectId !== selectedSubject)
          return false;
        if (q) {
          const hay =
            `${item.day} ${item.className} ${item.subjectName} ${item.subjectCode} ${item.room}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          a.dayOrder - b.dayOrder || a.startTime.localeCompare(b.startTime),
      );
  }, [state.items, selectedDay, selectedClass, selectedSubject, searchQuery]);

  const groupedByDay = useMemo(() => {
    const map = new Map<SchoolDayName, GuruScheduleItem[]>();
    for (const item of filteredSchedules) {
      const list = map.get(item.day) ?? [];
      list.push(item);
      map.set(item.day, list);
    }
    return Array.from(map.entries());
  }, [filteredSchedules]);

  const activeSessionCount = state.items.filter(
    (s) => s.sessionState === "berlangsung",
  ).length;
  const todayScheduleCount = state.items.filter(
    (s) => s.sessionState !== "terjadwal",
  ).length;

  const hasActiveFilters =
    selectedDay !== "ALL" ||
    selectedClass !== "ALL" ||
    selectedSubject !== "ALL" ||
    searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setSelectedDay("ALL");
    setSelectedClass("ALL");
    setSelectedSubject("ALL");
    setSearchQuery("");
  };

  const handleExportCsv = () => {
    if (filteredSchedules.length === 0) {
      toast({
        title: "Tidak ada jadwal untuk diekspor",
        description: "Ubah filter agar minimal satu jadwal tampil.",
        variant: "warning",
      });
      return;
    }

    downloadCsvFile(
      `jadwal-mengajar-guru-${getLocalIsoDate()}.csv`,
      [
        "Hari",
        "Jam Mulai",
        "Jam Selesai",
        "Kelas",
        "Kode Mapel",
        "Mata Pelajaran",
        "Ruang",
        "Jumlah Siswa",
        "Status Hari Ini",
      ],
      filteredSchedules.map((s) => [
        s.day,
        s.startTime,
        s.endTime,
        s.className,
        s.subjectCode,
        s.subjectName,
        s.room,
        s.totalStudents,
        SESSION_BADGE[s.sessionState].label,
      ]),
    );

    toast({
      title: "Jadwal mengajar berhasil diekspor",
      description: `${filteredSchedules.length} baris jadwal disimpan sebagai berkas CSV.`,
      variant: "success",
    });
  };

  return (
    <>
      <PageMeta
        title="Jadwal Mengajar | SIPSI Absensi"
        description="Daftar jadwal mengajar mingguan guru per hari, kelas, mata pelajaran, dan ruang kelas."
      />
      <PageBreadcrumb pageTitle="Jadwal Mengajar" />

      <div className="space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Jadwal Mengajar Saya
              </h1>
              <Badge variant="light" color="primary" size="sm">
                Semester Ganjil 2026/2027
              </Badge>
            </div>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Menampilkan jadwal kelas yang ditugaskan kepada Anda beserta akses cepat pembukaan sesi presensi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              className="gap-2"
            >
              <DownloadIcon className="size-4" />
              <span>Ekspor CSV</span>
            </Button>
            <Button
              size="sm"
              nativeButton={false}
              render={<Link to="/sesi-absensi" />}
              className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
            >
              <PlayIcon className="size-4" />
              <span>Buka Sesi Absensi</span>
            </Button>
          </div>
        </div>

        <DevDataNotice source={state.source} moduleName="Jadwal Mengajar" />

        {/* 3 Ringkasan Cepat */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Total Pertemuan / Minggu
              </span>
              <CalendarIcon className="size-5 text-royal-600 dark:text-brand-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(state.items.length)} Sesi
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Tersebar pada {classOptions.length} kelas aktif
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Jadwal Hari Fokus
              </span>
              <ClockIcon className="size-5 text-sky-600 dark:text-sky-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(todayScheduleCount)} Sesi
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              Hari sistem: {todayName}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                Sesi Absensi Aktif
              </span>
              <TableIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
              {formatIndonesianNumber(activeSessionCount)} Sesi
            </p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {activeSessionCount > 0
                ? "Sedang menerima presensi siswa"
                : "Tidak ada sesi aktif saat ini"}
            </p>
          </div>
        </div>

        {/* Panel Filter */}
        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardContent className="space-y-4 p-4 sm:p-5">
            {/* Pill Hari */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Filter hari mengajar"
                className="flex flex-wrap items-center gap-1.5"
              >
                {DAY_TABS.map((day) => {
                  const active = selectedDay === day;
                  return (
                    <Button
                      key={day}
                      type="button"
                      size="xs"
                      variant={active ? "default" : "outline"}
                      onClick={() => setSelectedDay(day)}
                      className={cn(
                        active
                          ? "bg-royal-600 text-white hover:bg-royal-700"
                          : "bg-white dark:bg-gray-900",
                      )}
                    >
                      {day === "ALL" ? "Semua Hari" : day}
                    </Button>
                  );
                })}
              </div>

              <div className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-800 dark:bg-gray-900">
                <Button
                  type="button"
                  size="xs"
                  variant={viewMode === "cards" ? "default" : "ghost"}
                  onClick={() => setViewMode("cards")}
                  className={cn(
                    viewMode === "cards" &&
                      "bg-royal-600 text-white hover:bg-royal-700",
                  )}
                >
                  Kartu Harian
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={viewMode === "table" ? "default" : "ghost"}
                  onClick={() => setViewMode("table")}
                  className={cn(
                    viewMode === "table" &&
                      "bg-royal-600 text-white hover:bg-royal-700",
                  )}
                >
                  Tabel
                </Button>
              </div>
            </div>

            {/* Search + Dropdown Filter */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-5">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kelas, mata pelajaran, atau ruang..."
                  className="h-10 ps-10"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Filter berdasarkan kelas"
                  value={selectedClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="ALL">Semua Kelas Diampu</option>
                  {classOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Filter berdasarkan mata pelajaran"
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                >
                  <option value="ALL">Semua Mata Pelajaran</option>
                  {subjectOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center md:col-span-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!hasActiveFilters}
                  onClick={handleResetFilters}
                  className="h-10 w-full"
                >
                  Reset
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Konten Jadwal */}
        {state.loading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : state.error ? (
          <ErrorStateCard
            title="Gagal memuat jadwal mengajar"
            description={state.error}
            onRetry={() => setReloadNonce((n) => n + 1)}
          />
        ) : filteredSchedules.length === 0 ? (
          <EmptyStateCard
            title="Tidak ada jadwal yang sesuai filter"
            description="Coba pilih hari lain atau reset filter kelas dan mata pelajaran."
            action={
              hasActiveFilters ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  Reset Semua Filter
                </Button>
              ) : undefined
            }
          />
        ) : viewMode === "cards" ? (
          <div className="space-y-5">
            {groupedByDay.map(([day, items]) => (
              <Card
                key={day}
                className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800"
              >
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <div>
                    <CardTitle className="text-base font-semibold text-navy-900 dark:text-white/95">
                      {day}
                    </CardTitle>
                    <CardDescription>
                      {items.length} sesi mengajar terjadwal
                    </CardDescription>
                  </div>
                  <Badge variant="light" color="primary" size="sm">
                    {items.length} Kelas
                  </Badge>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {items.map((item) => {
                    const badge = SESSION_BADGE[item.sessionState];
                    const isActive = item.sessionState === "berlangsung";
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          "flex flex-col justify-between gap-3 rounded-xl border p-4 transition-colors",
                          isActive
                            ? "border-royal-200 bg-royal-50/55 dark:border-brand-500/35 dark:bg-brand-500/10"
                            : "border-gray-200/80 bg-gray-50/50 hover:border-gray-300 dark:border-gray-800 dark:bg-white/2",
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-navy-900 dark:text-white">
                                {item.className}
                              </span>
                              <Badge variant="light" color="info" size="sm">
                                {item.subjectCode}
                              </Badge>
                              <Badge
                                variant={isActive ? "solid" : "light"}
                                color={badge.color}
                                size="sm"
                              >
                                {badge.label}
                              </Badge>
                            </div>
                            <p className="mt-1 text-sm font-medium text-gray-700 dark:text-gray-200">
                              {item.subjectName}
                            </p>
                            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                              {item.startTime} – {item.endTime} WIB &middot;{" "}
                              {item.room} &middot; {item.totalStudents} siswa
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-200/60 pt-3 dark:border-gray-800">
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            onClick={() => setDetailSchedule(item)}
                            className="gap-1.5"
                          >
                            <EyeIcon className="size-3.5" />
                            <span>Detail</span>
                          </Button>
                          <Button
                            size="xs"
                            variant={isActive ? "default" : "outline"}
                            nativeButton={false}
                            render={
                              <Link
                                to={`/sesi-absensi?jadwalId=${encodeURIComponent(item.id)}`}
                              />
                            }
                            className={cn(
                              isActive &&
                                "bg-royal-600 text-white hover:bg-royal-700",
                            )}
                          >
                            {isActive ? "Pantau Sesi Aktif" : "Kelola Sesi"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="overflow-hidden rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="border-b border-gray-100 bg-gray-50/80 dark:border-gray-800 dark:bg-white/3">
                  <TableRow>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Hari &amp; Waktu
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Kelas
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Mata Pelajaran
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Ruang
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-start text-xs font-semibold text-gray-500 uppercase"
                    >
                      Status
                    </TableCell>
                    <TableCell
                      isHeader
                      className="px-4 py-3 text-end text-xs font-semibold text-gray-500 uppercase"
                    >
                      Aksi
                    </TableCell>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {filteredSchedules.map((item) => {
                    const badge = SESSION_BADGE[item.sessionState];
                    return (
                      <TableRow
                        key={item.id}
                        className="transition-colors hover:bg-gray-50/80 dark:hover:bg-white/2"
                      >
                        <TableCell className="px-4 py-3.5 text-sm">
                          <span className="font-semibold text-navy-900 dark:text-white">
                            {item.day}
                          </span>
                          <span className="block text-xs text-gray-500 tabular-nums dark:text-gray-400">
                            {item.startTime} – {item.endTime} WIB
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-sm font-medium text-navy-900 dark:text-white">
                          {item.className}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-sm text-gray-700 dark:text-gray-300">
                          <span className="font-medium">{item.subjectName}</span>
                          <span className="block text-xs text-gray-400">
                            Kode {item.subjectCode}
                          </span>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">
                          {item.room}
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          <Badge variant="light" color={badge.color} size="sm">
                            {badge.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-end">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => setDetailSchedule(item)}
                            >
                              Detail
                            </Button>
                            <Button
                              size="xs"
                              nativeButton={false}
                              render={
                                <Link
                                  to={`/sesi-absensi?jadwalId=${encodeURIComponent(item.id)}`}
                                />
                              }
                              className="bg-royal-600 text-white hover:bg-royal-700"
                            >
                              Sesi
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </Card>
        )}
      </div>

      {/* Dialog Detail Jadwal */}
      <Dialog
        open={Boolean(detailSchedule)}
        onOpenChange={(open) => {
          if (!open) setDetailSchedule(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {detailSchedule && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {detailSchedule.className} · {detailSchedule.subjectName}
                </DialogTitle>
                <DialogDescription>
                  Detail jadwal mengajar dan tautan cepat pengelolaan kelas.
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                  <span className="text-xs text-gray-500">Hari</span>
                  <p className="mt-0.5 font-semibold text-navy-900 dark:text-white">
                    {detailSchedule.day}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                  <span className="text-xs text-gray-500">Jam Pelajaran</span>
                  <p className="mt-0.5 font-semibold text-navy-900 tabular-nums dark:text-white">
                    {detailSchedule.startTime} – {detailSchedule.endTime} WIB
                  </p>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                  <span className="text-xs text-gray-500">Ruang Kelas</span>
                  <p className="mt-0.5 font-semibold text-navy-900 dark:text-white">
                    {detailSchedule.room}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 dark:border-gray-800 dark:bg-white/2">
                  <span className="text-xs text-gray-500">Jumlah Siswa</span>
                  <p className="mt-0.5 font-semibold text-navy-900 tabular-nums dark:text-white">
                    {detailSchedule.totalStudents} siswa
                  </p>
                </div>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  nativeButton={false}
                  render={
                    <Link
                      to={`/data-siswa?kelas=${encodeURIComponent(detailSchedule.classId)}`}
                    />
                  }
                >
                  Lihat Siswa Kelas
                </Button>
                <Button
                  nativeButton={false}
                  render={
                    <Link
                      to={`/sesi-absensi?jadwalId=${encodeURIComponent(detailSchedule.id)}`}
                    />
                  }
                  className="bg-royal-600 text-white hover:bg-royal-700"
                >
                  Buka / Kelola Sesi
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
