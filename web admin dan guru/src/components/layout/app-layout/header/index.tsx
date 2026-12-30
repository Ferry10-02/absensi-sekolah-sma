import { SipsiBrand } from "@/components/shared/motion/sipsi-brand";
import NotificationDropdown from "@/components/shared/header/notification-dropdown";
import ThemeToggleButton from "@/components/shared/header/theme-toggler";
import UserDropdown from "@/components/shared/header/user-dropdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { useSidebar } from "@/components/ui/sidebar";
import { useAuth } from "@/contexts";
import { useTranslations } from "@/i18n";
import { HorizontalDotsIcon, MenuTwoIcon, SearchIcon, XIcon } from "@/icons";
import { cn } from "@/utils";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";

interface QuickNavItem {
  label: string;
  description: string;
  to: string;
  keywords: string;
  roles: ("admin" | "guru")[];
}

const QUICK_NAV_ITEMS: QuickNavItem[] = [
  {
    label: "Dashboard Admin",
    description: "Ringkasan statistik kehadiran seluruh sekolah",
    to: "/dashboard-admin",
    keywords: "dashboard beranda utama admin statistik",
    roles: ["admin"],
  },
  {
    label: "Dashboard Guru",
    description: "Ringkasan kelas dan sesi mengajar hari ini",
    to: "/dashboard-guru",
    keywords: "dashboard beranda utama guru mengajar",
    roles: ["guru"],
  },
  {
    label: "Sesi Absensi",
    description: "Buka/tutup sesi presensi kelas dan monitoring live",
    to: "/sesi-absensi",
    keywords: "sesi absensi presensi buka kelas live gps",
    roles: ["admin", "guru"],
  },
  {
    label: "Rekap Absensi & Notifikasi Orang Tua",
    description: "Riwayat hadir, approval Izin/Sakit, dan log WhatsApp orang tua",
    to: "/rekap-absensi",
    keywords: "rekap absensi izin sakit orang tua ortu wa whatsapp",
    roles: ["admin", "guru"],
  },
  {
    label: "Tugas & AI Koreksi",
    description: "Kelola tugas kelas, koreksi AI Gemini, dan bagikan nilai",
    to: "/tugas",
    keywords: "tugas pr nilai koreksi ai gemini",
    roles: ["guru"],
  },
  {
    label: "Laporan & Cetak PDF Kop Sekolah",
    description: "Laporan periode kehadiran dan cetak resmi SMAN 1 Bojonegara",
    to: "/laporan",
    keywords: "laporan pdf cetak kop surat ekspor csv",
    roles: ["admin", "guru"],
  },
  {
    label: "Data Siswa",
    description: "Daftar siswa, kontak WA orang tua, dan reset kata sandi",
    to: "/data-siswa",
    keywords: "siswa murid nis nisn orang tua reset password sandi",
    roles: ["admin", "guru"],
  },
  {
    label: "Data Guru",
    description: "Direktori pendidik, penugasan kelas, dan reset kata sandi",
    to: "/data-guru",
    keywords: "guru pendidik nip penugasan reset password sandi",
    roles: ["admin"],
  },
  {
    label: "Data Kelas",
    description: "Daftar rombongan belajar dan wali kelas",
    to: "/data-kelas",
    keywords: "kelas rombel ipa ips wali kelas",
    roles: ["admin", "guru"],
  },
  {
    label: "Mata Pelajaran",
    description: "Katalog mata pelajaran dan KKM",
    to: "/mata-pelajaran",
    keywords: "mapel mata pelajaran kurikulum kkm",
    roles: ["admin", "guru"],
  },
  {
    label: "Jadwal Pelajaran",
    description: "Jadwal mengajar mingguan per kelas dan hari",
    to: "/jadwal",
    keywords: "jadwal pelajaran hari jam mengajar",
    roles: ["admin", "guru"],
  },
  {
    label: "Pengaturan Sekolah & WhatsApp QR",
    description: "Titik GPS SMAN 1 Bojonegara, radius, toleransi telat, dan scan QR WA",
    to: "/pengaturan",
    keywords: "pengaturan setting gps lokasi radius whatsapp qr bot wa",
    roles: ["admin", "guru"],
  },
  {
    label: "Profil Akun",
    description: "Identitas akun dan ubah kata sandi pribadi",
    to: "/profile",
    keywords: "profil akun ubah sandi password",
    roles: ["admin", "guru"],
  },
  {
    label: "Portal Orang Tua / Wali",
    description: "Halaman pantau kehadiran real-time untuk orang tua siswa",
    to: "/pantau-ortu",
    keywords: "portal orang tua ortu wali pantau notifikasi",
    roles: ["admin", "guru"],
  },
];

