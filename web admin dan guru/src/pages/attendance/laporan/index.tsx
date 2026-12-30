import { useAuth } from "@/contexts";
import { AdminLaporanView } from "./admin-laporan-view";
import { GuruLaporanView } from "./guru-laporan-view";

export default function LaporanPage() {
  const { user } = useAuth();

  if (user?.role === "guru") {
    return <GuruLaporanView />;
  }

  return <AdminLaporanView />;
}
