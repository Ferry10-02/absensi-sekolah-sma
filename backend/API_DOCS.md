# Dokumentasi REST API — SIPSI Absensi Backend

Base URL lokal default: `http://localhost:4000/api`

## Format Respons Konsisten (Web & Mobile Android/Flutter)

**Sukses:**
```json
{
  "success": true,
  "message": "Pesan opsional",
  "data": {},
  "meta": { "page": 1, "limit": 20, "total": 45, "totalPages": 3 }
}
```

**Error:**
```json
{
  "success": false,
  "message": "Penjelasan error yang ramah pengguna",
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Penjelasan error",
    "details": {}
  },
  "requestId": "a1b2c3d4"
}
```

## Autentikasi

- **Web Portal (React):** Cookie `HttpOnly` (`sipsi_access_token`) dikirim otomatis melalui `credentials: "include"`.
- **Mobile Android / Flutter:** Header `Authorization: Bearer <accessToken>` yang diperoleh dari `POST /api/auth/login`.

---

## Daftar Endpoint

### 1. Health & Auth
| Method | Path | Akses | Deskripsi |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Publik | Status server dan status konfigurasi Supabase |
| `POST` | `/api/auth/login` | Publik | Login email & password via Supabase Auth (mengembalikan `user`, `accessToken`, `refreshToken`, dan set HttpOnly Cookie) |
| `POST` | `/api/auth/refresh` | Publik | Memperbarui `accessToken` dan `refreshToken` menggunakan refresh token aktif (Mobile Flutter) |
| `POST` | `/api/auth/logout` | Semua | Menghapus sesi cookie dan mencatat audit log |
| `GET` | `/api/auth/me` | Auth | Mengembalikan profil & role aktual dari database |
| `POST` | `/api/auth/change-password` | Auth | Mengubah kata sandi akun aktif |

### 2. Admin (`role = admin`)
| Method | Path | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/admin/dashboard` | Statistik KPI sekolah, tren harian, komposisi, & per kelas (`?range=7d\|30d\|custom&startDate=&endDate=`) |
| `GET` | `/api/admin/teachers` | Daftar guru (pagination, `?search=`, `?status=aktif\|nonaktif`) |
| `POST` | `/api/admin/teachers` | Tambah guru baru (membuat akun Auth + `profiles` + `teachers`) |
| `PUT` | `/api/admin/teachers/:id` | Ubah data & status guru |
| `DELETE` | `/api/admin/teachers/:id` | Hapus atau nonaktifkan guru (arsip otomatis bila sudah memiliki riwayat sesi) |
| `GET` | `/api/admin/students` | Daftar siswa (`?page=`, `?limit=`, `?search=`, `?classId=`, `?grade=`) |
| `GET` | `/api/admin/classes` | Daftar kelas (`?page=`, `?limit=`, `?search=`, `?grade=`, `?academicYear=`) |

### 3. Guru (`role = guru`, terbatas pada kelas yang ditugaskan)
| Method | Path | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/guru/dashboard` | KPI khusus guru, jadwal hari ini, kelas diampu, grafik, & aktivitas terbaru |
| `GET` | `/api/guru/profile` | Profil guru + penugasan kelas & mapel |
| `PATCH` | `/api/guru/profile` | Ubah biodata & preferensi notifikasi guru |
| `GET` | `/api/guru/schedules` | Jadwal mengajar guru + status sesi hari ini |
| `GET` | `/api/guru/classes` | Daftar kelas yang diampu guru + persentase kehadiran |
| `GET` | `/api/guru/subjects` | Daftar mata pelajaran yang diampu guru |
| `GET` | `/api/guru/students` | Daftar siswa khusus pada kelas yang diampu guru (pagination & filter) |
| `GET` | `/api/guru/attendance` | Rekap presensi siswa dari sesi milik guru (alias: `/api/guru/attendance/recap`) |

