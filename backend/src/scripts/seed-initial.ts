import { getSupabaseAdmin } from "../config/supabase.js";
import { getIndonesianDayName } from "../utils/date.js";

async function ensureAuthUser(params: {
  email: string;
  password: string;
  fullName: string;
  role: "admin" | "guru" | "siswa";
  phone?: string;
  address?: string;
}): Promise<string> {
  const supabase = getSupabaseAdmin();
  const normalizedEmail = params.email.trim().toLowerCase();

  // Cari di profiles terlebih dahulu
  const { data: existingProfile } = await supabase
    .from("profiles")
    .select("id")
    .eq("email", normalizedEmail)
    .maybeSingle();

  let userId = existingProfile?.id as string | undefined;

  if (!userId) {
    // Cek di auth.users lewat listUsers bila sudah ada di Auth tapi belum di profiles
    const { data: authList } = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 200,
    });
    const foundAuth = authList?.users.find(
      (u) => u.email?.toLowerCase() === normalizedEmail,
    );

    if (foundAuth) {
      userId = foundAuth.id;
    } else {
      const { data: created, error: createErr } =
        await supabase.auth.admin.createUser({
          email: normalizedEmail,
          password: params.password,
          email_confirm: true,
          user_metadata: { full_name: params.fullName },
        });
      if (createErr || !created.user) {
        throw new Error(
          `Gagal membuat user Auth ${normalizedEmail}: ${createErr?.message ?? "unknown"}`,
        );
      }
      userId = created.user.id;
    }
  }

  const { error: upsertProfErr } = await supabase.from("profiles").upsert({
    id: userId,
    email: normalizedEmail,
    full_name: params.fullName,
    role: params.role,
    phone: params.phone ?? "",
    address: params.address ?? "Kota Bandung, Jawa Barat",
    is_active: true,
  });

  if (upsertProfErr) throw upsertProfErr;
  return userId;
}

