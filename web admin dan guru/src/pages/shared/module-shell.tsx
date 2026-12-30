import { EmptyStateCard } from "@/components/shared/motion/loading-states";
import { PageBreadcrumb } from "@/components/shared/page-breadcrumb";
import { PageMeta } from "@/components/shared/page-meta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getStaggerStyle } from "@/lib/motion";
import { cn } from "@/utils";
import { Link } from "react-router";

export interface SipsiModuleShellProps {
  title: string;
  description: string;
  stageTag: string;
  highlights: { label: string; detail: string }[];
  relatedLinks?: { label: string; to: string }[];
}

export function SipsiModuleShell({
  title,
  description,
  stageTag,
  highlights,
  relatedLinks = [],
}: SipsiModuleShellProps) {
  const { apiBaseUrl, isDevPreviewMode, user } = useAuth();
  const reducedMotion = useReducedMotion();

  return (
    <>
      <PageMeta
        title={`${title} | SIPSI Absensi`}
        description={description}
      />

      <PageBreadcrumb pageTitle={title} />

      <div className="space-y-6">
        <Card className="card-interactive border-gray-200/90 dark:border-gray-800">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge variant="light" color="primary" size="sm">
                  {stageTag}
                </Badge>
                <Badge
                  variant="light"
                  color={apiBaseUrl ? "success" : "warning"}
                  size="sm"
                >
                  {apiBaseUrl
                    ? "Backend Terhubung"
                    : isDevPreviewMode
                      ? "Mode Development"
                      : "Menunggu Konfigurasi API"}
                </Badge>
              </div>
              <CardTitle className="text-xl font-semibold text-navy-900 dark:text-white/95">
                {title}
              </CardTitle>
              <CardDescription className="mt-1 max-w-2xl">
                {description}
              </CardDescription>
            </div>

            {relatedLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {relatedLinks.map((link) => (
                  <Button
                    key={link.to}
                    variant="outline"
                    size="sm"
                    nativeButton={false}
                    render={<Link to={link.to} />}
                  >
                    {link.label}
                  </Button>
                ))}
              </div>
            )}
          </CardHeader>

          <CardContent>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {highlights.map((item, index) => (
                <div
                  key={item.label}
                  className={cn(
                    "rounded-xl border border-gray-200/80 bg-gray-50/70 p-4 transition-colors duration-150 hover:border-brand-200 dark:border-gray-800 dark:bg-white/2 dark:hover:border-brand-500/30",
                    !reducedMotion && "motion-fade-up",
                  )}
                  style={getStaggerStyle(index, {
                    baseDelayMs: 40,
                    stepMs: 55,
                    reducedMotion,
                  })}
                >
                  <p className="text-sm font-semibold text-navy-900 dark:text-white/90">
                    {item.label}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <EmptyStateCard
          title={`Siap menghubungkan data ${title}`}
          description={
            apiBaseUrl
              ? `Akun aktif: ${user?.name ?? "-"} (${user?.role ?? "-"}). Modul visual & data interaktif untuk halaman ini akan diaktifkan pada tahap berikutnya menggunakan endpoint backend ${apiBaseUrl}.`
              : `Halaman rute ${title} sudah aktif dengan transisi halus dan layout SIPSI. Tidak ada angka produksi yang dikarang sebelum endpoint backend atau modul tahap berikutnya diaktifkan.`
          }
        />
      </div>
    </>
  );
}