### 4. Sesi Absensi Guru (`role = guru`, kepemilikan sesi tervalidasi)
| Method | Path | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/guru/sessions` | Daftar & riwayat sesi guru (`?startDate=`, `?endDate=`, `?classId=`, `?subjectId=`, `?status=`, `?search=`) |
| `POST` | `/api/guru/sessions` | Buat sesi baru (validasi `teacher_assignments` & cegah sesi ganda) |
| `GET` | `/api/guru/sessions/:id` | Detail sesi lengkap + statistik 6 status + daftar siswa |
| `PATCH` | `/api/guru/sessions/:id/start` | Mulai sesi (`belum_dimulai` → `berlangsung`) |
| `PATCH` | `/api/guru/sessions/:id/finish` | Akhiri & kunci sesi (`berlangsung` → `selesai`) |
| `GET` | `/api/guru/sessions/:id/students` | Daftar siswa beserta status kehadirannya pada sesi |
| `PUT` | `/api/guru/sessions/:id/attendance` | Simpan batch status & catatan kehadiran siswa (tertolak bila sesi belum mulai atau sudah selesai) |

### 5. Laporan Guru (`role = guru`)
| Method | Path | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/guru/reports/daily` | Laporan harian (`?date=YYYY-MM-DD&classId=&subjectId=`) |
| `GET` | `/api/guru/reports/monthly` | Laporan bulanan (`?month=YYYY-MM&classId=&subjectId=`) |
| `GET` | `/api/guru/reports/summary` | Laporan fleksibel (`?period=harian\|mingguan\|bulanan\|semester\|kustom&startDate=&endDate=&classId=&subjectId=`) |

### 6. Mobile Siswa — SIPSI Student (`role = siswa`, Bearer Token)
Seluruh endpoint `/api/siswa/*` hanya mengizinkan role `siswa` dan membatasi data ke `studentId` / `studentClassId` / `profileId` milik akun yang login (tidak pernah menampilkan data siswa lain).

| Method | Path | Deskripsi |
| :--- | :--- | :--- |
| `GET` | `/api/siswa/me` | Profil lengkap siswa, informasi kelas, dan tahun ajaran |
| `PATCH` | `/api/siswa/profile` | Ubah data pribadi yang diizinkan (`phone`, `address`, `parentName`, `parentPhone`, `avatarUrl`). Field administratif (`role`, `classId`, `nis`, `nisn`, `email`, `fullName`) ditolak otomatis (`400`) |
| `GET` | `/api/siswa/dashboard` | Ringkasan dashboard siswa: identitas, jumlah notifikasi belum dibaca, status presensi hari ini, statistik kehadiran, jadwal hari ini, sesi aktif, dan aktivitas terbaru |
| `GET` | `/api/siswa/schedules` | Jadwal pelajaran harian & mingguan khusus kelas siswa (`?day=ALL\|Senin\|Selasa\|Rabu\|Kamis\|Jumat\|Sabtu`) |
| `GET` | `/api/siswa/sessions/active` | Daftar sesi absensi `berlangsung` hari ini khusus kelas siswa + informasi koordinat & radius sekolah dari Web Guru |
| `POST` | `/api/siswa/face/enroll` | Mendaftarkan template geometri wajah siswa (`descriptor`, `livenessPassed: true`) dan mengubah `face_enrollment_status` menjadi `terdaftar` |
| `POST` | `/api/siswa/attendance/check-in` | Submit presensi GPS + Wajah siswa (validasi sesi aktif, keanggotaan kelas, kecocokan wajah & liveness di server, jarak GPS Haversine terhadap koordinat sesi Web Guru, anti absensi ganda) |
| `GET` | `/api/siswa/attendance/history` | Riwayat kehadiran milik siswa sendiri (`?page=1&limit=20&period=all\|harian\|mingguan\|bulanan\|kustom&startDate=&endDate=&status=ALL\|hadir\|terlambat\|izin\|sakit\|tidak_hadir`) |
| `GET` | `/api/siswa/statistics` | Persentase kehadiran, total hadir/terlambat/izin/sakit/alpa, dan rekap kehadiran bulanan dari data database aktual |
| `GET` | `/api/siswa/notifications` | Daftar notifikasi sekolah/presensi/jadwal khusus siswa yang login + jumlah belum dibaca |
| `PATCH` | `/api/siswa/notifications/:id/read` | Menandai 1 notifikasi milik siswa sudah dibaca |
| `PATCH` | `/api/siswa/notifications/read-all` | Menandai seluruh notifikasi milik siswa sudah dibaca |