export default function AppHeader() {
  const t = useTranslations("header");
  const { user } = useAuth();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const [isApplicationMenuOpen, setApplicationMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const { openMobile, toggleSidebar } = useSidebar();

  const role: "admin" | "guru" = user?.role === "guru" ? "guru" : "admin";
  const homePath = role === "guru" ? "/dashboard-guru" : "/dashboard-admin";

  const toggleApplicationMenu = () => {
    setApplicationMenuOpen((prev) => !prev);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        setSearchOpen(true);
      } else if (event.key === "Escape") {
        setSearchOpen(false);
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(event.target as Node)
      ) {
        setSearchOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const allowed = QUICK_NAV_ITEMS.filter((item) => item.roles.includes(role));
    if (!q) return allowed.slice(0, 6);

    const matchedMenus = allowed.filter((item) =>
      `${item.label} ${item.description} ${item.keywords}`
        .toLowerCase()
        .includes(q),
    );

    const encoded = encodeURIComponent(searchQuery.trim());
    const directQueries: QuickNavItem[] = [
      {
        label: `Cari "${searchQuery.trim()}" di Data Siswa`,
        description: "Saring daftar siswa berdasarkan nama, NIS, atau kelas",
        to: `/data-siswa?q=${encoded}`,
        keywords: "",
        roles: ["admin", "guru"],
      },
      {
        label: `Cari "${searchQuery.trim()}" di Rekap Absensi`,
        description: "Telusuri catatan presensi sesuai kata kunci",
        to: `/rekap-absensi?q=${encoded}`,
        keywords: "",
        roles: ["admin", "guru"],
      },
    ];
    if (role === "admin") {
      directQueries.push({
        label: `Cari "${searchQuery.trim()}" di Data Guru`,
        description: "Saring direktori guru berdasarkan nama atau NIP",
        to: `/data-guru?q=${encoded}`,
        keywords: "",
        roles: ["admin"],
      });
    }

    return [...matchedMenus.slice(0, 4), ...directQueries];
  }, [searchQuery, role]);

  const handleSelectResult = (to: string) => {
    setSearchOpen(false);
    setSearchQuery("");
    void navigate(to);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchResults.length > 0) {
      handleSelectResult(searchResults[0].to);
    }
  };

  return (
    <header className="surface-glass sticky top-0 z-50 flex w-full shrink-0 border-gray-200/80 xl:border-b dark:border-gray-800/80">
      <div className="flex grow flex-col items-center justify-between xl:flex-row xl:px-6">
        {/* Left side content */}
        <div className="flex w-full items-center justify-between gap-2 border-b border-gray-200/80 px-3 py-3 sm:gap-4 xl:justify-normal xl:border-b-0 xl:px-0 xl:py-3.5 dark:border-gray-800/80">
          <Button
            variant="outline"
            size="icon"
            className="text-gray-500 hover:border-brand-200 hover:text-royal-600 lg:size-10.5 dark:text-gray-400 dark:hover:border-brand-500/30 dark:hover:text-brand-400"
            onClick={toggleSidebar}
            aria-label={t("toggleSidebar")}
          >
            {openMobile ? (
              <XIcon className="size-5.5" />
            ) : (
              <MenuTwoIcon className="size-auto! rtl:-scale-x-100" />
            )}
          </Button>

          <Link to={homePath} className="xl:hidden" aria-label="SIPSI Absensi">
            <SipsiBrand size="sm" />
          </Link>

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleApplicationMenu}
            aria-label="Toggle application menu"
            aria-expanded={isApplicationMenuOpen}
            className="text-gray-700 xl:hidden dark:text-gray-400"
          >
            <HorizontalDotsIcon />
          </Button>

          <div ref={searchBoxRef} className="relative hidden xl:block">
            <form onSubmit={handleSearchSubmit}>
              <Field className="xl:w-104">
                <InputGroup className="h-10.5 border-gray-200/90 bg-gray-50/70 focus-within:bg-white dark:border-gray-800 dark:bg-white/3 dark:focus-within:bg-gray-900">
                  <InputGroupAddon align="inline-start">
                    <SearchIcon className="size-4.5 text-gray-500 dark:text-gray-400" />
                  </InputGroupAddon>
                  <InputGroupInput
                    ref={inputRef}
                    type="text"
                    value={searchQuery}
                    onFocus={() => setSearchOpen(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchOpen(true);
                    }}
                    placeholder="Cari siswa, guru, kelas, atau jadwal..."
                    className="text-gray-800 placeholder:text-gray-400 dark:text-white/90 dark:placeholder:text-white/30"
                  />
                  <InputGroupAddon align="inline-end">
                    {searchQuery ? (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="rounded p-0.5 text-gray-400 hover:text-gray-600"
                        aria-label="Bersihkan pencarian"
                      >
                        <XIcon className="size-3.5" />
                      </button>
                    ) : (
                      <Badge
                        variant="light"
                        color="gray"
                        size="sm"
                        onClick={() => {
                          inputRef.current?.focus();
                          setSearchOpen(true);
                        }}
                        className="cursor-pointer gap-0.5 rounded-lg border border-gray-200 bg-white px-1.75 py-[4px] text-xs tracking-[-0.2px] text-gray-500 shadow-none dark:border-gray-700 dark:bg-white/5 dark:text-gray-400"
                      >
                        <span>⌘</span>
                        <span>K</span>
                      </Badge>
                    )}
                  </InputGroupAddon>
                </InputGroup>
              </Field>
            </form>

            {searchOpen && searchResults.length > 0 && (
              <div className="absolute top-full left-0 z-50 mt-2 w-full overflow-hidden rounded-2xl border border-gray-200 bg-white p-2 shadow-xl dark:border-gray-800 dark:bg-[#1E2635]">
                <p className="px-2.5 py-1 text-[10.5px] font-bold tracking-wider text-gray-400 uppercase">
                  {searchQuery.trim()
                    ? "Hasil Pencarian Cepat (Tekan Enter)"
                    : "Navigasi Cepat SIPSI"}
                </p>
                <div className="mt-1 max-h-80 space-y-0.5 overflow-y-auto">
                  {searchResults.map((item) => (
                    <button
                      key={`${item.to}-${item.label}`}
                      type="button"
                      onClick={() => handleSelectResult(item.to)}
                      className="flex w-full flex-col rounded-xl px-3 py-2 text-left transition hover:bg-royal-50/70 dark:hover:bg-white/5"
                    >
                      <span className="text-xs font-bold text-gray-900 dark:text-white">
                        {item.label}
                      </span>
                      <span className="text-[11px] text-gray-500 dark:text-gray-400">
                        {item.description}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right side content */}
        <div
          className={cn(
            "flex w-full items-center justify-between gap-4 px-5 py-3.5 shadow-theme-md xl:flex xl:justify-end xl:px-0 xl:py-0 xl:shadow-none",
            isApplicationMenuOpen ? "motion-fade-up flex" : "hidden",
          )}
        >
          <div className="flex items-center gap-2 2xsm:gap-2.5">
            <ThemeToggleButton />

            <NotificationDropdown />
          </div>

          <UserDropdown />
        </div>
      </div>
    </header>
  );
}
