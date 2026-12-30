-- ============================================================================
-- SIPSI ABSENSI — MIGRATION 002: ROW LEVEL SECURITY (RLS) & ACCESS HELPERS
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
