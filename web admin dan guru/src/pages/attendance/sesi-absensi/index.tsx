import { useAuth } from "@/contexts";
import { AdminSesiView } from "./admin-sesi-view";
import { GuruSesiView } from "./guru-sesi-view";

export default function SesiAbsensiPage() {
  const { user } = useAuth();

  if (user?.role === "guru") {
    return <GuruSesiView />;
  }

  return <AdminSesiView />;
}
