-- SIPSI ABSENSI: GABUNGAN 001 (SCHEMA) + 002 (RLS)
-- Copy seluruh isi file ini ke Supabase SQL Editor lalu klik RUN

-- ============================================================================
-- SIPSI ABSENSI â€” MIGRATION 001: CORE SCHEMA, CONSTRAINTS, INDEXES & TRIGGERS
-- Target: Supabase PostgreSQL (SQL Editor)
-- Aman dijalankan ulang sebagian besar komponennya (IF NOT EXISTS / OR REPLACE)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. FUNGSI TRIGGER UPDATED_AT OTOMATIS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.sipsi_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. TABEL PROFILES (TERHUBUNG LANGSUNG KE SUPABASE auth.users)
--    Password TIDAK PERNAH disimpan di tabel ini â€” dikelola penuh Supabase Auth
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'siswa' CHECK (role IN ('admin', 'guru', 'siswa')),
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  avatar_url TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_is_active ON public.profiles(is_active);

-- ============================================================================
-- 3. TABEL TEACHERS (DATA PENDIDIK / GURU)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.teachers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  nip TEXT NOT NULL UNIQUE,
  nuptk TEXT DEFAULT '',
  title TEXT NOT NULL DEFAULT 'Guru Mata Pelajaran',
  department TEXT DEFAULT 'Umum',
  bio TEXT DEFAULT '',
  join_year SMALLINT DEFAULT EXTRACT(YEAR FROM NOW())::SMALLINT,
  session_reminder_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  email_digest_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'nonaktif')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_teachers_profile_id ON public.teachers(profile_id);
CREATE INDEX IF NOT EXISTS idx_teachers_status ON public.teachers(status);

