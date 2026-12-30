import { useAuth } from "@/contexts";
import { AdminRekapView } from "./admin-rekap-view";
import { GuruRekapView } from "./guru-rekap-view";

export default function RekapAbsensiPage() {
  const { user } = useAuth();

  if (user?.role === "guru") {
    return <GuruRekapView />;
  }

  return <AdminRekapView />;
}
