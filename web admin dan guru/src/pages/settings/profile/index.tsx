import { useAuth } from "@/contexts";
import { AdminProfileView } from "./admin-profile-view";
import { GuruProfileView } from "./guru-profile-view";

export default function ProfilePage() {
  const { user } = useAuth();

  if (user?.role === "guru") {
    return <GuruProfileView />;
  }

  return <AdminProfileView />;
}
