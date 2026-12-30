import { PageMeta } from "@/components/shared/page-meta";
import Error404 from "./index";

export default function Error404Page() {
  return (
    <div>
      <PageMeta
        title="Halaman Tidak Ditemukan | SIPSI Absensi"
        description="Halaman yang diminta tidak ditemukan pada portal SIPSI Absensi."
      />
      <Error404 />
    </div>
  );
}
