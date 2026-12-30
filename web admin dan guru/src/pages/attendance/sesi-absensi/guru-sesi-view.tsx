import { DevDataNotice } from "@/components/shared/dev-data-notice";
import {
  EmptyStateCard,
  ErrorStateCard,
  StatCardSkeleton,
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
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useAuth, useToast } from "@/contexts";
import {
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  EyeIcon,
  ListIcon,
  OctagonAlertIcon,
  PlayIcon,
  PlusIcon,
  RegenerateIcon,
  SearchIcon,
  UsersIcon,
} from "@/icons";
import { fetchGuruClasses, fetchGuruSchedules } from "@/services/guru-api";
import {
  createGuruSession,
  fetchGuruSessions,
  finishGuruSession,
  startGuruSession,
} from "@/services/guru-session-api";
import { resolveActiveSchoolDay } from "@/services/guru-session-store";
import type {
  AttendanceSessionStatus,
  DataSourceMode,
  GuruAttendanceSession,
  GuruClassItem,
  GuruScheduleItem,
} from "@/types/guru";
import {
  cn,
  formatIndonesianDateWithDay,
  formatIndonesianNumber,
  formatIndonesianPercent,
  getLocalIsoDate,
} from "@/utils";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { calcDurationMinutes, SESSION_STATUS_META } from "./session-ui-meta";

interface PageDataState {
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  sessions: GuruAttendanceSession[];
  schedules: GuruScheduleItem[];
  classes: GuruClassItem[];
  source: DataSourceMode;
}

interface CreateFormState {
  scheduleId: string;
  classId: string;
  subjectId: string;
  startTime: string;
  endTime: string;
  room: string;
  durationMinutes: number;
  radiusMeters: number;
  schoolLat: string;
  schoolLng: string;
  notes: string;
}

const LAST_LOCATION_STORAGE_KEY = "sipsi_guru_last_location_v1";
const SMAN1_BOJONEGARA_LAT = "-5.9707907";
const SMAN1_BOJONEGARA_LNG = "106.093545";

function loadSavedLocation(): { lat: string; lng: string } {
  try {
    const raw = window.localStorage.getItem(LAST_LOCATION_STORAGE_KEY);
    if (!raw) {
      return { lat: SMAN1_BOJONEGARA_LAT, lng: SMAN1_BOJONEGARA_LNG };
    }
    const parsed = JSON.parse(raw) as { lat?: string; lng?: string };
    return {
      lat:
        typeof parsed.lat === "string" && parsed.lat.trim()
          ? parsed.lat
          : SMAN1_BOJONEGARA_LAT,
      lng:
        typeof parsed.lng === "string" && parsed.lng.trim()
          ? parsed.lng
          : SMAN1_BOJONEGARA_LNG,
    };
  } catch {
    return { lat: SMAN1_BOJONEGARA_LAT, lng: SMAN1_BOJONEGARA_LNG };
  }
}

function saveLastLocation(lat: string, lng: string) {
  try {
    window.localStorage.setItem(
      LAST_LOCATION_STORAGE_KEY,
      JSON.stringify({ lat, lng }),
    );
  } catch {
    // Abaikan bila localStorage tidak tersedia
  }
}

function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, totalMinutes));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function pickAvailableTimeSlot(
  existingSessions: GuruAttendanceSession[],
  classId: string,
  subjectId: string,
): { startTime: string; endTime: string; durationMinutes: number } {
  const usedStarts = new Set(
    existingSessions
      .filter((s) => s.classId === classId && s.subjectId === subjectId)
      .map((s) => s.startTime),
  );

  const now = new Date();
  const rawMinutes = now.getHours() * 60 + now.getMinutes();
  let startMin = Math.floor(rawMinutes / 5) * 5;
  if (startMin > 22 * 60 + 30) {
    startMin = 22 * 60;
  }

  let candidateStart = formatMinutesToHHMM(startMin);
  let attempts = 0;
  while (usedStarts.has(candidateStart) && attempts < 60) {
    startMin = (startMin + 5) % (23 * 60);
    candidateStart = formatMinutesToHHMM(startMin);
    attempts += 1;
  }

  const endMin = Math.min(startMin + 90, 23 * 60 + 55);
  const candidateEnd = formatMinutesToHHMM(
    endMin > startMin ? endMin : Math.min(startMin + 15, 23 * 60 + 55),
  );

  return {
    startTime: candidateStart,
    endTime: candidateEnd,
    durationMinutes: calcDurationMinutes(candidateStart, candidateEnd),
  };
}