-- ============================================================================
-- 4. TABEL CLASSES (ROMBONGAN BELAJAR / KELAS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  grade TEXT NOT NULL CHECK (grade IN ('X', 'XI', 'XII')),
  major TEXT NOT NULL DEFAULT 'MIPA',
  room TEXT NOT NULL DEFAULT '',
  academic_year TEXT NOT NULL DEFAULT '2026/2027',
  homeroom_teacher_id UUID REFERENCES public.teachers(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_classes_grade ON public.classes(grade);
CREATE INDEX IF NOT EXISTS idx_classes_academic_year ON public.classes(academic_year);
CREATE INDEX IF NOT EXISTS idx_classes_homeroom_teacher_id ON public.classes(homeroom_teacher_id);

-- ============================================================================
-- 5. TABEL STUDENTS (DATA INDUK SISWA)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  nis TEXT NOT NULL UNIQUE,
  nisn TEXT NOT NULL UNIQUE,
  gender TEXT NOT NULL CHECK (gender IN ('L', 'P')),
  parent_name TEXT DEFAULT '',
  parent_phone TEXT DEFAULT '',
  mobile_account_status TEXT NOT NULL DEFAULT 'belum_aktivasi'
    CHECK (mobile_account_status IN ('aktif', 'belum_aktivasi')),
  face_enrollment_status TEXT NOT NULL DEFAULT 'belum_daftar'
    CHECK (face_enrollment_status IN ('terdaftar', 'belum_daftar')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_class_id ON public.students(class_id);
CREATE INDEX IF NOT EXISTS idx_students_profile_id ON public.students(profile_id);
CREATE INDEX IF NOT EXISTS idx_students_nis ON public.students(nis);

-- ============================================================================
-- 6. TABEL CLASS_ENROLLMENTS (RIWAYAT PENEMPATAN KELAS PER TAHUN AJARAN)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.class_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  academic_year TEXT NOT NULL DEFAULT '2026/2027',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  enrolled_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_class_enrollments_student_class_year UNIQUE (student_id, class_id, academic_year)
);

CREATE INDEX IF NOT EXISTS idx_class_enrollments_class_id ON public.class_enrollments(class_id);
CREATE INDEX IF NOT EXISTS idx_class_enrollments_student_id ON public.class_enrollments(student_id);

-- ============================================================================
-- 7. TABEL SUBJECTS (KATALOG MATA PELAJARAN)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Wajib'
    CHECK (category IN ('Wajib', 'Peminatan', 'Muatan Lokal')),
  hours_per_week SMALLINT NOT NULL DEFAULT 2 CHECK (hours_per_week BETWEEN 1 AND 24),
  kkm SMALLINT NOT NULL DEFAULT 75 CHECK (kkm BETWEEN 50 AND 100),
  semester TEXT NOT NULL DEFAULT 'Ganjil 2026/2027',
  description TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subjects_category ON public.subjects(category);

-- ============================================================================
-- 8. TABEL TEACHER_ASSIGNMENTS (PENUGASAN GURU KE KELAS & MAPEL)
--    Menjadi dasar otorisasi agar Guru hanya mengelola kelas yang diampu
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.teacher_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  academic_year TEXT NOT NULL DEFAULT '2026/2027',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_teacher_assignment UNIQUE (teacher_id, class_id, subject_id, academic_year)
);

CREATE INDEX IF NOT EXISTS idx_teacher_assignments_teacher_id ON public.teacher_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_class_id ON public.teacher_assignments(class_id);
CREATE INDEX IF NOT EXISTS idx_teacher_assignments_subject_id ON public.teacher_assignments(subject_id);

-- ============================================================================
-- 9. TABEL SCHEDULES (JADWAL MENGAJAR MINGGUAN)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID REFERENCES public.teacher_assignments(id) ON DELETE CASCADE,
  teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  day_name TEXT NOT NULL CHECK (day_name IN ('Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu')),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  room TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_schedules_time_order CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_schedules_teacher_day ON public.schedules(teacher_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_schedules_class_day ON public.schedules(class_id, day_of_week);

-- ============================================================================
-- 10. TABEL ATTENDANCE_SESSIONS (SESI ABSENSI YANG DIBUKA GURU)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.attendance_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id UUID REFERENCES public.schedules(id) ON DELETE SET NULL,
  teacher_id UUID NOT NULL REFERENCES public.teachers(id) ON DELETE RESTRICT,
  class_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  subject_id UUID NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  session_date DATE NOT NULL DEFAULT CURRENT_DATE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  room TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 90 CHECK (duration_minutes BETWEEN 10 AND 240),
  radius_meters INTEGER NOT NULL DEFAULT 100 CHECK (radius_meters BETWEEN 20 AND 500),
  school_lat DOUBLE PRECISION,
  school_lng DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'belum_dimulai'
    CHECK (status IN ('belum_dimulai', 'berlangsung', 'selesai')),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_attendance_sessions_time_order CHECK (end_time > start_time)
);

-- Mencegah sesi ganda untuk jadwal & tanggal yang sama
CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_sessions_schedule_date
  ON public.attendance_sessions(schedule_id, session_date)
  WHERE schedule_id IS NOT NULL;

-- Mencegah sesi ganda untuk kelas + mapel + tanggal + jam mulai yang sama
CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_sessions_slot
  ON public.attendance_sessions(class_id, subject_id, session_date, start_time);

-- Mencegah 2 sesi berstatus "berlangsung" bersamaan pada kelas & tanggal sama
CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_sessions_single_active_per_class
  ON public.attendance_sessions(class_id, session_date)
  WHERE status = 'berlangsung';

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_teacher_date
  ON public.attendance_sessions(teacher_id, session_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_sessions_class_date
  ON public.attendance_sessions(class_id, session_date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_sessions_status
  ON public.attendance_sessions(status);

-- ============================================================================
-- 11. TABEL ATTENDANCE_RECORDS (CATATAN KEHADIRAN PER SISWA PER SESI)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.attendance_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'tidak_hadir'
    CHECK (status IN ('hadir', 'terlambat', 'izin', 'sakit', 'tidak_hadir')),
  check_in_at TIMESTAMPTZ,
  check_in_lat DOUBLE PRECISION,
  check_in_lng DOUBLE PRECISION,
  gps_accuracy_meters NUMERIC(8,2),
  gps_distance_meters NUMERIC(8,2),
  verification_method TEXT NOT NULL DEFAULT 'belum_absen'
    CHECK (verification_method IN ('gps_wajah', 'manual_guru', 'belum_absen')),
  face_verified BOOLEAN NOT NULL DEFAULT FALSE,
  face_confidence NUMERIC(5,4),
  notes TEXT DEFAULT '',
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Constraint keras anti presensi ganda pada sesi yang sama
  CONSTRAINT uq_attendance_records_session_student UNIQUE (session_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_attendance_records_session_id ON public.attendance_records(session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_student_id ON public.attendance_records(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_records_status ON public.attendance_records(status);
CREATE INDEX IF NOT EXISTS idx_attendance_records_created_at ON public.attendance_records(created_at DESC);

-- ============================================================================
-- 12. TABEL NOTIFICATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'sistem'
    CHECK (category IN ('jadwal', 'sesi', 'izin', 'sistem')),
  link_to TEXT DEFAULT '/dashboard-guru',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_read
  ON public.notifications(recipient_profile_id, is_read, created_at DESC);

-- ============================================================================
-- 13. TABEL AUDIT_LOGS (LOG AKTIVITAS PENTING SISTEM)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs(actor_profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs(action, created_at DESC);

-- ============================================================================
-- 14. PASANG TRIGGER UPDATED_AT PADA SELURUH TABEL
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles',
    'teachers',
    'classes',
    'students',
    'class_enrollments',
    'subjects',
    'teacher_assignments',
    'schedules',
    'attendance_sessions',
    'attendance_records',
    'notifications',
    'audit_logs'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sipsi_set_updated_at();',
      tbl,
      tbl
    );
  END LOOP;
END;
$$;

-- ============================================================================
-- 15. TRIGGER INTEGRITAS: KUNCI RECORD PRESENSI KETIKA SESI SUDAH SELESAI
-- ============================================================================
CREATE OR REPLACE FUNCTION public.sipsi_guard_finished_session_records()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_status TEXT;
  v_session_id UUID;
BEGIN
  v_session_id := COALESCE(NEW.session_id, OLD.session_id);
  SELECT status INTO v_status
  FROM public.attendance_sessions
  WHERE id = v_session_id;

  IF v_status = 'selesai' THEN
    RAISE EXCEPTION 'Sesi absensi sudah berstatus selesai dan terkunci. Perubahan presensi tidak diizinkan.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_finished_session_records ON public.attendance_records;
CREATE TRIGGER trg_guard_finished_session_records
  BEFORE INSERT OR UPDATE OR DELETE ON public.attendance_records
  FOR EACH ROW
  EXECUTE FUNCTION public.sipsi_guard_finished_session_records();

-- ============================================================================
-- 16. TRIGGER SINKRONISASI SUPABASE AUTH -> PUBLIC.PROFILES
--     Default role aman = 'siswa'. Perubahan ke 'admin'/'guru' dilakukan oleh Admin.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.sipsi_handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    LOWER(COALESCE(NEW.email, '')),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', SPLIT_PART(COALESCE(NEW.email, 'Pengguna'), '@', 1)),
    'siswa'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_sipsi ON auth.users;
CREATE TRIGGER on_auth_user_created_sipsi
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sipsi_handle_new_auth_user();


-- ============================================================================
-- SIPSI ABSENSI â€” MIGRATION 002: ROW LEVEL SECURITY (RLS) & ACCESS HELPERS
-- Jalankan setelah 001_schema_sipsi.sql melalui Supabase SQL Editor
-- ============================================================================

-- Helper SECURITY DEFINER agar policy RLS tidak menyebabkan rekursi tak hingga
CREATE OR REPLACE FUNCTION public.sipsi_current_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.sipsi_current_teacher_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.teachers WHERE profile_id = auth.uid() AND status = 'aktif' LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.sipsi_current_student_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.students WHERE profile_id = auth.uid() AND is_active = TRUE LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.sipsi_current_student_class_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT class_id FROM public.students WHERE profile_id = auth.uid() AND is_active = TRUE LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.sipsi_teacher_assigned_to_class(p_class_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teacher_assignments ta
    WHERE ta.teacher_id = public.sipsi_current_teacher_id()
      AND ta.class_id = p_class_id
      AND ta.is_active = TRUE
  );
$$;

-- Aktifkan RLS pada seluruh tabel
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. PROFILES
-- ============================================================================
DROP POLICY IF EXISTS profiles_admin_all ON public.profiles;
CREATE POLICY profiles_admin_all ON public.profiles
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS profiles_self_select ON public.profiles;
CREATE POLICY profiles_self_select ON public.profiles
  FOR SELECT USING (id = auth.uid());

-- Pengguna biasa boleh ubah kontak/nama sendiri tetapi TIDAK boleh mengubah role sendiri
DROP POLICY IF EXISTS profiles_self_update ON public.profiles;
CREATE POLICY profiles_self_update ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  );

-- ============================================================================
-- 2. TEACHERS
-- ============================================================================
DROP POLICY IF EXISTS teachers_admin_all ON public.teachers;
CREATE POLICY teachers_admin_all ON public.teachers
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS teachers_guru_self_select ON public.teachers;
CREATE POLICY teachers_guru_self_select ON public.teachers
  FOR SELECT USING (profile_id = auth.uid());

DROP POLICY IF EXISTS teachers_guru_self_update ON public.teachers;
CREATE POLICY teachers_guru_self_update ON public.teachers
  FOR UPDATE USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

-- ============================================================================
-- 3. CLASSES
-- ============================================================================
DROP POLICY IF EXISTS classes_admin_all ON public.classes;
CREATE POLICY classes_admin_all ON public.classes
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS classes_guru_assigned_select ON public.classes;
CREATE POLICY classes_guru_assigned_select ON public.classes
  FOR SELECT USING (
    public.sipsi_current_role() = 'guru'
    AND (
      public.sipsi_teacher_assigned_to_class(id)
      OR homeroom_teacher_id = public.sipsi_current_teacher_id()
    )
  );

DROP POLICY IF EXISTS classes_siswa_own_select ON public.classes;
CREATE POLICY classes_siswa_own_select ON public.classes
  FOR SELECT USING (
    public.sipsi_current_role() = 'siswa'
    AND id = public.sipsi_current_student_class_id()
  );

-- ============================================================================
-- 4. STUDENTS
-- ============================================================================
DROP POLICY IF EXISTS students_admin_all ON public.students;
CREATE POLICY students_admin_all ON public.students
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS students_guru_assigned_select ON public.students;
CREATE POLICY students_guru_assigned_select ON public.students
  FOR SELECT USING (
    public.sipsi_current_role() = 'guru'
    AND public.sipsi_teacher_assigned_to_class(class_id)
  );

DROP POLICY IF EXISTS students_siswa_self_select ON public.students;
CREATE POLICY students_siswa_self_select ON public.students
  FOR SELECT USING (profile_id = auth.uid());

-- ============================================================================
-- 5. CLASS_ENROLLMENTS
-- ============================================================================
DROP POLICY IF EXISTS enrollments_admin_all ON public.class_enrollments;
CREATE POLICY enrollments_admin_all ON public.class_enrollments
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS enrollments_guru_assigned_select ON public.class_enrollments;
CREATE POLICY enrollments_guru_assigned_select ON public.class_enrollments
  FOR SELECT USING (
    public.sipsi_current_role() = 'guru'
    AND public.sipsi_teacher_assigned_to_class(class_id)
  );

DROP POLICY IF EXISTS enrollments_siswa_self_select ON public.class_enrollments;
CREATE POLICY enrollments_siswa_self_select ON public.class_enrollments
  FOR SELECT USING (student_id = public.sipsi_current_student_id());

-- ============================================================================
-- 6. SUBJECTS
-- ============================================================================
DROP POLICY IF EXISTS subjects_admin_all ON public.subjects;
CREATE POLICY subjects_admin_all ON public.subjects
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS subjects_guru_assigned_select ON public.subjects;
CREATE POLICY subjects_guru_assigned_select ON public.subjects
  FOR SELECT USING (
    public.sipsi_current_role() = 'guru'
    AND EXISTS (
      SELECT 1 FROM public.teacher_assignments ta
      WHERE ta.teacher_id = public.sipsi_current_teacher_id()
        AND ta.subject_id = subjects.id
        AND ta.is_active = TRUE
    )
  );

DROP POLICY IF EXISTS subjects_siswa_class_select ON public.subjects;
CREATE POLICY subjects_siswa_class_select ON public.subjects
  FOR SELECT USING (
    public.sipsi_current_role() = 'siswa'
    AND EXISTS (
      SELECT 1 FROM public.schedules sc
      WHERE sc.class_id = public.sipsi_current_student_class_id()
        AND sc.subject_id = subjects.id
        AND sc.is_active = TRUE
    )
  );

-- ============================================================================
-- 7. TEACHER_ASSIGNMENTS
-- ============================================================================
DROP POLICY IF EXISTS assignments_admin_all ON public.teacher_assignments;
CREATE POLICY assignments_admin_all ON public.teacher_assignments
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS assignments_guru_self_select ON public.teacher_assignments;
CREATE POLICY assignments_guru_self_select ON public.teacher_assignments
  FOR SELECT USING (teacher_id = public.sipsi_current_teacher_id());

-- ============================================================================
-- 8. SCHEDULES
-- ============================================================================
DROP POLICY IF EXISTS schedules_admin_all ON public.schedules;
CREATE POLICY schedules_admin_all ON public.schedules
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS schedules_guru_own_select ON public.schedules;
CREATE POLICY schedules_guru_own_select ON public.schedules
  FOR SELECT USING (teacher_id = public.sipsi_current_teacher_id());

DROP POLICY IF EXISTS schedules_siswa_class_select ON public.schedules;
CREATE POLICY schedules_siswa_class_select ON public.schedules
  FOR SELECT USING (class_id = public.sipsi_current_student_class_id());

-- ============================================================================
-- 9. ATTENDANCE_SESSIONS
-- ============================================================================
DROP POLICY IF EXISTS sessions_admin_all ON public.attendance_sessions;
CREATE POLICY sessions_admin_all ON public.attendance_sessions
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS sessions_guru_own_select ON public.attendance_sessions;
CREATE POLICY sessions_guru_own_select ON public.attendance_sessions
  FOR SELECT USING (teacher_id = public.sipsi_current_teacher_id());

DROP POLICY IF EXISTS sessions_guru_own_insert ON public.attendance_sessions;
CREATE POLICY sessions_guru_own_insert ON public.attendance_sessions
  FOR INSERT WITH CHECK (
    public.sipsi_current_role() = 'guru'
    AND teacher_id = public.sipsi_current_teacher_id()
    AND EXISTS (
      SELECT 1 FROM public.teacher_assignments ta
      WHERE ta.teacher_id = public.sipsi_current_teacher_id()
        AND ta.class_id = attendance_sessions.class_id
        AND ta.subject_id = attendance_sessions.subject_id
        AND ta.is_active = TRUE
    )
  );

DROP POLICY IF EXISTS sessions_guru_own_update ON public.attendance_sessions;
CREATE POLICY sessions_guru_own_update ON public.attendance_sessions
  FOR UPDATE USING (
    teacher_id = public.sipsi_current_teacher_id()
    AND status <> 'selesai'
  )
  WITH CHECK (teacher_id = public.sipsi_current_teacher_id());

DROP POLICY IF EXISTS sessions_siswa_active_select ON public.attendance_sessions;
CREATE POLICY sessions_siswa_active_select ON public.attendance_sessions
  FOR SELECT USING (
    public.sipsi_current_role() = 'siswa'
    AND class_id = public.sipsi_current_student_class_id()
  );

-- ============================================================================
-- 10. ATTENDANCE_RECORDS
-- ============================================================================
DROP POLICY IF EXISTS records_admin_all ON public.attendance_records;
CREATE POLICY records_admin_all ON public.attendance_records
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS records_guru_own_sessions_select ON public.attendance_records;
CREATE POLICY records_guru_own_sessions_select ON public.attendance_records
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.attendance_sessions s
      WHERE s.id = attendance_records.session_id
        AND s.teacher_id = public.sipsi_current_teacher_id()
    )
  );

DROP POLICY IF EXISTS records_guru_own_active_sessions_write ON public.attendance_records;
CREATE POLICY records_guru_own_active_sessions_write ON public.attendance_records
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.attendance_sessions s
      WHERE s.id = attendance_records.session_id
        AND s.teacher_id = public.sipsi_current_teacher_id()
        AND s.status = 'berlangsung'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.attendance_sessions s
      WHERE s.id = attendance_records.session_id
        AND s.teacher_id = public.sipsi_current_teacher_id()
        AND s.status = 'berlangsung'
    )
  );

DROP POLICY IF EXISTS records_siswa_own_select ON public.attendance_records;
CREATE POLICY records_siswa_own_select ON public.attendance_records
  FOR SELECT USING (student_id = public.sipsi_current_student_id());

-- ============================================================================
-- 11. NOTIFICATIONS
-- ============================================================================
DROP POLICY IF EXISTS notifications_admin_all ON public.notifications;
CREATE POLICY notifications_admin_all ON public.notifications
  FOR ALL USING (public.sipsi_current_role() = 'admin')
  WITH CHECK (public.sipsi_current_role() = 'admin');

DROP POLICY IF EXISTS notifications_self_select ON public.notifications;
CREATE POLICY notifications_self_select ON public.notifications
  FOR SELECT USING (recipient_profile_id = auth.uid());

DROP POLICY IF EXISTS notifications_self_update ON public.notifications;
CREATE POLICY notifications_self_update ON public.notifications
  FOR UPDATE USING (recipient_profile_id = auth.uid())
  WITH CHECK (recipient_profile_id = auth.uid());

-- ============================================================================
-- 12. AUDIT_LOGS (HANYA ADMIN BOLEH MEMBACA; INSERT MELALUI BACKEND SERVER)
-- ============================================================================
DROP POLICY IF EXISTS audit_logs_admin_select ON public.audit_logs;
CREATE POLICY audit_logs_admin_select ON public.audit_logs
  FOR SELECT USING (public.sipsi_current_role() = 'admin');

