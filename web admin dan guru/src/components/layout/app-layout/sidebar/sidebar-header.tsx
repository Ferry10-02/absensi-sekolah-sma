import { SipsiBrand } from "@/components/shared/motion/sipsi-brand";
import { SidebarHeader } from "@/components/ui/sidebar";
import { useAuth } from "@/contexts";
import { cn } from "@/utils";
import { Link } from "react-router";

interface AppSidebarHeaderProps {
  showContent: boolean;
}

export default function AppSidebarHeader({
  showContent,
}: AppSidebarHeaderProps) {
  const { user } = useAuth();
  const homePath =
    user?.role === "guru" ? "/dashboard-guru" : "/dashboard-admin";

  return (
    <SidebarHeader className="px-4 pt-5 pb-6">
      <Link
        to={homePath}
        className={cn(
          "flex items-center rounded-xl py-1 transition-opacity duration-150 hover:opacity-95 focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-hidden",
          !showContent ? "justify-center" : "justify-start",
        )}
        aria-label="SIPSI Absensi — Beranda"
      >
        <SipsiBrand
          compact={!showContent}
          showSubtitle={showContent}
          size="md"
        />
      </Link>
    </SidebarHeader>
  );
}