export function GuruSesiView() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [todayIso] = useState(() => getLocalIsoDate());
  const [activeDayName] = useState(() => resolveActiveSchoolDay());

  const [statusFilter, setStatusFilter] = useState<
    "ALL" | AttendanceSessionStatus
  >("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  const [state, setState] = useState<PageDataState>({
    loading: true,
    refreshing: false,
    error: null,
    sessions: [],
    schedules: [],
    classes: [],
    source: "dev-sample",
  });

  // Dialog Buat Sesi
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [form, setForm] = useState<CreateFormState>(() => {
    const saved = loadSavedLocation();
    return {
      scheduleId: "",
      classId: "",
      subjectId: "",
      startTime: "07:30",
      endTime: "09:00",
      room: "",
      durationMinutes: 90,
      radiusMeters: 100,
      schoolLat: saved.lat,
      schoolLng: saved.lng,
      notes: "",
    };
  });

  // Dialog Konfirmasi Mulai / Akhiri
  const [confirmStartSession, setConfirmStartSession] =
    useState<GuruAttendanceSession | null>(null);
  const [startRadius, setStartRadius] = useState<number>(100);
  const [startLat, setStartLat] = useState<string>("");
  const [startLng, setStartLng] = useState<string>("");
  const [startingSession, setStartingSession] = useState(false);

  const openStartDialog = (session: GuruAttendanceSession) => {
    const saved = loadSavedLocation();
    setStartRadius(session.radiusMeters || 100);
    setStartLat(
      session.schoolLat !== undefined ? String(session.schoolLat) : saved.lat,
    );
    setStartLng(
      session.schoolLng !== undefined ? String(session.schoolLng) : saved.lng,
    );
    setConfirmStartSession(session);
  };

  const requestBrowserLocation = (
    onResolved: (latStr: string, lngStr: string) => void,
  ) => {
    if (!navigator.geolocation) {
      toast({
        title: "Browser tidak mendukung GPS",
        description: "Masukkan koordinat Latitude & Longitude secara manual.",
        variant: "error",
      });
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latStr = pos.coords.latitude.toFixed(6);
        const lngStr = pos.coords.longitude.toFixed(6);
        saveLastLocation(latStr, lngStr);
        onResolved(latStr, lngStr);
        setLocatingGps(false);
        toast({
          title: "Lokasi GPS berhasil diambil",
          description: `Koordinat ${latStr}, ${lngStr} (akurasi ±${Math.round(pos.coords.accuracy)} m).`,
          variant: "success",
        });
      },
      (err) => {
        setLocatingGps(false);
        toast({
          title: "Gagal mengambil lokasi browser",
          description:
            err.message ||
            "Pastikan izin lokasi browser aktif atau isi Latitude/Longitude secara manual.",
          variant: "error",
        });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const [confirmFinishSession, setConfirmFinishSession] =
    useState<GuruAttendanceSession | null>(null);
  const [finishingSession, setFinishingSession] = useState(false);

  const handledJadwalParamRef = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchGuruSessions({ startDate: todayIso, endDate: todayIso }, controller.signal),
      fetchGuruSchedules(controller.signal),
      fetchGuruClasses(controller.signal),
    ])
      .then(([sessionsRes, schedulesRes, classesRes]) => {
        if (controller.signal.aborted) return;
        setState({
          loading: false,
          refreshing: false,
          error: null,
          sessions: sessionsRes.data,
          schedules: schedulesRes.data,
          classes: classesRes.data,
          source: sessionsRes.source,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          refreshing: false,
          error:
            err instanceof Error
              ? err.message
              : "Gagal mengambil data sesi absensi hari ini.",
        }));
      });

    return () => {
      controller.abort();
    };
  }, [todayIso, reloadNonce]);

  const todaySchedules = useMemo(
    () =>
      state.schedules
        .filter((s) => s.day === activeDayName)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [state.schedules, activeDayName],
  );

  // Map setiap jadwal hari ini ke sesi yang sudah terbuat (jika ada)
  const sessionByScheduleId = useMemo(() => {
    const map = new Map<string, GuruAttendanceSession>();
    for (const session of state.sessions) {
      if (session.scheduleId) {
        map.set(session.scheduleId, session);
      }
    }
    return map;
  }, [state.sessions]);

  const findExistingSessionForSchedule = (
    schedule: GuruScheduleItem,
  ): GuruAttendanceSession | undefined => {
    return (
      sessionByScheduleId.get(schedule.id) ??
      state.sessions.find(
        (s) =>
          s.classId === schedule.classId &&
          s.subjectId === schedule.subjectId &&
          s.startTime === schedule.startTime,
      )
    );
  };

  // Tangani query param ?jadwalId=... secara ramah dari Dashboard / Jadwal Mengajar
  const requestedJadwalId = searchParams.get("jadwalId");
  useEffect(() => {
    if (
      state.loading ||
      !requestedJadwalId ||
      handledJadwalParamRef.current === requestedJadwalId
    ) {
      return;
    }
    const targetSchedule = state.schedules.find(
      (s) => s.id === requestedJadwalId,
    );
    if (!targetSchedule) return;

    handledJadwalParamRef.current = requestedJadwalId;
    const existing = state.sessions.find(
      (s) =>
        s.scheduleId === targetSchedule.id ||
        (s.classId === targetSchedule.classId &&
          s.subjectId === targetSchedule.subjectId &&
          s.startTime === targetSchedule.startTime),
    );

    // Bersihkan query param agar tidak membuka ulang saat refresh
    searchParams.delete("jadwalId");
    setSearchParams(searchParams, { replace: true });

    if (existing) {
      if (existing.status === "berlangsung") {
        void navigate(`/sesi-absensi/${encodeURIComponent(existing.id)}/presensi`);
      } else {
        void navigate(`/sesi-absensi/${encodeURIComponent(existing.id)}`);
      }
      return;
    }

    // Jadwal belum punya sesi → buka modal buat sesi dengan data terisi otomatis
    const timer = window.setTimeout(() => {
      const saved = loadSavedLocation();
      setCreateError(null);
      setForm({
        scheduleId: targetSchedule.id,
        classId: targetSchedule.classId,
        subjectId: targetSchedule.subjectId,
        startTime: targetSchedule.startTime,
        endTime: targetSchedule.endTime,
        room: targetSchedule.room,
        durationMinutes: calcDurationMinutes(
          targetSchedule.startTime,
          targetSchedule.endTime,
        ),
        radiusMeters: 100,
        schoolLat: saved.lat,
        schoolLng: saved.lng,
        notes: "",
      });
      setCreateOpen(true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [
    state.loading,
    state.schedules,
    state.sessions,
    requestedJadwalId,
    searchParams,
    setSearchParams,
    navigate,
  ]);

  const selectedClassObj = useMemo(
    () => state.classes.find((c) => c.id === form.classId) ?? null,
    [state.classes, form.classId],
  );

  const availableSubjectsForSelectedClass = useMemo(
    () => selectedClassObj?.subjectsTaught ?? [],
    [selectedClassObj],
  );

  const duplicateInForm = useMemo(() => {
    if (!form.classId || !form.subjectId) return null;
    return (
      state.sessions.find((item) => {
        if (form.scheduleId && item.scheduleId === form.scheduleId) return true;
        return (
          item.classId === form.classId &&
          item.subjectId === form.subjectId &&
          item.startTime === form.startTime
        );
      }) ?? null
    );
  }, [state.sessions, form.scheduleId, form.classId, form.subjectId, form.startTime]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.sessions.filter((session) => {
      if (statusFilter !== "ALL" && session.status !== statusFilter)
        return false;
      if (q) {
        const hay =
          `${session.className} ${session.subjectName} ${session.subjectCode} ${session.room} ${session.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.sessions, statusFilter, searchQuery]);

  const countBelumDimulai = state.sessions.filter(
    (s) => s.status === "belum_dimulai",
  ).length;
  const countBerlangsung = state.sessions.filter(
    (s) => s.status === "berlangsung",
  ).length;
  const countSelesai = state.sessions.filter(
    (s) => s.status === "selesai",
  ).length;

  const handleRefresh = () => {
    setState((prev) => ({ ...prev, refreshing: true, error: null }));
    setReloadNonce((n) => n + 1);
  };

  const openCreateDialogForSchedule = (schedule?: GuruScheduleItem) => {
    const saved = loadSavedLocation();
    setCreateError(null);
    if (schedule) {
      setForm({
        scheduleId: schedule.id,
        classId: schedule.classId,
        subjectId: schedule.subjectId,
        startTime: schedule.startTime,
        endTime: schedule.endTime,
        room: schedule.room,
        durationMinutes: calcDurationMinutes(
          schedule.startTime,
          schedule.endTime,
        ),
        radiusMeters: 100,
        schoolLat: saved.lat,
        schoolLng: saved.lng,
        notes: "",
      });
    } else {
      const firstUncreated = todaySchedules.find(
        (sc) => !findExistingSessionForSchedule(sc),
      );
      if (firstUncreated) {
        setForm({
          scheduleId: firstUncreated.id,
          classId: firstUncreated.classId,
          subjectId: firstUncreated.subjectId,
          startTime: firstUncreated.startTime,
          endTime: firstUncreated.endTime,
          room: firstUncreated.room,
          durationMinutes: calcDurationMinutes(
            firstUncreated.startTime,
            firstUncreated.endTime,
          ),
          radiusMeters: 100,
          schoolLat: saved.lat,
          schoolLng: saved.lng,
          notes: "",
        });
      } else {
        const defaultCls = state.classes[0];
        const defaultSubj = defaultCls?.subjectsTaught[0];
        const slot = pickAvailableTimeSlot(
          state.sessions,
          defaultCls?.id ?? "",
          defaultSubj?.id ?? "",
        );
        setForm({
          scheduleId: "",
          classId: defaultCls?.id ?? "",
          subjectId: defaultSubj?.id ?? "",
          startTime: slot.startTime,
          endTime: slot.endTime,
          room: defaultCls?.room ?? "",
          durationMinutes: slot.durationMinutes,
          radiusMeters: 100,
          schoolLat: saved.lat,
          schoolLng: saved.lng,
          notes: "",
        });
      }
    }
    setCreateOpen(true);
  };

  const handleSelectScheduleInForm = (scheduleId: string) => {
    setCreateError(null);
    if (!scheduleId) {
      setForm((prev) => {
        const collides = state.sessions.some(
          (item) =>
            item.classId === prev.classId &&
            item.subjectId === prev.subjectId &&
            item.startTime === prev.startTime,
        );
        if (!collides) {
          return { ...prev, scheduleId: "" };
        }
        const slot = pickAvailableTimeSlot(
          state.sessions,
          prev.classId,
          prev.subjectId,
        );
        return {
          ...prev,
          scheduleId: "",
          startTime: slot.startTime,
          endTime: slot.endTime,
          durationMinutes: slot.durationMinutes,
        };
      });
      return;
    }
    const found = todaySchedules.find((s) => s.id === scheduleId);
    if (!found) return;
    setForm((prev) => ({
      ...prev,
      scheduleId: found.id,
      classId: found.classId,
      subjectId: found.subjectId,
      startTime: found.startTime,
      endTime: found.endTime,
      room: found.room,
      durationMinutes: calcDurationMinutes(found.startTime, found.endTime),
    }));
  };

  const handleSelectClassInForm = (classId: string) => {
    setCreateError(null);
    const cls = state.classes.find((c) => c.id === classId);
    const firstSubj = cls?.subjectsTaught[0]?.id ?? "";
    setForm((prev) => {
      const collides = state.sessions.some(
        (item) =>
          item.classId === classId &&
          item.subjectId === firstSubj &&
          item.startTime === prev.startTime,
      );
      const slot = collides
        ? pickAvailableTimeSlot(state.sessions, classId, firstSubj)
        : null;
      return {
        ...prev,
        scheduleId: "",
        classId,
        subjectId: firstSubj,
        room: cls?.room ?? prev.room,
        ...(slot
          ? {
              startTime: slot.startTime,
              endTime: slot.endTime,
              durationMinutes: slot.durationMinutes,
            }
          : {}),
      };
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    if (!form.classId || !form.subjectId) {
      setCreateError("Pilih kelas dan mata pelajaran yang Anda ampu.");
      return;
    }
    if (!form.startTime || !form.endTime || form.startTime >= form.endTime) {
      setCreateError("Jam selesai harus lebih besar dari jam mulai.");
      return;
    }
    if (duplicateInForm) {
      setCreateError(
        `Sesi untuk ${duplicateInForm.className} (${duplicateInForm.subjectName}) pada jadwal tersebut sudah tersedia.`,
      );
      return;
    }

    const parsedLat = form.schoolLat.trim()
      ? Number(form.schoolLat.trim())
      : undefined;
    const parsedLng = form.schoolLng.trim()
      ? Number(form.schoolLng.trim())
      : undefined;
    if (
      (parsedLat !== undefined && (Number.isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLng !== undefined && (Number.isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180))
    ) {
      setCreateError("Koordinat Latitude (-90..90) atau Longitude (-180..180) tidak valid.");
      return;
    }

    if (parsedLat !== undefined && parsedLng !== undefined) {
      saveLastLocation(String(parsedLat), String(parsedLng));
    }

    setCreating(true);
    try {
      const res = await createGuruSession(
        {
          scheduleId: form.scheduleId || null,
          classId: form.classId,
          subjectId: form.subjectId,
          date: todayIso,
          startTime: form.startTime,
          endTime: form.endTime,
          room: form.room,
          durationMinutes: Number(form.durationMinutes) || 90,
          radiusMeters: Number(form.radiusMeters) || 100,
          ...(parsedLat !== undefined ? { schoolLat: parsedLat } : {}),
          ...(parsedLng !== undefined ? { schoolLng: parsedLng } : {}),
          notes: form.notes,
        },
        user,
      );

      setCreateOpen(false);
      setReloadNonce((n) => n + 1);
      toast({
        title: "Sesi absensi berhasil dibuat",
        description: `${res.data.className} · ${res.data.subjectName} berstatus Belum Dimulai. Klik "Mulai Sesi" saat siap menerima presensi.`,
        variant: "success",
      });
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Gagal membuat sesi absensi.",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleConfirmStart = async () => {
    if (!confirmStartSession || startingSession) return;
    const parsedLat = startLat.trim() ? Number(startLat.trim()) : undefined;
    const parsedLng = startLng.trim() ? Number(startLng.trim()) : undefined;
    if (
      (parsedLat !== undefined && (Number.isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLng !== undefined && (Number.isNaN(parsedLng) || parsedLng < -180 || parsedLng > 180))
    ) {
      toast({
        title: "Koordinat tidak valid",
        description: "Periksa angka Latitude dan Longitude titik lokasi sesi.",
        variant: "error",
      });
      return;
    }

    if (parsedLat !== undefined && parsedLng !== undefined) {
      saveLastLocation(String(parsedLat), String(parsedLng));
    }

    setStartingSession(true);
    try {
      const res = await startGuruSession(confirmStartSession.id, {
        radiusMeters: Math.min(500, Math.max(20, Number(startRadius) || 100)),
        ...(parsedLat !== undefined ? { schoolLat: parsedLat } : {}),
        ...(parsedLng !== undefined ? { schoolLng: parsedLng } : {}),
      });
      setConfirmStartSession(null);
      setReloadNonce((n) => n + 1);
      toast({
        title: "Sesi absensi dimulai",
        description: `Sesi ${res.data.className} (${res.data.subjectName}) kini berstatus Berlangsung.`,
        variant: "success",
      });
      void navigate(`/sesi-absensi/${encodeURIComponent(res.data.id)}/presensi`);
    } catch (err) {
      toast({
        title: "Gagal memulai sesi",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setStartingSession(false);
    }
  };

  const handleConfirmFinish = async () => {
    if (!confirmFinishSession || finishingSession) return;
    setFinishingSession(true);
    try {
      const res = await finishGuruSession(confirmFinishSession.id);
      setConfirmFinishSession(null);
      setReloadNonce((n) => n + 1);
      toast({
        title: "Sesi absensi diakhiri & dikunci",
        description: `Data kehadiran ${res.data.className} telah tercatat di Rekap & Laporan.`,
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Gagal mengakhiri sesi",
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan sistem.",
        variant: "error",
      });
    } finally {
      setFinishingSession(false);
    }
  };

  return (
    <>
      <PageMeta
        title="Sesi Absensi Guru | SIPSI Absensi"
        description="Buat, mulai, kelola presensi siswa, dan akhiri sesi absensi kelas sesuai jadwal mengajar guru."
      />
      <PageBreadcrumb pageTitle="Sesi Absensi" />

      <div className="space-y-6">
        {/* Sub-Navigasi Modul Sesi */}
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200/90 bg-white p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between dark:border-gray-800 dark:bg-white/3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-semibold text-navy-900 sm:text-xl dark:text-white/95">
                Manajemen Sesi Absensi Guru
              </h1>
              <Badge
                variant="light"
                color={state.source === "api" ? "success" : "warning"}
                size="sm"
              >
                {state.source === "api" ? "Live API" : "Data Sampel DEV"}
              </Badge>
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {formatIndonesianDateWithDay(todayIso)} · Hanya kelas yang ditugaskan kepada Anda yang dapat dibuka sesinya.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={state.loading || state.refreshing}
              className="gap-1.5"
            >
              <RegenerateIcon
                className={cn(
                  "size-4",
                  state.refreshing && "animate-spin motion-reduce:animate-none",
                )}
              />
              <span>Muat Ulang</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link to="/sesi-absensi/riwayat" />}
              className="gap-1.5"
            >
              <ListIcon className="size-4" />
              <span>Riwayat Sesi</span>
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={() => openCreateDialogForSchedule()}
              className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
            >
              <PlusIcon className="size-4" />
              <span>Buat Sesi Baru</span>
            </Button>
          </div>
        </div>

        <DevDataNotice source={state.source} moduleName="Sesi Absensi Guru" />

        {/* 4 Kartu Statistik Sesi Hari Ini */}
        {state.loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Jadwal ({activeDayName})
                </span>
                <CalendarIcon className="size-5 text-royal-600 dark:text-brand-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(todaySchedules.length)} Jadwal
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Total sesi terdaftar hari ini: {state.sessions.length}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Belum Dimulai
                </span>
                <ClockIcon className="size-5 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(countBelumDimulai)} Sesi
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Menunggu konfirmasi mulai dari guru
              </p>
            </div>

            <div className="rounded-2xl border border-royal-200/90 bg-royal-50/40 p-4 shadow-card-soft dark:border-brand-500/30 dark:bg-brand-500/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-royal-700 uppercase dark:text-brand-300">
                  Sedang Berlangsung
                </span>
                <PlayIcon className="size-5 text-royal-600 dark:text-brand-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-royal-700 tabular-nums dark:text-brand-300">
                {formatIndonesianNumber(countBerlangsung)} Sesi
              </p>
              <p className="mt-0.5 text-xs text-royal-700/80 dark:text-brand-200/80">
                {countBerlangsung > 0
                  ? "Aktif menerima presensi siswa"
                  : "Tidak ada sesi aktif saat ini"}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card-soft dark:border-gray-800 dark:bg-white/3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gray-500 uppercase dark:text-gray-400">
                  Sesi Selesai
                </span>
                <CheckCircleIcon className="size-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 text-2xl font-bold text-navy-900 tabular-nums dark:text-white">
                {formatIndonesianNumber(countSelesai)} Sesi
              </p>
              <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                Terkunci &amp; masuk ke Rekap dan Laporan
              </p>
            </div>
          </div>
        )}

        {state.error && (
          <ErrorStateCard
            title="Gagal memuat data sesi absensi"
            description={state.error}
            onRetry={handleRefresh}
          />
        )}

        {/* 1. Jadwal Mengajar Hari Ini */}
        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
                Jadwal Mengajar Hari Ini ({activeDayName})
              </CardTitle>
              <CardDescription>
                Buat atau kendalikan sesi absensi langsung dari jadwal kelas Anda. Sesi ganda untuk jadwal yang sama dicegah otomatis.
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="xs"
              nativeButton={false}
              render={<Link to="/jadwal" />}
            >
              Lihat Jadwal Mingguan
            </Button>
          </CardHeader>

          <CardContent>
            {state.loading ? (
              <div className="space-y-3">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ) : todaySchedules.length === 0 ? (
              <EmptyStateCard
                title="Tidak ada jadwal mengajar hari ini"
                description="Anda tetap dapat membuat sesi tambahan untuk kelas yang Anda ampu menggunakan tombol Buat Sesi Baru."
              />
            ) : (
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
                {todaySchedules.map((schedule) => {
                  const linkedSession = findExistingSessionForSchedule(schedule);
                  const isActive = linkedSession?.status === "berlangsung";
                  const statusMeta = linkedSession
                    ? SESSION_STATUS_META[linkedSession.status]
                    : null;

                  return (
                    <div
                      key={schedule.id}
                      className={cn(
                        "flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-colors",
                        isActive
                          ? "border-royal-300 bg-royal-50/55 dark:border-brand-500/40 dark:bg-brand-500/10"
                          : "border-gray-200/90 bg-gray-50/50 dark:border-gray-800 dark:bg-white/2",
                      )}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="light" color="primary" size="sm">
                              {schedule.className}
                            </Badge>
                            <Badge variant="light" color="gray" size="sm">
                              {schedule.subjectCode}
                            </Badge>
                          </div>
                          {statusMeta ? (
                            <Badge
                              variant={isActive ? "solid" : "light"}
                              color={statusMeta.color}
                              size="sm"
                            >
                              {statusMeta.label}
                            </Badge>
                          ) : (
                            <Badge variant="light" color="gray" size="sm">
                              Belum Dibuat
                            </Badge>
                          )}
                        </div>

                        <div>
                          <p className="text-sm font-semibold text-navy-900 dark:text-white/95">
                            {schedule.subjectName}
                          </p>
                          <p className="mt-0.5 text-xs text-gray-500 tabular-nums dark:text-gray-400">
                            {schedule.startTime} – {schedule.endTime} WIB ·{" "}
                            {schedule.room}
                          </p>
                        </div>

                        {linkedSession && (
                          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 tabular-nums dark:text-gray-300">
                            <span>
                              Hadir:{" "}
                              <strong className="text-emerald-600 dark:text-emerald-400">
                                {linkedSession.stats.hadir}
                              </strong>
                            </span>
                            <span>·</span>
                            <span>
                              Telat:{" "}
                              <strong className="text-amber-600 dark:text-amber-400">
                                {linkedSession.stats.terlambat}
                              </strong>
                            </span>
                            <span>·</span>
                            <span>
                              Izin/Skt:{" "}
                              <strong>
                                {linkedSession.stats.izin +
                                  linkedSession.stats.sakit}
                              </strong>
                            </span>
                            <span>·</span>
                            <span>
                              Alpa:{" "}
                              <strong className="text-red-600 dark:text-red-400">
                                {linkedSession.stats.alpa}
                              </strong>
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-200/70 pt-3 dark:border-gray-800">
                        {!linkedSession && (
                          <Button
                            type="button"
                            size="xs"
                            onClick={() => openCreateDialogForSchedule(schedule)}
                            className="w-full gap-1.5 bg-royal-600 text-white hover:bg-royal-700 sm:w-auto"
                          >
                            <PlusIcon className="size-3.5" />
                            <span>Buat Sesi</span>
                          </Button>
                        )}

                        {linkedSession?.status === "belum_dimulai" && (
                          <>
                            <Button
                              size="xs"
                              variant="outline"
                              nativeButton={false}
                              render={
                                <Link
                                  to={`/sesi-absensi/${encodeURIComponent(linkedSession.id)}`}
                                />
                              }
                            >
                              Detail
                            </Button>
                            <Button
                              type="button"
                              size="xs"
                              onClick={() => openStartDialog(linkedSession)}
                              className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
                            >
                              <PlayIcon className="size-3.5" />
                              <span>Mulai Sesi</span>
                            </Button>
                          </>
                        )}

                        {linkedSession?.status === "berlangsung" && (
                          <>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() =>
                                setConfirmFinishSession(linkedSession)
                              }
                              className="border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400"
                            >
                              Akhiri
                            </Button>
                            <Button
                              size="xs"
                              nativeButton={false}
                              render={
                                <Link
                                  to={`/sesi-absensi/${encodeURIComponent(linkedSession.id)}/presensi`}
                                />
                              }
                              className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
                            >
                              <UsersIcon className="size-3.5" />
                              <span>Presensi Siswa</span>
                            </Button>
                          </>
                        )}

                        {linkedSession?.status === "selesai" && (
                          <Button
                            size="xs"
                            variant="outline"
                            nativeButton={false}
                            render={
                              <Link
                                to={`/sesi-absensi/${encodeURIComponent(linkedSession.id)}`}
                              />
                            }
                            className="w-full gap-1.5 sm:w-auto"
                          >
                            <EyeIcon className="size-3.5" />
                            <span>Lihat Detail Sesi</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 2. Daftar Sesi Absensi Hari Ini */}
        <Card className="rounded-2xl border-gray-200/90 shadow-card-soft dark:border-gray-800">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-navy-900 sm:text-lg dark:text-white/95">
                Daftar Sesi Absensi Hari Ini
              </CardTitle>
              <CardDescription>
                Pantau status sesi, jumlah siswa per status, dan kendalikan pembukaan atau penutupan sesi.
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { value: "ALL", label: "Semua" },
                    { value: "belum_dimulai", label: "Belum Dimulai" },
                    { value: "berlangsung", label: "Berlangsung" },
                    { value: "selesai", label: "Selesai" },
                  ] as const
                ).map((opt) => {
                  const active = statusFilter === opt.value;
                  return (
                    <Button
                      key={opt.value}
                      type="button"
                      size="xs"
                      variant={active ? "default" : "outline"}
                      onClick={() => setStatusFilter(opt.value)}
                      className={cn(
                        active && "bg-royal-600 text-white hover:bg-royal-700",
                      )}
                    >
                      {opt.label}
                    </Button>
                  );
                })}
              </div>

              <div className="relative w-full sm:w-56">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari kelas / mapel..."
                  className="h-8.5 ps-9 text-xs"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {state.loading ? (
              <div className="space-y-3">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
            ) : filteredSessions.length === 0 ? (
              <EmptyStateCard
                title="Belum ada sesi absensi pada filter ini"
                description="Buat sesi baru dari jadwal hari ini atau pilih filter status lainnya."
                action={
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => openCreateDialogForSchedule()}
                    className="bg-royal-600 text-white hover:bg-royal-700"
                  >
                    Buat Sesi Baru
                  </Button>
                }
              />
            ) : (
              <div className="space-y-3.5">
                {filteredSessions.map((session) => {
                  const statusMeta = SESSION_STATUS_META[session.status];
                  const isActive = session.status === "berlangsung";
                  return (
                    <div
                      key={session.id}
                      className={cn(
                        "flex flex-col gap-4 rounded-2xl border p-4 transition-colors lg:flex-row lg:items-center lg:justify-between",
                        isActive
                          ? "border-royal-200 bg-royal-50/45 dark:border-brand-500/35 dark:bg-brand-500/10"
                          : "border-gray-200/80 bg-white dark:border-gray-800 dark:bg-white/2",
                      )}
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-semibold text-navy-900 dark:text-white">
                            {session.className} · {session.subjectName}
                          </span>
                          <Badge
                            variant={isActive ? "solid" : "light"}
                            color={statusMeta.color}
                            size="sm"
                          >
                            {statusMeta.label}
                          </Badge>
                          <Badge variant="light" color="gray" size="sm">
                            Radius {session.radiusMeters} m ·{" "}
                            {session.durationMinutes} mnt
                          </Badge>
                        </div>

                        <p className="text-xs text-gray-500 tabular-nums dark:text-gray-400">
                          {session.startTime} – {session.endTime} WIB ·{" "}
                          {session.room} · {session.stats.totalStudents} siswa
                          {session.notes ? ` · ${session.notes}` : ""}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs tabular-nums">
                          <Badge variant="light" color="success" size="sm">
                            Hadir {session.stats.hadir}
                          </Badge>
                          <Badge variant="light" color="warning" size="sm">
                            Terlambat {session.stats.terlambat}
                          </Badge>
                          <Badge variant="light" color="info" size="sm">
                            Izin {session.stats.izin}
                          </Badge>
                          <Badge variant="light" color="info" size="sm">
                            Sakit {session.stats.sakit}
                          </Badge>
                          <Badge variant="light" color="error" size="sm">
                            Alpa {session.stats.alpa}
                          </Badge>
                          {session.status !== "belum_dimulai" && (
                            <span className="font-semibold text-royal-600 dark:text-brand-400">
                              ({formatIndonesianPercent(session.stats.attendanceRate)})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 self-end lg:self-center">
                        <Button
                          size="xs"
                          variant="outline"
                          nativeButton={false}
                          render={
                            <Link
                              to={`/sesi-absensi/${encodeURIComponent(session.id)}`}
                            />
                          }
                          className="gap-1.5"
                        >
                          <EyeIcon className="size-3.5" />
                          <span>Detail Sesi</span>
                        </Button>

                        {session.status === "belum_dimulai" && (
                          <Button
                            type="button"
                            size="xs"
                            onClick={() => openStartDialog(session)}
                            className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
                          >
                            <PlayIcon className="size-3.5" />
                            <span>Mulai Sesi</span>
                          </Button>
                        )}

                        {session.status === "berlangsung" && (
                          <>
                            <Button
                              size="xs"
                              nativeButton={false}
                              render={
                                <Link
                                  to={`/sesi-absensi/${encodeURIComponent(session.id)}/presensi`}
                                />
                              }
                              className="gap-1.5 bg-royal-600 text-white hover:bg-royal-700"
                            >
                              <UsersIcon className="size-3.5" />
                              <span>Presensi Siswa</span>
                            </Button>
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() => setConfirmFinishSession(session)}
                              className="border-red-200 text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400"
                            >
                              Akhiri Sesi
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Dialog Buat Sesi Absensi */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Buat Sesi Absensi Baru</DialogTitle>
            <DialogDescription>
              Pilih jadwal mengajar hari ini atau tentukan kelas dan mata pelajaran yang Anda ampu. Sesi baru akan berstatus Belum Dimulai.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="session-schedule-select"
                className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
              >
                Ambil dari Jadwal Hari Ini (Opsional)
              </label>
              <select
                id="session-schedule-select"
                value={form.scheduleId}
                onChange={(e) => handleSelectScheduleInForm(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
              >
                <option value="">-- Pilih Manual Kelas &amp; Mapel --</option>
                {todaySchedules.map((sc) => {
                  const exists = Boolean(findExistingSessionForSchedule(sc));
                  return (
                    <option key={sc.id} value={sc.id}>
                      {sc.startTime}–{sc.endTime} · {sc.className} ·{" "}
                      {sc.subjectName}
                      {exists ? " (Sudah ada sesi)" : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="session-class-select"
                  className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
                >
                  Kelas Diampu <span className="text-red-500">*</span>
                </label>
                <select
                  id="session-class-select"
                  value={form.classId}
                  onChange={(e) => handleSelectClassInForm(e.target.value)}
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  required
                >
                  <option value="">Pilih Kelas</option>
                  {state.classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name} ({cls.studentCount} siswa)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="session-subject-select"
                  className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
                >
                  Mata Pelajaran <span className="text-red-500">*</span>
                </label>
                <select
                  id="session-subject-select"
                  value={form.subjectId}
                  onChange={(e) => {
                    const nextSubjectId = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      scheduleId: "",
                      subjectId: nextSubjectId,
                    }));
                  }}
                  disabled={availableSubjectsForSelectedClass.length === 0}
                  className="h-10 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-hidden focus:border-brand-400 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90"
                  required
                >
                  <option value="">Pilih Mata Pelajaran</option>
                  {availableSubjectsForSelectedClass.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.code} · {subj.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="session-start-time"
                  className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
                >
                  Jam Mulai <span className="text-red-500">*</span>
                </label>
                <Input
                  id="session-start-time"
                  type="time"
                  value={form.startTime}
                  onChange={(e) => {
                    const nextStart = e.target.value;
                    setForm((prev) => {
                      let nextEnd = prev.endTime;
                      if (nextStart && (!nextEnd || nextStart >= nextEnd)) {
                        const [hStr, mStr] = nextStart.split(":");
                        const startTotal = Number(hStr) * 60 + Number(mStr);
                        if (!Number.isNaN(startTotal)) {
                          const bumped = Math.min(startTotal + 90, 23 * 60 + 55);
                          nextEnd = formatMinutesToHHMM(
                            bumped > startTotal
                              ? bumped
                              : Math.min(startTotal + 15, 23 * 60 + 55),
                          );
                        }
                      }
                      return {
                        ...prev,
                        scheduleId: "",
                        startTime: nextStart,
                        endTime: nextEnd,
                        durationMinutes: calcDurationMinutes(nextStart, nextEnd),
                      };
                    });
                  }}
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="session-end-time"
                  className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
                >
                  Jam Selesai <span className="text-red-500">*</span>
                </label>
                <Input
                  id="session-end-time"
                  type="time"
                  value={form.endTime}
                  onChange={(e) => {
                    const nextEnd = e.target.value;
                    setForm((prev) => ({
                      ...prev,
                      endTime: nextEnd,
                      durationMinutes: calcDurationMinutes(
                        prev.startTime,
                        nextEnd,
                      ),
                    }));
                  }}
                  required
                />
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label
                  htmlFor="session-room"
                  className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
                >
                  Ruang
                </label>
                <Input
                  id="session-room"
                  value={form.room}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, room: e.target.value }))
                  }
                  placeholder="Ruang A-101"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="session-duration"
                  className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
                >
                  Durasi Sesi (menit)
                </label>
                <Input
                  id="session-duration"
                  type="number"
                  min={10}
                  max={240}
                  value={form.durationMinutes}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      durationMinutes: Number(e.target.value),
                    }))
                  }
                />
              </div>

              <div>
                <label
                  htmlFor="session-radius"
                  className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
                >
                  Radius GPS Sesi (meter)
                </label>
                <Input
                  id="session-radius"
                  type="number"
                  min={20}
                  max={500}
                  step={10}
                  value={form.radiusMeters}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      radiusMeters: Number(e.target.value),
                    }))
                  }
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-royal-100 bg-royal-50/45 p-3 dark:border-brand-500/20 dark:bg-brand-500/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-navy-900 dark:text-white/90">
                  Titik Lokasi GPS Sesi (SMAN 1 Bojonegara / Web Guru)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      saveLastLocation(
                        SMAN1_BOJONEGARA_LAT,
                        SMAN1_BOJONEGARA_LNG,
                      );
                      setForm((prev) => ({
                        ...prev,
                        schoolLat: SMAN1_BOJONEGARA_LAT,
                        schoolLng: SMAN1_BOJONEGARA_LNG,
                      }));
                    }}
                  >
                    Pin SMAN 1 Bojonegara
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={locatingGps}
                    onClick={() =>
                      requestBrowserLocation((lat, lng) =>
                        setForm((prev) => ({
                          ...prev,
                          schoolLat: lat,
                          schoolLng: lng,
                        })),
                      )
                    }
                  >
                    {locatingGps ? "Mengambil GPS..." : "Gunakan Lokasi Saya Sekarang"}
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="session-lat"
                    className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-gray-300"
                  >
                    Latitude
                  </label>
                  <Input
                    id="session-lat"
                    type="text"
                    inputMode="decimal"
                    value={form.schoolLat}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, schoolLat: e.target.value }))
                    }
                    placeholder="-5.9707907"
                  />
                </div>
                <div>
                  <label
                    htmlFor="session-lng"
                    className="mb-1 block text-[11px] font-medium text-gray-600 dark:text-gray-300"
                  >
                    Longitude
                  </label>
                  <Input
                    id="session-lng"
                    type="text"
                    inputMode="decimal"
                    value={form.schoolLng}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, schoolLng: e.target.value }))
                    }
                    placeholder="107.619123"
                  />
                </div>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Jarak presensi siswa di HP dihitung otomatis terhadap titik koordinat &amp; radius sesi ini.
              </p>
            </div>

            <div>
              <label
                htmlFor="session-notes"
                className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
              >
                Catatan Materi / Sesi (Opsional)
              </label>
              <Textarea
                id="session-notes"
                rows={2}
                value={form.notes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Contoh: Pembahasan Bab Trigonometri & kuis singkat"
              />
            </div>

            {createError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                <OctagonAlertIcon className="mt-0.5 size-4 shrink-0" />
                <span>{createError}</span>
              </div>
            )}

            {duplicateInForm && (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <p>
                  Sesi{" "}
                  <strong>
                    {duplicateInForm.className} · {duplicateInForm.subjectName}
                  </strong>{" "}
                  jam <strong>{duplicateInForm.startTime}</strong> sudah dibuat
                  hari ini (
                  <strong>
                    {SESSION_STATUS_META[duplicateInForm.status].label}
                  </strong>
                  ). Ubah <strong>Jam Mulai</strong> jika ingin membuat sesi
                  baru di jam lain.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      const slot = pickAvailableTimeSlot(
                        state.sessions,
                        form.classId,
                        form.subjectId,
                      );
                      setForm((prev) => ({
                        ...prev,
                        scheduleId: "",
                        startTime: slot.startTime,
                        endTime: slot.endTime,
                        durationMinutes: slot.durationMinutes,
                      }));
                    }}
                  >
                    Pakai Jam Kosong Otomatis
                  </Button>
                  <Link
                    to={
                      duplicateInForm.status === "berlangsung"
                        ? `/sesi-absensi/${encodeURIComponent(duplicateInForm.id)}/presensi`
                        : `/sesi-absensi/${encodeURIComponent(duplicateInForm.id)}`
                    }
                    onClick={() => setCreateOpen(false)}
                    className="font-semibold text-royal-600 underline dark:text-brand-300"
                  >
                    Buka Sesi Ini
                  </Link>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={creating || Boolean(duplicateInForm)}
                className="bg-royal-600 text-white hover:bg-royal-700"
              >
                {creating ? (
                  <>
                    <Spinner className="size-4 text-white" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  "Simpan Sesi Baru"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Mulai Sesi */}
      <Dialog
        open={Boolean(confirmStartSession)}
        onOpenChange={(open) => {
          if (!open && !startingSession) setConfirmStartSession(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          {confirmStartSession && (
            <>
              <DialogHeader>
                <DialogTitle>Mulai Sesi Absensi?</DialogTitle>
                <DialogDescription>
                  Sesi{" "}
                  <strong>
                    {confirmStartSession.className} ·{" "}
                    {confirmStartSession.subjectName}
                  </strong>{" "}
                  ({confirmStartSession.startTime}–{confirmStartSession.endTime}{" "}
                  WIB) akan berstatus <strong>Berlangsung</strong> dan halaman
                  Presensi Siswa akan dibuka.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 rounded-xl border border-royal-100 bg-royal-50/70 p-3.5 text-xs text-navy-800 dark:border-brand-500/20 dark:bg-brand-500/10 dark:text-brand-200">
                <p>
                  Total siswa kelas:{" "}
                  <strong>{confirmStartSession.stats.totalStudents}</strong> ·
                  Durasi: <strong>{confirmStartSession.durationMinutes} menit</strong>
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="font-semibold">
                    Titik Lokasi &amp; Radius Presensi (Web)
                  </span>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={locatingGps || startingSession}
                    onClick={() =>
                      requestBrowserLocation((lat, lng) => {
                        setStartLat(lat);
                        setStartLng(lng);
                      })
                    }
                  >
                    {locatingGps ? "Mengambil GPS..." : "Gunakan Lokasi Saya"}
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label
                      htmlFor="start-session-radius"
                      className="mb-1 block text-[11px] font-medium"
                    >
                      Radius (m)
                    </label>
                    <Input
                      id="start-session-radius"
                      type="number"
                      min={20}
                      max={500}
                      step={10}
                      value={startRadius}
                      onChange={(e) => setStartRadius(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="start-session-lat"
                      className="mb-1 block text-[11px] font-medium"
                    >
                      Latitude
                    </label>
                    <Input
                      id="start-session-lat"
                      type="text"
                      inputMode="decimal"
                      value={startLat}
                      onChange={(e) => setStartLat(e.target.value)}
                      placeholder="-5.9707907"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="start-session-lng"
                      className="mb-1 block text-[11px] font-medium"
                    >
                      Longitude
                    </label>
                    <Input
                      id="start-session-lng"
                      type="text"
                      inputMode="decimal"
                      value={startLng}
                      onChange={(e) => setStartLng(e.target.value)}
                      placeholder="107.619123"
                    />
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={startingSession}
                  onClick={() => setConfirmStartSession(null)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  disabled={startingSession}
                  onClick={() => void handleConfirmStart()}
                  className="bg-royal-600 text-white hover:bg-royal-700"
                >
                  {startingSession ? (
                    <>
                      <Spinner className="size-4 text-white" />
                      <span>Memulai...</span>
                    </>
                  ) : (
                    "Ya, Mulai Sesi"
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Akhiri Sesi */}
      <Dialog
        open={Boolean(confirmFinishSession)}
        onOpenChange={(open) => {
          if (!open && !finishingSession) setConfirmFinishSession(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          {confirmFinishSession && (
            <>
              <DialogHeader>
                <DialogTitle>Akhiri &amp; Kunci Sesi Absensi?</DialogTitle>
                <DialogDescription>
                  Setelah diakhiri, sesi{" "}
                  <strong>
                    {confirmFinishSession.className} ·{" "}
                    {confirmFinishSession.subjectName}
                  </strong>{" "}
                  akan berstatus <strong>Selesai</strong> dan data kehadiran
                  tidak dapat diubah kembali.
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-5 gap-2 text-center text-xs">
                <div className="rounded-lg bg-emerald-50 p-2 dark:bg-emerald-500/10">
                  <p className="font-bold text-emerald-700 dark:text-emerald-400">
                    {confirmFinishSession.stats.hadir}
                  </p>
                  <p className="text-[10px]">Hadir</p>
                </div>
                <div className="rounded-lg bg-amber-50 p-2 dark:bg-amber-500/10">
                  <p className="font-bold text-amber-700 dark:text-amber-400">
                    {confirmFinishSession.stats.terlambat}
                  </p>
                  <p className="text-[10px]">Telat</p>
                </div>
                <div className="rounded-lg bg-sky-50 p-2 dark:bg-sky-500/10">
                  <p className="font-bold text-sky-700 dark:text-sky-400">
                    {confirmFinishSession.stats.izin}
                  </p>
                  <p className="text-[10px]">Izin</p>
                </div>
                <div className="rounded-lg bg-blue-50 p-2 dark:bg-blue-500/10">
                  <p className="font-bold text-blue-700 dark:text-blue-400">
                    {confirmFinishSession.stats.sakit}
                  </p>
                  <p className="text-[10px]">Sakit</p>
                </div>
                <div className="rounded-lg bg-red-50 p-2 dark:bg-red-500/10">
                  <p className="font-bold text-red-700 dark:text-red-400">
                    {confirmFinishSession.stats.alpa}
                  </p>
                  <p className="text-[10px]">Alpa</p>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={finishingSession}
                  onClick={() => setConfirmFinishSession(null)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={finishingSession}
                  onClick={() => void handleConfirmFinish()}
                >
                  {finishingSession ? (
                    <>
                      <Spinner className="size-4 text-white" />
                      <span>Mengakhiri...</span>
                    </>
                  ) : (
                    "Ya, Akhiri Sesi"
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
