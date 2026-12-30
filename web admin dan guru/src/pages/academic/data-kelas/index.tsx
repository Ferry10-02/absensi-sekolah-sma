import { useAuth } from "@/contexts";
import { AdminKelasView } from "./admin-kelas-view";
import { GuruKelasView } from "./guru-kelas-view";

export default function DataKelasPage() {
  const { user } = useAuth();

  if (user?.role === "guru") {
    return <GuruKelasView />;
  }

  return <AdminKelasView />;
}
