# SIPSI Absensi — Modul Khusus Machine Learning (`ml/`)

Folder ini merupakan modul terpisah khusus **Machine Learning Deteksi & Pengenalan Wajah** untuk aplikasi **SIPSI Absensi SMAN 1 Bojonegara**.

## Arsitektur ML Wajah (End-to-End)

1. **On-Device Real-Time Face Detection & Liveness (`Google ML Kit`):**
   - Berjalan real-time langsung pada stream kamera depan HP siswa (`mobile/lib/ml/face_ml_engine.dart`).
   - Mendeteksi bounding box wajah, landmark (mata, hidung, mulut), sudut pose kepala (`yaw`/`roll`), keterbukaan mata (anti-spoofing kedip), dan probabilitas senyum secara langsung di layar kamera.
2. **On-Device Deep Learning Face Recognition (`MobileFaceNet` TensorFlow Lite):**
   - Model utama disimpan di `ml/models/mobilefacenet.tflite` (`[1, 112, 112, 3]` RGB → `[1, 192]` L2-normalized embedding).
   - Dijalankan langsung secara native di Android melalui TensorFlow Lite (`mobile/android/app/src/main/kotlin/id/sch/sipsi/sipsi_student/ml/FaceMlEmbedder.kt`) sehingga cepat (~40 ms) dan privasi terjaga (foto wajah mentah tidak pernah diunggah ke server).
3. **Server-Side ML Verification Engine (`ml/src/` & `backend/src/ml/`):**
   - Membandingkan embedding 192-dimensi siswa menggunakan **Cosine Similarity** (`>= 0.68`) dan **Euclidean L2 Distance** (`<= 0.85`) pada ruang unit-hypersphere.
   - Mendukung mode **standalone ML Microservice** (`http://localhost:5000`) maupun mode terintegrasi di Backend (`backend/src/ml/face-matcher.ts`).

## Struktur Folder Khusus ML

- `ml/models/mobilefacenet.tflite` — Model Deep Learning CNN TensorFlow Lite (5.23 MB).
- `ml/models/model_manifest.json` — Spesifikasi tensor, normalisasi, threshold, dan checksum SHA-256.
- `ml/src/face-embedding-math.ts` — Fungsi matematika ML (L2-norm, Centroid Enrollment, Cosine & Euclidean Matching).
- `ml/src/server.ts` — Layanan HTTP ML mandiri (`GET /health`, `POST /api/ml/face/verify`, `POST /api/ml/face/enroll-centroid`).
- `ml/tests/face-ml.test.ts` — Pengujian otomatis validitas model TFLite dan akurasi verifikasi embedding 192-D.
- `ml/scripts/sync-model-to-mobile.ps1` — Skrip sinkronisasi model `.tflite` ke folder aset Android Mobile.

## Perintah Penting (PowerShell)

```powershell
# Jalankan pengujian otomatis modul ML
Set-Location "d:\projeck uas\ml"
npm.cmd test

# Jalankan microservice ML secara terpisah (port 5000)
npm.cmd start

# Sinkronkan model mobilefacenet.tflite ke proyek Android Mobile
npm.cmd run sync-mobile
```
