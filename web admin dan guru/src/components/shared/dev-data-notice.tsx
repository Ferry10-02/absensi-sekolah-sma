import { Badge } from "@/components/ui/badge";
import { AlertIcon } from "@/icons";
import type { DataSourceMode } from "@/types/guru";
import { cn } from "@/utils";

interface DevDataNoticeProps {
  source: DataSourceMode;
  moduleName: string;
  className?: string;
}

export function DevDataNotice({
  source,
  moduleName,
  className,
}: DevDataNoticeProps) {
  if (source === "api") {
    return null;
  }

  if (source === "unconfigured") {
    return (
      <div
        role="status"
        className={cn(
          "flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200 print:hidden",
          className,
        )}
      >
        <AlertIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="leading-relaxed">
          <strong>Backend Belum Terhubung:</strong> Konfigurasi{" "}
          <code className="font-mono">VITE_API_BASE_URL</code> belum diatur.
          Data live {moduleName} akan tampil otomatis setelah server backend
          dihubungkan.
        </p>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-start gap-2.5 rounded-xl border border-royal-100 bg-royal-50/75 px-4 py-3 text-xs text-navy-800 dark:border-brand-500/20 dark:bg-brand-500/10 dark:text-brand-200 print:hidden",
        className,
      )}
    >
      <AlertIcon className="mt-0.5 size-4 shrink-0 text-royal-600 dark:text-brand-400" />
      <p className="min-w-0 flex-1 leading-relaxed">
        <strong>Mode Pengembangan (Data Sampel DEV):</strong> Menampilkan data
        pratinjau deterministik untuk <strong>{moduleName}</strong> karena
        backend (<code className="font-mono">VITE_API_BASE_URL</code>) belum
        dijalankan. Seluruh filter, pencarian, dan ekspor sudah aktif dan siap
        tersambung ke API Express + Supabase pada tahap berikutnya.
      </p>
      <Badge variant="light" color="warning" size="sm">
        DEV ONLY
      </Badge>
    </div>
  );
}
