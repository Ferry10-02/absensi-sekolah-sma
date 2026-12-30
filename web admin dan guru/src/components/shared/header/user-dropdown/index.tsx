import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { useAuth } from "@/contexts";
import {
  ChevronDownIcon,
  GearIcon,
  LogOutIcon,
  UserCircleIcon,
} from "@/icons";
import { cn, getInitials } from "@/utils";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

export default function UserDropdown() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);

  const displayName = user?.name ?? "Pengguna SIPSI";
  const displayEmail = user?.email ?? "-";
  const roleLabel = user?.role === "guru" ? "Guru" : "Admin";

  const handleSignOut = async () => {
    setIsOpen(false);
    await logout();
    void navigate("/signin", { replace: true });
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger className="dropdown-toggle group flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-gray-700 transition-colors duration-150 hover:bg-gray-100/80 focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:outline-hidden dark:text-gray-300 dark:hover:bg-white/5">
        {user?.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={displayName}
            className="size-9.5 shrink-0 rounded-xl object-cover shadow-theme-xs ring-1 ring-gray-200 dark:ring-gray-700"
          />
        ) : (
          <span className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-royal-500 to-navy-800 text-xs font-semibold text-white shadow-theme-xs">
            {getInitials(displayName)}
          </span>
        )}

        <span className="hidden text-start sm:block">
          <span className="block max-w-36 truncate text-sm font-semibold text-gray-800 dark:text-white/90">
            {displayName}
          </span>
          <span className="block text-[11px] font-medium text-gray-500 dark:text-gray-400">
            {user?.title ?? roleLabel}
          </span>
        </span>

        <ChevronDownIcon
          className={cn(
            "size-4.5 text-gray-500 transition-transform duration-200 ease-out motion-reduce:transition-none dark:text-gray-400",
            isOpen ? "rotate-180" : "rotate-0",
          )}
        />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={10} className="w-68 p-3">
        <div className="px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold text-gray-800 dark:text-white/90">
              {displayName}
            </span>
            <Badge
              variant="light"
              color={user?.role === "guru" ? "info" : "primary"}
              size="sm"
            >
              {roleLabel}
            </Badge>
          </div>
          <span className="mt-0.5 block truncate text-xs text-gray-500 dark:text-gray-400">
            {displayEmail}
          </span>
          {user?.nip && (
            <span className="mt-1 block text-[11px] text-gray-400 dark:text-gray-500">
              NIP {user.nip}
            </span>
          )}
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem render={<Link to="/profile" />}>
          <UserCircleIcon className="size-5" />
          Profil Akun
        </DropdownMenuItem>

        <DropdownMenuItem render={<Link to="/pengaturan" />}>
          <GearIcon className="size-5" />
          Pengaturan Sistem
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          variant="destructive"
          onClick={() => void handleSignOut()}
        >
          <LogOutIcon className="size-5" />
          Keluar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
