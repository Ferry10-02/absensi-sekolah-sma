# SIPSI Student — Aplikasi Mobile Siswa (Flutter Android & iOS)

Aplikasi mobile resmi khusus **Siswa** pada ekosistem **SIPSI Absensi** (Sistem Informasi Presensi Sekolah). Terhubung langsung ke **Backend Express.js** (`D:\projeck uas\backend`) dan **Database Supabase PostgreSQL** yang sama dengan Website Portal Admin dan Guru.

> **Penting:** Aplikasi ini khusus akun **Siswa**. Akun Admin dan Guru ditolak otomatis saat login dan tetap menggunakan Website Portal SIPSI.

---

## Arsitektur & Teknologi
- **Framework:** Flutter (stable) + Dart
- **State Management:** Riverpod 3 (`flutter_riverpod`)
- **HTTP Client:** Dio + Bearer Token Interceptor + Auto-Refresh Token (`POST /api/auth/refresh`)
- **Navigasi:** GoRouter (`StatefulShellRoute` + Bottom Navigation)
- **Penyimpanan Aman:** `flutter_secure_storage` (Android Keystore / iOS Keychain) — tidak pernah menyimpan kata sandi
- **Lokasi GPS:** `geolocator` (foreground only saat check-in, tanpa background tracking, validasi radius wajib di server)
- **Notifikasi Lokal:** `flutter_local_notifications`
- **Offline & Cache Terbatas:** `connectivity_plus` + `shared_preferences` (hanya jadwal & riwayat read-only per `studentId`; check-in presensi selalu ditolak saat offline)
- **Tipografi & Tema:** Google Fonts (`Plus Jakarta Sans`), mendukung Tema Terang & Tema Gelap

---

## Struktur Folder
```text
D:\projeck uas\mobile\
├── android\
├── ios\
├── assets\
│   ├── images\
│   ├── icons\
│   └── fonts\
├── lib\
│   ├── main.dart
│   ├── app.dart
│   ├── core\
│   │   ├── config\       # app_config.dart, app_router.dart
│   │   ├── network\      # api_exception.dart, dio_client.dart, connectivity_service.dart
│   │   ├── theme\        # app_colors.dart, app_theme.dart
│   │   └── utils\        # date_formatter.dart, local_cache.dart, local_notification_service.dart
│   ├── models\           # DTO sesuai kontrak API Backend Express
│   ├── providers\        # Riverpod Notifier & AsyncNotifier
│   ├── services\         # token_storage_service, auth_service, siswa_service, location_service
│   ├── widgets\          # sipsi_logo, status_badge, loading_skeleton, state_views, main_shell
│   └── features\
│       ├── auth\         # splash_screen.dart, login_screen.dart
│       ├── dashboard\    # dashboard_screen.dart
│       ├── schedule\     # schedule_screen.dart
│       ├── attendance\   # attendance_screen.dart
│       ├── history\      # history_screen.dart, statistics_screen.dart
│       ├── notifications\# notifications_screen.dart
│       └── profile\      # profile_screen.dart
├── test\
│   ├── test_helpers.dart
│   ├── auth_test.dart
│   ├── attendance_test.dart
│   └── widget_test.dart
└── pubspec.yaml
```

---

## Cara Menghubungkan ke Backend Lokal

Pastikan Backend Express.js berjalan terlebih dahulu di Windows PowerShell:
```powershell
cd "D:\projeck uas\backend"
npm.cmd run dev
```
Backend berjalan di `http://localhost:4000` (API: `http://localhost:4000/api`).

### 1. Android Emulator
Secara default pada Android, `AppConfig.apiBaseUrl` mengarah ke `http://10.0.2.2:4000/api` (alamat khusus Android Emulator untuk mengakses `localhost` laptop Windows).
```powershell
cd "D:\projeck uas\mobile"
flutter run
```

### 2. HP Android Fisik (via USB — Direkomendasikan)
Teruskan port `4000` dari HP ke laptop menggunakan ADB:
```powershell
adb reverse tcp:4000 tcp:4000
cd "D:\projeck uas\mobile"
flutter run --dart-define=API_BASE_URL=http://localhost:4000/api
```

### 3. HP Android Fisik (via Wi-Fi yang sama)
Cari IPv4 laptop Windows dengan `ipconfig` (misal `192.168.1.15`), lalu jalankan:
```powershell
cd "D:\projeck uas\mobile"
flutter run --dart-define=API_BASE_URL=http://192.168.1.15:4000/api
```

### 4. iOS Simulator (di Mac dengan Xcode)
```bash
cd mobile
flutter run --dart-define=API_BASE_URL=http://localhost:4000/api
```

---

## Akun Uji Siswa (Seed Live Supabase)
- **Email:** `alya@siswa.sipsi.sch.id` (Kelas X IPA 1) atau `bagas@siswa.sipsi.sch.id`
- **Kata Sandi:** `Password123`

---

## Pengujian & Analisis Statis
```powershell
cd "D:\projeck uas\mobile"
flutter analyze
flutter test
```

---

## Build Android (Windows)
```powershell
cd "D:\projeck uas\mobile"

# 1. Debug APK (uji lokal)
flutter build apk --debug

# 2. Release APK (ganti API_BASE_URL ke domain HTTPS produksi saat rilis)
flutter build apk --release --dart-define=API_BASE_URL=https://api.sipsi.sch.id/api

# 3. Android App Bundle (AAB untuk Google Play Store)
flutter build appbundle --release --dart-define=API_BASE_URL=https://api.sipsi.sch.id/api
```

## Kesiapan & Build iOS (Membutuhkan macOS + Xcode)
Konfigurasi iOS sudah disiapkan di `ios/Runner/Info.plist`:
- `CFBundleDisplayName`: `SIPSI Student`
- `NSLocationWhenInUseUsageDescription`: penjelasan transparan tujuan lokasi hanya saat presensi (tanpa `Always` / background tracking)
- `NSAppTransportSecurity` (`NSAllowsLocalNetworking: true`) untuk pengembangan lokal
- `LaunchScreen.storyboard` & `Assets.xcassets/AppIcon.appiconset` siap disesuaikan ikon sekolah

Langkah build di Mac (setelah memindahkan repo ke macOS):
1. `cd mobile && flutter pub get`
2. `cd ios && pod install && cd ..`
3. Buka `ios/Runner.xcworkspace` di Xcode → atur **Signing & Capabilities** (Team & Bundle Identifier `id.sch.sipsi.sipsiStudent`).
4. Uji di iOS Simulator / iPhone: `flutter run`
5. Build arsip untuk TestFlight / App Store: `flutter build ipa --release --dart-define=API_BASE_URL=https://api.sipsi.sch.id/api`
6. Unggah `.ipa` ke App Store Connect via Xcode Organizer atau Transporter untuk distribusi TestFlight.
