import { DashboardView } from "@/pages/dashboard/components/dashboard-view";

export default function DashboardAdminPage() {
  return (
    <DashboardView
      role="admin"
      title="Dashboard Admin"
      subtitle="Pemantauan presensi seluruh siswa, guru, dan kelas secara terpusat"
    />
  );
}
