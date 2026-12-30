# Database SIPSI Absensi (Supabase PostgreSQL)

Folder ini berisi skrip migrasi SQL siap pakai untuk dijalankan langsung melalui **Supabase SQL Editor**.

## Urutan Eksekusi di Supabase SQL Editor

1. `001_schema_sipsi.sql` — Membuat 12 tabel (`profiles`, `teachers`, `classes`, `students`, `class_enrollments`, `subjects`, `teacher_assignments`, `schedules`, `attendance_sessions`, `attendance_records`, `notifications`, `audit_logs`), foreign key, index, constraint anti presensi ganda, trigger `updated_at`, trigger pengunci sesi selesai, dan sinkronisasi `auth.users -> profiles`.
2. `002_rls_policies.sql` — Mengaktifkan Row Level Security (RLS) pada semua tabel dengan pembatasan akses ketat per role (`admin`, `guru`, `siswa`).
3. `003_seed_development.sql` — *(Opsional untuk development)* Mengisi data master kelas & mata pelajaran serta panduan SQL penetapan role akun awal.

## Ringkasan Relasi Tabel

- `auth.users (1) ── (1) public.profiles`
- `public.profiles (1) ── (0..1) public.teachers`
- `public.profiles (1) ── (0..1) public.students`
- `public.classes (1) ── (N) public.students` & `public.class_enrollments`
- `public.teachers (N) ── (N) public.classes × public.subjects` melalui `public.teacher_assignments`
- `public.teacher_assignments (1) ── (N) public.schedules`
- `public.schedules (0..1) ── (N) public.attendance_sessions`
- `public.attendance_sessions (1) ── (N) public.attendance_records` *(UNIQUE `(session_id, student_id)`)*
- `public.profiles (1) ── (N) public.notifications` & `public.audit_logs`
