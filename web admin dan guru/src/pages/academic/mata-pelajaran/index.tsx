import { useAuth } from "@/contexts";
import { AdminMapelView } from "./admin-mapel-view";
import { GuruMapelView } from "./guru-mapel-view";

export default function MataPelajaranPage() {
  const { user } = useAuth();

  if (user?.role === "guru") {
    return <GuruMapelView />;
  }

  return <AdminMapelView />;
}
