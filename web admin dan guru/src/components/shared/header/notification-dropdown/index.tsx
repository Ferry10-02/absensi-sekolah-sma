import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAuth, useToast } from "@/contexts";
import {
  BellIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  InfoCircleIcon,
  XIcon,
} from "@/icons";
import {
  fetchMyLiveNotifications,
  markAllMyLiveNotificationsRead,
  type LiveNotificationItem,
} from "@/services/admin-attendance-api";
import { cn } from "@/utils";
import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "react-router";

const CATEGORY_META: Record<
  LiveNotificationItem["category"],
  { icon: ReactNode; boxClass: string }
> = {
  sesi: {
    icon: <ClockIcon className="size-4" />,
    boxClass:
      "bg-royal-50 text-royal-600 dark:bg-brand-500/20 dark:text-brand-300",
  },
  jadwal: {
    icon: <CalendarIcon className="size-4" />,
    boxClass: "bg-sky-50 text-sky-600 dark:bg-sky-500/20 dark:text-sky-300",
  },
  izin: {
    icon: <InfoCircleIcon className="size-4" />,
    boxClass:
      "bg-amber-50 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300",
  },
  sistem: {
    icon: <CheckCircleIcon className="size-4" />,
    boxClass:
      "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-300",
  },
};

function formatRelativeTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "Baru saja";
  const diffSec = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 1000));
  if (diffSec < 60) return "Baru saja";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  return dt.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

export default function NotificationDropdown() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const role: "admin" | "guru" = user?.role === "guru" ? "guru" : "admin";
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<LiveNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const loadNotifications = useCallback(
    async (announceNew = false) => {
      if (!user) return;
      try {
        const bundle = await fetchMyLiveNotifications(role);
        setItems(bundle.items);
        setUnreadCount(bundle.unreadCount);

        if (initializedRef.current && announceNew) {
          const newlyArrived = bundle.items.filter(
            (n) => !n.isRead && !seenIdsRef.current.has(n.id),
          );
          if (newlyArrived.length > 0) {
            const top = newlyArrived[0];
            toast({
              title: top.title,
              description: top.message,
              variant: "info",
              durationMs: 4500,
            });
          }
        }

        for (const n of bundle.items) {
          seenIdsRef.current.add(n.id);
        }
        initializedRef.current = true;
      } catch {
        // Abaikan bila jaringan sempat putus saat polling latar belakang
      }
    },
    [role, toast, user],
  );

  useEffect(() => {
    seenIdsRef.current = new Set();
    initializedRef.current = false;
    void loadNotifications(false);

    const timer = window.setInterval(() => {
      void loadNotifications(true);
    }, 12_000);

    return () => window.clearInterval(timer);
  }, [loadNotifications]);

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open) {
      void loadNotifications(false);
    }
  };

  const handleMarkAllRead = async () => {
    setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);
    try {
      await markAllMyLiveNotificationsRead(role);
      toast({
        title: "Semua notifikasi ditandai dibaca",
        variant: "info",
        durationMs: 2200,
      });
    } catch {
      void loadNotifications(false);
    }
  };

  const handleOpenItem = (item: LiveNotificationItem) => {
    setIsOpen(false);
    void navigate(item.linkTo || "/rekap-absensi");
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="icon-lg"
            className="relative hover:border-brand-200 hover:text-royal-600 dark:hover:border-brand-500/30 dark:hover:text-brand-400"
            aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
          >
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 z-10 flex min-w-4.5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white shadow-xs">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
            <BellIcon className="size-auto!" />
          </Button>
        }
      />

      <DropdownMenuContent
        align="end"
        sideOffset={12}
        className="w-87.5 overflow-hidden p-3 sm:w-96 dark:bg-[#1E2635]"
      >
        <div className="flex items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2">
            <h5 className="text-sm font-semibold text-navy-900 dark:text-white/90">
              {role === "admin"
                ? "Notifikasi Admin & Ortu"
                : "Notifikasi Guru"}
            </h5>
            {unreadCount > 0 && (
              <Badge variant="light" color="primary" size="sm">
                {unreadCount} baru
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => void handleMarkAllRead()}
                className="h-7 px-2 text-xs text-royal-600 hover:text-royal-700 dark:text-brand-400"
              >
                Tandai dibaca
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => setIsOpen(false)}
              aria-label="Tutup notifikasi"
            >
              <XIcon className="size-4.5" />
            </Button>
          </div>
        </div>

        <DropdownMenuSeparator className="my-0" />

        <ScrollArea scrollbars="vertical" className="h-80">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-12 text-center text-xs text-gray-500 dark:text-gray-400">
              <BellIcon className="mb-2 size-7 opacity-40" />
              <p className="font-semibold text-gray-700 dark:text-gray-300">
                Belum ada notifikasi masuk
              </p>
              <p className="mt-1">
                Notifikasi absensi siswa, pengajuan izin, dan status kirim WA orang tua akan muncul otomatis di sini.
              </p>
            </div>
          ) : (
            <div className="flex flex-col py-1 pe-2">
              {items.map((item) => {
                const meta = CATEGORY_META[item.category] ?? CATEGORY_META.sistem;
                return (
                  <Fragment key={item.id}>
                    <DropdownMenuItem
                      onClick={() => handleOpenItem(item)}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl p-3 text-start transition-colors hover:bg-gray-100 dark:hover:bg-white/5",
                        !item.isRead && "bg-royal-50/45 dark:bg-brand-500/8",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl",
                          meta.boxClass,
                        )}
                      >
                        {meta.icon}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-navy-900 dark:text-white/95">
                            {item.title}
                          </span>
                          {!item.isRead && (
                            <span className="size-2 shrink-0 rounded-full bg-royal-500" />
                          )}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                          {item.message}
                        </span>
                        <span className="mt-1 block text-[11px] text-gray-400 dark:text-gray-500">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator className="my-0.5 bg-gray-100 last-of-type:hidden dark:bg-gray-700" />
                  </Fragment>
                );
              })}
            </div>
          )}
        </ScrollArea>

        <Button
          variant="outline"
          size="default"
          nativeButton={false}
          render={<Link to="/rekap-absensi" />}
          className="mt-3 w-full"
          onClick={() => setIsOpen(false)}
        >
          Lihat Rekap &amp; Notifikasi Orang Tua
        </Button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
