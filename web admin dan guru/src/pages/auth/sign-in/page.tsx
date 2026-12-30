import { PageMeta } from "@/components/shared/page-meta";
import SignIn from "./index";

export default function SignInPage() {
  return (
    <>
      <PageMeta
        title="Masuk | SIPSI Absensi — Sistem Informasi Presensi Sekolah"
        description="Halaman masuk Admin dan Guru SIPSI Absensi (Sistem Informasi Presensi Sekolah)."
      />
      <SignIn />
    </>
  );
}
