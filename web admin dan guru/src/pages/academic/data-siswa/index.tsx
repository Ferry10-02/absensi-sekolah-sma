import { useAuth } from "@/contexts";
import { AdminSiswaView } from "./admin-siswa-view";
import { GuruSiswaView } from "./guru-siswa-view";

export default function DataSiswaPage() {
  const { user } = useAuth();

  if (user?.role === "guru") {
    return <GuruSiswaView />;
  }

  return <AdminSiswaView />;
}
