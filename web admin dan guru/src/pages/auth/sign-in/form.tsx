import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/contexts";
import { EyeCloseIcon, EyeIcon, OctagonAlertIcon } from "@/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router";
import { signInSchema, type SignInFormData } from "./schema";

export default function SignInFormFields() {
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const { login, isDevPreviewMode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectFrom =
    (location.state as { from?: string } | null)?.from ?? null;

  const {
    register,
    handleSubmit,
    control,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<SignInFormData>({
    resolver: zodResolver(signInSchema),
    defaultValues: {
      email: "",
      password: "",
      keepLoggedIn: true,
    },
    mode: "onTouched",
  });

  const handleFormSubmit = async (data: SignInFormData) => {
    setAuthError(null);
    try {
      const signedInUser = await login(data);
      const fallbackPath =
        signedInUser.role === "guru" ? "/dashboard-guru" : "/dashboard-admin";
      const adminOnlyPaths = ["/dashboard-admin", "/data-guru"];
      const isAllowedRedirect =
        Boolean(redirectFrom) &&
        redirectFrom !== "/signin" &&
        !(
          signedInUser.role === "guru" &&
          adminOnlyPaths.some((p) => redirectFrom?.startsWith(p))
        );
      void navigate(isAllowedRedirect && redirectFrom ? redirectFrom : fallbackPath, {
        replace: true,
      });
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "Gagal masuk. Periksa kembali kredensial Anda.",
      );
    }
  };

  const handleQuickFill = (role: "admin" | "guru") => {
    setAuthError(null);
    clearErrors();
    setValue(
      "email",
      role === "admin" ? "admin@sipsi.sch.id" : "guru@sipsi.sch.id",
      { shouldValidate: true },
    );
    setValue("password", role === "admin" ? "admin123" : "guru123", {
      shouldValidate: true,
    });
  };

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit)}
      className="space-y-5"
      noValidate
    >
      {authError && (
        <div
          role="alert"
          className="motion-error-enter flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
        >
          <OctagonAlertIcon className="mt-0.5 size-4 shrink-0" />
          <span>{authError}</span>
        </div>
      )}

      <Field data-invalid={Boolean(errors.email)}>
        <FieldLabel className="mb-1.5 block">
          Email Instansi <span className="text-red-500">*</span>
        </FieldLabel>
        <Input
          {...register("email")}
          type="email"
          autoComplete="email"
          placeholder="nama@sekolah.sch.id"
          aria-invalid={errors.email ? "true" : undefined}
        />
        <FieldError errors={[errors.email]} />
      </Field>

      <Field data-invalid={Boolean(errors.password)}>
        <FieldLabel className="mb-1.5 block">
          Kata Sandi <span className="text-red-500">*</span>
        </FieldLabel>
        <InputGroup>
          <InputGroupInput
            {...register("password")}
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Masukkan kata sandi"
            aria-invalid={errors.password ? "true" : undefined}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
              }
              aria-pressed={showPassword}
              className="text-gray-500 transition-colors hover:text-navy-900 dark:text-gray-400 dark:hover:text-white"
            >
              {showPassword ? (
                <EyeIcon className="text-current" />
              ) : (
                <EyeCloseIcon className="text-current" />
              )}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <FieldError errors={[errors.password]} />
      </Field>

      <div className="flex items-center justify-between gap-3">
        <Field orientation="horizontal" className="w-auto items-center gap-2.5">
          <Controller
            control={control}
            name="keepLoggedIn"
            render={({ field }) => (
              <Checkbox
                id="keep-logged-in"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(Boolean(checked))}
              />
            )}
          />
          <FieldLabel
            htmlFor="keep-logged-in"
            className="block cursor-pointer text-sm font-normal text-gray-700 dark:text-gray-300"
          >
            Ingat sesi saya
          </FieldLabel>
        </Field>

        <span className="text-xs text-gray-500 dark:text-gray-400">
          Hubungi Admin bila lupa sandi
        </span>
      </div>

      <Button
        className="w-full bg-royal-600 text-white shadow-card-soft hover:bg-royal-700 hover:shadow-card-hover dark:bg-royal-500 dark:hover:bg-royal-600"
        size="lg"
        type="submit"
        disabled={isSubmitting}
      >
        {isSubmitting ? (
          <>
            <Spinner className="size-4 text-white" />
            <span>Memverifikasi...</span>
          </>
        ) : (
          "Masuk ke Dashboard"
        )}
      </Button>

      <div className="rounded-xl border border-gray-200/90 bg-gray-50/70 p-3 text-center dark:border-gray-800 dark:bg-white/3">
        <p className="text-xs text-gray-600 dark:text-gray-400">
          Orang Tua / Wali Siswa ingin memantau absensi &amp; menerima notifikasi langsung?
        </p>
        <Link
          to="/pantau-ortu"
          className="mt-1 inline-block text-xs font-bold text-royal-600 hover:underline dark:text-brand-400"
        >
          Buka Portal Notifikasi Orang Tua →
        </Link>
      </div>

      {isDevPreviewMode && (
        <div className="rounded-xl border border-royal-100 bg-royal-50/70 p-3.5 dark:border-brand-500/20 dark:bg-brand-500/8">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-navy-800 dark:text-brand-300">
              Pratinjau Pengembangan
            </span>
            <Badge variant="light" color="primary" size="sm">
              DEV ONLY
            </Badge>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-gray-600 dark:text-gray-400">
            Backend belum dikonfigurasi (<code className="font-mono">VITE_API_BASE_URL</code>).
            Isi cepat akun uji untuk pratinjau peran:
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => handleQuickFill("admin")}
              className="bg-white dark:bg-gray-900"
            >
              Isi Akun Admin
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => handleQuickFill("guru")}
              className="bg-white dark:bg-gray-900"
            >
              Isi Akun Guru
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
