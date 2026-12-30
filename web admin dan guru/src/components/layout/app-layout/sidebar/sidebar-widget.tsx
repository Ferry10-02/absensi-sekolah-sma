import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts";

interface SidebarWidgetProps {
  showContent?: boolean;
}

export default function SidebarWidget({
  showContent = true,
}: SidebarWidgetProps) {
  const { user, isDevPreviewMode } = useAuth();

  if (!showContent) {
    return null;
  }

  return (
    <div className="mt-auto rounded-2xl border border-royal-100/80 bg-linear-to-br from-royal-50/90 to-white p-4 dark:border-brand-500/15 dark:from-navy-900/80 dark:to-gray-900/60">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-navy-900 uppercase dark:text-white/90">
          Portal SIPSI
        </span>
        <Badge
          variant="light"
          color={user?.role === "guru" ? "info" : "primary"}
          size="sm"
        >
          {user?.role === "guru" ? "Guru" : "Admin"}
        </Badge>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
        {isDevPreviewMode
          ? "Berjalan pada mode pratinjau development. Hubungkan VITE_API_BASE_URL untuk data sekolah live."
          : "Terhubung ke layanan presensi sekolah untuk Admin & Guru."}
      </p>
    </div>
  );
}
