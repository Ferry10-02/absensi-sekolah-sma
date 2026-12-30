/**
 * Mengompresi berkas gambar (JPEG/PNG/WebP) di sisi browser menjadi Data URL JPEG
 * berukuran ringkas (<= 360px, ~25-55 KB) agar aman dan cepat disimpan sebagai foto profil.
 */
export async function compressImageFileToDataUrl(
  file: File,
  options?: { maxSize?: number; quality?: number },
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Format berkas harus berupa gambar (JPG, PNG, atau WebP).");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Ukuran berkas gambar terlalu besar (maksimal 10 MB).");
  }

  const maxSize = options?.maxSize ?? 360;
  const quality = options?.quality ?? 0.82;

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Gagal membaca berkas gambar."));
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca berkas gambar."));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Gambar rusak atau tidak didukung."));
    image.src = dataUrl;
  });

  // Crop persegi terpusat agar foto profil tampil proporsional
  const side = Math.min(img.width, img.height);
  const sx = Math.max(0, Math.floor((img.width - side) / 2));
  const sy = Math.max(0, Math.floor((img.height - side) / 2));
  const targetSize = Math.min(maxSize, side);

  const canvas = document.createElement("canvas");
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Browser tidak mendukung pemrosesan gambar kanvas.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, targetSize, targetSize);
  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

  const compressed = canvas.toDataURL("image/jpeg", quality);
  if (compressed.length > 550_000) {
    return canvas.toDataURL("image/jpeg", 0.65);
  }
  return compressed;
}
