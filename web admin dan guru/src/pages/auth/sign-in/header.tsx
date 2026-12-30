import { cn } from "@/utils";

export interface SignInHeaderProps {
  title?: string;
  description?: string;
  className?: string;
}

export default function SignInHeader({
  title = "Masuk ke SIPSI Absensi",
  description = "Gunakan akun Admin atau Guru untuk mengelola administrasi dan presensi sekolah.",
  className,
}: SignInHeaderProps) {
  return (
    <div className={cn("mb-6", className)}>
      <h1 className="text-xl font-semibold tracking-tight text-navy-900 sm:text-2xl dark:text-white/95">
        {title}
      </h1>
      <p className="mt-1.5 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
        {description}
      </p>
    </div>
  );
}
