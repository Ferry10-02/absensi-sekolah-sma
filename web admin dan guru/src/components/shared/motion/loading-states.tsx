import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { InfoCircleIcon, OctagonAlertIcon } from "@/icons";
import { cn } from "@/utils";
import type { ReactNode } from "react";

export function StatCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat statistik"
      className={cn(
        "rounded-2xl border border-gray-200/80 bg-white p-5 shadow-card-soft dark:border-gray-800 dark:bg-white/3",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <Skeleton className="size-11 rounded-xl" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <div className="mt-5 space-y-2.5">
        <Skeleton className="h-3.5 w-24 rounded-md" />
        <Skeleton className="h-8 w-28 rounded-md" />
        <Skeleton className="mt-3 h-1.5 w-full rounded-full" />
      </div>
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  columns = 5,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat data tabel"
      className={cn(
        "overflow-hidden rounded-2xl border border-gray-200/80 bg-white dark:border-gray-800 dark:bg-white/3",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-4 border-b border-gray-100 p-4 dark:border-gray-800">
        <Skeleton className="h-9 w-56 rounded-lg" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-24 rounded-lg" />
          <Skeleton className="h-9 w-28 rounded-lg" />
        </div>
      </div>
      <div className="divide-y divide-gray-100 p-4 dark:divide-gray-800">
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div
            key={rowIndex}
            className="grid gap-4 py-3.5"
            style={{
              gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: columns }).map((__, colIndex) => (
              <Skeleton
                key={colIndex}
                className={cn(
                  "h-4 rounded-md",
                  colIndex === 0 ? "w-4/5" : "w-3/5",
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function InlineLoadingBar({
  active,
  className,
}: {
  active: boolean;
  className?: string;
}) {
  if (!active) return null;

  return (
    <div
      role="progressbar"
      aria-label="Memuat data"
      className={cn(
        "relative h-1 w-full overflow-hidden rounded-full bg-brand-100 dark:bg-brand-950/60",
        className,
      )}
    >
      <span className="motion-progress-indeterminate absolute inset-y-0 left-0 w-2/5 rounded-full bg-linear-to-r from-brand-400 via-royal-500 to-brand-600" />
    </div>
  );
}

export function EmptyStateCard({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "motion-fade-up flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-12 text-center dark:border-gray-800 dark:bg-white/3",
        className,
      )}
    >
      <div className="mb-3.5 flex size-12 items-center justify-center rounded-xl bg-royal-50 text-royal-600 dark:bg-brand-500/15 dark:text-brand-400">
        <InfoCircleIcon className="size-6" />
      </div>
      <h3 className="text-base font-semibold text-gray-800 dark:text-white/90">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-gray-500 dark:text-gray-400">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorStateCard({
  title = "Gagal memuat data",
  description,
  onRetry,
  retrying = false,
  className,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "motion-error-enter flex flex-col items-center justify-center rounded-2xl border border-red-200/80 bg-red-50/40 px-6 py-10 text-center dark:border-red-500/20 dark:bg-red-500/5",
        className,
      )}
    >
      <div className="mb-3.5 flex size-12 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400">
        <OctagonAlertIcon className="size-6" />
      </div>
      <h3 className="text-base font-semibold text-gray-900 dark:text-white/90">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm text-gray-600 dark:text-gray-400">
        {description}
      </p>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          disabled={retrying}
          className="mt-5"
        >
          {retrying ? "Mencoba ulang..." : "Coba Lagi"}
        </Button>
      )}
    </div>
  );
}
