import { useAuth } from "@/contexts";
import { AdminJadwalView } from "./admin-jadwal-view";
import { GuruJadwalView } from "./guru-jadwal-view";

export default function JadwalPage() {
  const { user } = useAuth();

  if (user?.role === "guru") {
    return <GuruJadwalView />;
  }

  return <AdminJadwalView />;
}
