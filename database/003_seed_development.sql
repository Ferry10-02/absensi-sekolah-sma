-- ============================================================================
-- SIPSI ABSENSI — MIGRATION 003: SEED DATA MASTER DEVELOPMENT (OPSIONAL)
-- Jalankan SETELAH 001_schema_sipsi.sql & 002_rls_policies.sql
-- Aman dijalankan berulang (ON CONFLICT DO NOTHING)
-- ============================================================================

-- 1. Data Master Kelas
INSERT INTO public.classes (code, name, grade, major, room, academic_year)
VALUES
  ('X-IPA-1', 'X IPA 1', 'X', 'MIPA', 'Ruang A-101', '2026/2027'),
  ('XI-IPA-1', 'XI IPA 1', 'XI', 'MIPA', 'Ruang B-203', '2026/2027'),
  ('XII-IPA-1', 'XII IPA 1', 'XII', 'MIPA', 'Ruang C-301', '2026/2027'),
  ('XII-IPA-2', 'XII IPA 2', 'XII', 'MIPA', 'Ruang C-302', '2026/2027')
ON CONFLICT (code) DO NOTHING;

-- 2. Data Master Mata Pelajaran
INSERT INTO public.subjects (code, name, category, hours_per_week, kkm, semester, description)
VALUES
  (
    'MAT-W',
    'Matematika Wajib',
    'Wajib',
    12,
    75,
    'Ganjil 2026/2027',
    'Materi inti aljabar, fungsi, trigonometri, statistika, dan peluang.'
  ),
  (
    'MAT-P',
    'Matematika Peminatan',
    'Peminatan',
    8,
    78,
    'Ganjil 2026/2027',
    'Pendalaman kalkulus diferensial, limit fungsi trigonometri, dan vektor.'
  )
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- CATATAN PEMBUATAN AKUN AWAL (ADMIN, GURU, SISWA):
-- 1. Buat akun di menu Supabase Dashboard -> Authentication -> Users -> Add User:
--    - admin@sipsi.sch.id
--    - guru@sipsi.sch.id
--    - siswa@sipsi.sch.id
-- 2. Setelah user terbentuk (baris di public.profiles otomatis terbuat oleh trigger),
--    jalankan contoh blok SQL di bawah ini (hapus tanda komentar) untuk menetapkan role
--    dan penugasan awal:
-- ============================================================================

/*
-- Naikkan akun admin@sipsi.sch.id menjadi role 'admin'
UPDATE public.profiles
SET full_name = 'Drs. Hendra Wijaya', role = 'admin', is_active = TRUE
WHERE email = 'admin@sipsi.sch.id';

-- Naikkan akun guru@sipsi.sch.id menjadi role 'guru' dan daftarkan di tabel teachers
UPDATE public.profiles
SET full_name = 'Siti Rahmawati, S.Pd.', role = 'guru', phone = '+62 812-8845-2109', is_active = TRUE
WHERE email = 'guru@sipsi.sch.id';

INSERT INTO public.teachers (profile_id, nip, nuptk, title, department, join_year)
SELECT id, '19860921 201101 2 011', '2253 7646 6521 0042', 'Guru Matematika & Wali Kelas XI IPA 1', 'Rumpun MIPA', 2018
FROM public.profiles WHERE email = 'guru@sipsi.sch.id'
ON CONFLICT (profile_id) DO NOTHING;

-- Tugaskan guru@sipsi.sch.id ke 4 kelas & 2 mapel
INSERT INTO public.teacher_assignments (teacher_id, class_id, subject_id, academic_year)
SELECT t.id, c.id, s.id, '2026/2027'
FROM public.teachers t
JOIN public.profiles p ON p.id = t.profile_id AND p.email = 'guru@sipsi.sch.id'
JOIN public.classes c ON c.code IN ('X-IPA-1', 'XI-IPA-1', 'XII-IPA-1')
JOIN public.subjects s ON s.code = 'MAT-W'
ON CONFLICT DO NOTHING;

INSERT INTO public.teacher_assignments (teacher_id, class_id, subject_id, academic_year)
SELECT t.id, c.id, s.id, '2026/2027'
FROM public.teachers t
JOIN public.profiles p ON p.id = t.profile_id AND p.email = 'guru@sipsi.sch.id'
JOIN public.classes c ON c.code IN ('XII-IPA-1', 'XII-IPA-2')
JOIN public.subjects s ON s.code = 'MAT-P'
ON CONFLICT DO NOTHING;

-- Tambahkan jadwal mengajar untuk guru@sipsi.sch.id
INSERT INTO public.schedules (assignment_id, teacher_id, class_id, subject_id, day_of_week, day_name, start_time, end_time, room)
SELECT ta.id, ta.teacher_id, ta.class_id, ta.subject_id, 1, 'Senin', '07:30'::TIME, '09:00'::TIME, c.room
FROM public.teacher_assignments ta
JOIN public.classes c ON c.id = ta.class_id AND c.code = 'X-IPA-1'
JOIN public.subjects s ON s.id = ta.subject_id AND s.code = 'MAT-W'
ON CONFLICT DO NOTHING;

-- Daftarkan contoh siswa@sipsi.sch.id ke kelas X IPA 1
UPDATE public.profiles
SET full_name = 'Alya Putri Ramadhani', role = 'siswa', is_active = TRUE
WHERE email = 'siswa@sipsi.sch.id';

INSERT INTO public.students (profile_id, class_id, nis, nisn, gender, parent_name, parent_phone, mobile_account_status)
SELECT p.id, c.id, '24101001', '0091234501', 'P', 'Budi Santoso', '0812-9001-1001', 'aktif'
FROM public.profiles p
JOIN public.classes c ON c.code = 'X-IPA-1'
WHERE p.email = 'siswa@sipsi.sch.id'
ON CONFLICT (profile_id) DO NOTHING;
*/