async function main() {
  const supabase = getSupabaseAdmin();
  console.log("=== SEED INITIAL DATA SIPSI KE SUPABASE LIVE ===");

  // 1. Akun Admin
  await ensureAuthUser({
    email: "admin@sipsi.sch.id",
    password: "Password123",
    fullName: "Drs. Hendra Wijaya",
    role: "admin",
    phone: "+62 811-2200-1000",
    address: "Jl. Pendidikan No. 1, Bandung",
  });
  console.log("[OK] Admin siap: admin@sipsi.sch.id");

  // 2. Akun Guru
  const guruProfileId = await ensureAuthUser({
    email: "guru@sipsi.sch.id",
    password: "Password123",
    fullName: "Siti Rahmawati, S.Pd.",
    role: "guru",
    phone: "+62 812-8845-2109",
    address: "Jl. Pendidikan No. 45, Kota Bandung, Jawa Barat",
  });

  const { data: teacherRow, error: teacherErr } = await supabase
    .from("teachers")
    .upsert(
      {
        profile_id: guruProfileId,
        nip: "19860921 201101 2 011",
        nuptk: "2253 7646 6521 0042",
        title: "Guru Matematika & Wali Kelas XI IPA 1",
        department: "Rumpun MIPA",
        bio: "Pengampu Matematika Wajib dan Matematika Peminatan jenjang X–XII SMA SIPSI.",
        join_year: 2018,
        status: "aktif",
      },
      { onConflict: "profile_id" },
    )
    .select("id")
    .single();
  if (teacherErr) throw teacherErr;
  const teacherId = teacherRow.id as string;
  console.log("[OK] Guru siap: guru@sipsi.sch.id");

  // 3. Data Master Kelas (4 rombel)
  const classSeeds = [
    { code: "X-IPA-1", name: "X IPA 1", grade: "X", major: "MIPA", room: "Ruang A-101", homeroom_teacher_id: null },
    { code: "XI-IPA-1", name: "XI IPA 1", grade: "XI", major: "MIPA", room: "Ruang B-203", homeroom_teacher_id: teacherId },
    { code: "XII-IPA-1", name: "XII IPA 1", grade: "XII", major: "MIPA", room: "Ruang C-301", homeroom_teacher_id: null },
    { code: "XII-IPA-2", name: "XII IPA 2", grade: "XII", major: "MIPA", room: "Ruang C-302", homeroom_teacher_id: null },
  ];

  const { data: classes, error: classErr } = await supabase
    .from("classes")
    .upsert(classSeeds, { onConflict: "code" })
    .select("id, code, name, room");
  if (classErr) throw classErr;
  const classByCode = new Map(
    (classes ?? []).map((c) => [c.code as string, c]),
  );
  console.log(`[OK] ${classes?.length ?? 0} kelas siap.`);

  // 4. Data Master Mata Pelajaran (2 mapel)
  const subjectSeeds = [
    {
      code: "MAT-W",
      name: "Matematika Wajib",
      category: "Wajib",
      hours_per_week: 12,
      kkm: 75,
      semester: "Ganjil 2026/2027",
      description:
        "Materi inti aljabar, fungsi, trigonometri, statistika, dan peluang untuk kelas X–XII.",
    },
    {
      code: "MAT-P",
      name: "Matematika Peminatan",
      category: "Peminatan",
      hours_per_week: 8,
      kkm: 78,
      semester: "Ganjil 2026/2027",
      description:
        "Pendalaman kalkulus diferensial, limit fungsi trigonometri, vektor, dan distribusi normal.",
    },
  ];

  const { data: subjects, error: subjErr } = await supabase
    .from("subjects")
    .upsert(subjectSeeds, { onConflict: "code" })
    .select("id, code, name");
  if (subjErr) throw subjErr;
  const subjectByCode = new Map(
    (subjects ?? []).map((s) => [s.code as string, s]),
  );
  console.log(`[OK] ${subjects?.length ?? 0} mata pelajaran siap.`);

  // 5. Penugasan Guru (teacher_assignments)
  const assignmentPairs: { classCode: string; subjectCode: string }[] = [
    { classCode: "X-IPA-1", subjectCode: "MAT-W" },
    { classCode: "XI-IPA-1", subjectCode: "MAT-W" },
    { classCode: "XII-IPA-1", subjectCode: "MAT-W" },
    { classCode: "XII-IPA-1", subjectCode: "MAT-P" },
    { classCode: "XII-IPA-2", subjectCode: "MAT-P" },
  ];

  const assignmentRows = assignmentPairs.map((pair) => ({
    teacher_id: teacherId,
    class_id: classByCode.get(pair.classCode)!.id as string,
    subject_id: subjectByCode.get(pair.subjectCode)!.id as string,
    academic_year: "2026/2027",
    is_active: true,
  }));

  const { data: assignments, error: assignErr } = await supabase
    .from("teacher_assignments")
    .upsert(assignmentRows, {
      onConflict: "teacher_id,class_id,subject_id,academic_year",
    })
    .select("id, class_id, subject_id");
  if (assignErr) throw assignErr;
  console.log(`[OK] ${assignments?.length ?? 0} penugasan guru siap.`);

  // 6. Jadwal Mengajar (Senin–Jumat + pastikan hari ini bila Sabtu juga ada jadwal)
  const { count: existingScheduleCount } = await supabase
    .from("schedules")
    .select("id", { count: "exact", head: true })
    .eq("teacher_id", teacherId);

  if ((existingScheduleCount ?? 0) === 0) {
    const findAssignmentId = (classCode: string, subjectCode: string) => {
      const cId = classByCode.get(classCode)!.id;
      const sId = subjectByCode.get(subjectCode)!.id;
      return assignments?.find(
        (a) => a.class_id === cId && a.subject_id === sId,
      )?.id;
    };

    const scheduleSeeds = [
      { dayOrder: 1, day: "Senin", start: "07:30:00", end: "09:00:00", classCode: "X-IPA-1", subjectCode: "MAT-W" },
      { dayOrder: 1, day: "Senin", start: "09:30:00", end: "11:00:00", classCode: "XI-IPA-1", subjectCode: "MAT-W" },
      { dayOrder: 1, day: "Senin", start: "13:00:00", end: "14:30:00", classCode: "XII-IPA-2", subjectCode: "MAT-P" },
      { dayOrder: 2, day: "Selasa", start: "07:30:00", end: "09:00:00", classCode: "XII-IPA-1", subjectCode: "MAT-W" },
      { dayOrder: 2, day: "Selasa", start: "10:15:00", end: "11:45:00", classCode: "XII-IPA-1", subjectCode: "MAT-P" },
      { dayOrder: 3, day: "Rabu", start: "08:15:00", end: "09:45:00", classCode: "X-IPA-1", subjectCode: "MAT-W" },
      { dayOrder: 3, day: "Rabu", start: "10:15:00", end: "11:45:00", classCode: "XII-IPA-2", subjectCode: "MAT-P" },
      { dayOrder: 4, day: "Kamis", start: "07:30:00", end: "09:00:00", classCode: "XI-IPA-1", subjectCode: "MAT-W" },
      { dayOrder: 4, day: "Kamis", start: "13:00:00", end: "14:30:00", classCode: "XII-IPA-1", subjectCode: "MAT-W" },
      { dayOrder: 5, day: "Jumat", start: "07:30:00", end: "09:00:00", classCode: "XII-IPA-1", subjectCode: "MAT-P" },
      { dayOrder: 5, day: "Jumat", start: "09:30:00", end: "11:00:00", classCode: "XII-IPA-2", subjectCode: "MAT-P" },
      { dayOrder: 6, day: "Sabtu", start: "08:00:00", end: "09:30:00", classCode: "X-IPA-1", subjectCode: "MAT-W" },
    ];

    const todayName = getIndonesianDayName();
    console.log(`[INFO] Hari sistem saat ini: ${todayName}`);

    const { error: schedErr } = await supabase.from("schedules").insert(
      scheduleSeeds.map((sc) => ({
        assignment_id: findAssignmentId(sc.classCode, sc.subjectCode),
        teacher_id: teacherId,
        class_id: classByCode.get(sc.classCode)!.id,
        subject_id: subjectByCode.get(sc.subjectCode)!.id,
        day_of_week: sc.dayOrder,
        day_name: sc.day,
        start_time: sc.start,
        end_time: sc.end,
        room: classByCode.get(sc.classCode)!.room,
        is_active: true,
      })),
    );
    if (schedErr) throw schedErr;
    console.log(`[OK] ${scheduleSeeds.length} jadwal mengajar dibuat.`);
  } else {
    console.log(`[SKIP] Jadwal mengajar sudah ada (${existingScheduleCount} baris).`);
  }

  // 7. Data Siswa Contoh (8 siswa lintas 4 kelas)
  const studentSeeds = [
    { email: "alya@siswa.sipsi.sch.id", name: "Alya Putri Ramadhani", nis: "24101001", nisn: "0091234501", gender: "P", classCode: "X-IPA-1", parent: "Budi Santoso", parentPhone: "0812-9001-1001" },
    { email: "bagas@siswa.sipsi.sch.id", name: "Bagas Pratama Nugroho", nis: "24101002", nisn: "0091234502", gender: "L", classCode: "X-IPA-1", parent: "Heri Nugroho", parentPhone: "0812-9001-1002" },
    { email: "fajar@siswa.sipsi.sch.id", name: "Fajar Kurniawan", nis: "23111001", nisn: "0082234601", gender: "L", classCode: "XI-IPA-1", parent: "Taufik Kurniawan", parentPhone: "0813-9101-2001" },
    { email: "gita@siswa.sipsi.sch.id", name: "Gita Nirmala Putri", nis: "23111002", nisn: "0082234602", gender: "P", classCode: "XI-IPA-1", parent: "Rudi Hartono", parentPhone: "0813-9101-2002" },
    { email: "jihan@siswa.sipsi.sch.id", name: "Jihan Aulia Zahra", nis: "22121001", nisn: "0073234701", gender: "P", classCode: "XII-IPA-1", parent: "Hendro Purnomo", parentPhone: "0815-9201-3001" },
    { email: "kevin@siswa.sipsi.sch.id", name: "Kevin Mahendra Putra", nis: "22121002", nisn: "0073234702", gender: "L", classCode: "XII-IPA-1", parent: "Yudi Mahendra", parentPhone: "0815-9201-3002" },
    { email: "nadia@siswa.sipsi.sch.id", name: "Nadia Kusuma Wardhani", nis: "22122001", nisn: "0073234801", gender: "P", classCode: "XII-IPA-2", parent: "Eko Wardhani", parentPhone: "0817-9301-4001" },
    { email: "okta@siswa.sipsi.sch.id", name: "Oktavianus Dwi Putra", nis: "22122002", nisn: "0073234802", gender: "L", classCode: "XII-IPA-2", parent: "Yohanes Susanto", parentPhone: "0817-9301-4002" },
  ];

  for (const st of studentSeeds) {
    const profileId = await ensureAuthUser({
      email: st.email,
      password: "Password123",
      fullName: st.name,
      role: "siswa",
      phone: "0812-3456-7890",
    });

    const clsId = classByCode.get(st.classCode)!.id as string;
    const { data: studentRow, error: stErr } = await supabase
      .from("students")
      .upsert(
        {
          profile_id: profileId,
          class_id: clsId,
          nis: st.nis,
          nisn: st.nisn,
          gender: st.gender,
          parent_name: st.parent,
          parent_phone: st.parentPhone,
          mobile_account_status: "aktif",
          face_enrollment_status: "belum_daftar",
          is_active: true,
        },
        { onConflict: "profile_id" },
      )
      .select("id")
      .single();
    if (stErr) throw stErr;

    await supabase.from("class_enrollments").upsert(
      {
        student_id: studentRow.id,
        class_id: clsId,
        academic_year: "2026/2027",
        is_active: true,
      },
      { onConflict: "student_id,class_id,academic_year" },
    );

    // Seed notifikasi awal sekolah secara idempoten (hanya jika belum ada)
    const { count: notifCount } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_profile_id", profileId);

    if ((notifCount ?? 0) === 0) {
      await supabase.from("notifications").insert([
        {
          recipient_profile_id: profileId,
          title: "Selamat Datang di SIPSI Student",
          message:
            "Akun siswa Anda sudah aktif. Pastikan layanan lokasi (GPS) aktif saat melakukan presensi di lingkungan sekolah.",
          category: "sistem",
          link_to: "/attendance",
          is_read: false,
        },
        {
          recipient_profile_id: profileId,
          title: "Jadwal Pelajaran Semester Ganjil 2026/2027",
          message:
            "Jadwal pelajaran kelas Anda sudah tersedia pada menu Jadwal. Cek jam mulai dan ruangan setiap hari sebelum pelajaran dimulai.",
          category: "jadwal",
          link_to: "/schedule",
          is_read: false,
        },
      ]);
    }
  }

  console.log(`[OK] ${studentSeeds.length} akun siswa & penempatan kelas siap.`);
  console.log("\n=== SEED SELESAI ===");
  console.log("Akun uji LIVE Supabase (password: Password123):");
  console.log("  Admin : admin@sipsi.sch.id");
  console.log("  Guru  : guru@sipsi.sch.id");
  console.log("  Siswa : alya@siswa.sipsi.sch.id");
}

main().catch((err) => {
  console.error("Seed gagal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
