# SIPSI Absensi Sekolah SMA

Sistem Informasi Presensi Siswa (SIPSI) terintegrasi berbasis Web (Admin & Guru), Mobile (Flutter Siswa), Backend API (Express.js + TypeScript + Supabase), dan ML Face Engine (MobileFaceNet).

## Struktur Folder
- `backend/` — Express.js + TypeScript + Supabase API (port `4000`)
- `web admin dan guru/` — React + Vite + Tailwind CSS Portal Admin & Guru (port `5173`)
- `mobile/` — Flutter Mobile App untuk Siswa (GPS + Verifikasi Wajah)
- `ml/` — ML Face Engine microservice (port `5000`)
- `database/` — Schema, RLS policies, dan seed SQL untuk Supabase

## Menjalankan Proyek (Windows)
```powershell
.\start-sipsi.ps1 -OpenBrowser
```
Atau dengan Flutter Mobile:
```powershell
.\start-sipsi.ps1 -OpenBrowser -WithMobile
```
Untuk menghentikan semua server:
```powershell
.\stop-sipsi.ps1
```

## Konfigurasi
Salin `.env.example` menjadi `.env` di folder `backend/` dan `web admin dan guru/`, lalu isi kredensial Supabase masing-masing.
