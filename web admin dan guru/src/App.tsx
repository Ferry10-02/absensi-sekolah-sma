import AppLayout from "@/components/layout/app-layout";
import { ErrorStateCard } from "@/components/shared/motion/loading-states";
import { OpeningScreen } from "@/components/shared/opening-screen";
import { Spinner } from "@/components/ui/spinner";
import { useAuth, type UserRole } from "@/contexts";
import DataGuruPage from "@/pages/academic/data-guru";
import DataKelasPage from "@/pages/academic/data-kelas";
import DataSiswaPage from "@/pages/academic/data-siswa";
import JadwalPage from "@/pages/academic/jadwal";
import MataPelajaranPage from "@/pages/academic/mata-pelajaran";
import TugasGuruPage from "@/pages/academic/tugas";
import LaporanPage from "@/pages/attendance/laporan";
import RekapAbsensiPage from "@/pages/attendance/rekap-absensi";
import SesiAbsensiPage from "@/pages/attendance/sesi-absensi";
import DetailSesiPage from "@/pages/attendance/sesi-absensi/detail-sesi";
import PresensiSiswaPage from "@/pages/attendance/sesi-absensi/presensi-siswa";
import RiwayatSesiPage from "@/pages/attendance/sesi-absensi/riwayat-sesi";
import { AuthLayout, SignInPage } from "@/pages/auth";
import DashboardAdminPage from "@/pages/dashboard/admin";
import DashboardGuruPage from "@/pages/dashboard/guru";
import Error404Page from "@/pages/error-404/page";
import ParentPortalPage from "@/pages/parent-portal";
import PengaturanPage from "@/pages/settings";
import ProfilePage from "@/pages/settings/profile";
import { useCallback, useState } from "react";
import { Navigate, Outlet, Route, Routes, useLocation } from "react-router";

function RequireAuth() {
  const { status, error, retryAuthCheck } = useAuth();
  const location = useLocation();

  if (status === "checking") {
    return (
      <div className="flex min-h-svh items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="flex items-center gap-3 text-sm text-gray-600 dark:text-gray-300">
          <Spinner className="size-5 text-royal-600 dark:text-brand-400" />
          <span>Memeriksa sesi autentikasi...</span>
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex min-h-svh items-center justify-center bg-gray-50 p-6 dark:bg-gray-900">
        <ErrorStateCard
          title="Gagal memeriksa sesi login"
          description={
            error ??
            "Layanan autentikasi tidak merespons. Periksa koneksi jaringan atau coba lagi."
          }
          onRetry={retryAuthCheck}
          className="w-full max-w-md bg-white dark:bg-gray-900"
        />
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <Navigate to="/signin" state={{ from: location.pathname }} replace />
    );
  }

  return <Outlet />;
}

function RequireRole({ allowedRoles }: { allowedRoles: UserRole[] }) {
  const { user } = useAuth();
  if (!user) {
    return <Navigate to="/signin" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    const fallback =
      user.role === "guru" ? "/dashboard-guru" : "/dashboard-admin";
    return <Navigate to={fallback} replace />;
  }
  return <Outlet />;
}

function RoleHomeRedirect() {
  const { user } = useAuth();
  return (
    <Navigate
      to={user?.role === "guru" ? "/dashboard-guru" : "/dashboard-admin"}
      replace
    />
  );
}

export default function App() {
  const { status, error, retryAuthCheck } = useAuth();
  const [openingDismissed, setOpeningDismissed] = useState(false);

  const handleDismissOpening = useCallback(() => {
    setOpeningDismissed(true);
  }, []);

  return (
    <>
      {!openingDismissed && (
        <OpeningScreen
          authStatus={status}
          authError={error}
          onRetryAuth={retryAuthCheck}
          onDismiss={handleDismissOpening}
        />
      )}

      <Routes>
        {/* Protected SIPSI Dashboard Layout */}
        <Route element={<RequireAuth />}>
          <Route element={<AppLayout />}>
            <Route index element={<RoleHomeRedirect />} />

            {/* Dashboard */}
            <Route element={<RequireRole allowedRoles={["admin"]} />}>
              <Route path="/dashboard-admin" element={<DashboardAdminPage />} />
              <Route path="/data-guru" element={<DataGuruPage />} />
            </Route>
            <Route path="/dashboard-guru" element={<DashboardGuruPage />} />

            {/* Presensi & Laporan */}
            <Route path="/sesi-absensi" element={<SesiAbsensiPage />} />
            <Route element={<RequireRole allowedRoles={["guru"]} />}>
              <Route
                path="/sesi-absensi/riwayat"
                element={<RiwayatSesiPage />}
              />
              <Route path="/sesi-absensi/:id" element={<DetailSesiPage />} />
              <Route
                path="/sesi-absensi/:id/presensi"
                element={<PresensiSiswaPage />}
              />
              <Route path="/tugas" element={<TugasGuruPage />} />
            </Route>
            <Route path="/rekap-absensi" element={<RekapAbsensiPage />} />
            <Route path="/laporan" element={<LaporanPage />} />

            {/* Master Akademik */}
            <Route path="/data-siswa" element={<DataSiswaPage />} />
            <Route path="/data-kelas" element={<DataKelasPage />} />
            <Route path="/mata-pelajaran" element={<MataPelajaranPage />} />
            <Route path="/jadwal" element={<JadwalPage />} />

            {/* Pengaturan & Profil */}
            <Route path="/pengaturan" element={<PengaturanPage />} />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Auth Layout */}
        <Route element={<AuthLayout />}>
          <Route path="/signin" element={<SignInPage />} />
        </Route>

        {/* Portal Pantau Orang Tua / Wali Real-Time */}
        <Route path="/pantau-ortu" element={<ParentPortalPage />} />

        {/* Error / Fallback */}
        <Route path="/error-404" element={<Error404Page />} />
        <Route path="*" element={<Error404Page />} />
      </Routes>
    </>
  );
}
