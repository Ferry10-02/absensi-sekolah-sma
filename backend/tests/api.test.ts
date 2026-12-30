import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { setSupabaseClientsForTesting } from "../src/config/supabase.js";
import { invalidateSiswaDashboardCache } from "../src/services/siswa.service.js";
import { getLocalIsoDate } from "../src/utils/date.js";
import {
  createMockSupabase,
  type MockAuthUser,
  type MockDbTables,
} from "./mock-supabase.js";

const IDS = {
  adminProfile: "11111111-1111-4111-8111-111111111111",
  guru1Profile: "22222222-2222-4222-8222-222222222221",
  guru2Profile: "22222222-2222-4222-8222-222222222222",
  siswa1Profile: "33333333-3333-4333-8333-333333333331",
  siswa2Profile: "33333333-3333-4333-8333-333333333332",
  guru1: "44444444-4444-4444-8444-444444444441",
  guru2: "44444444-4444-4444-8444-444444444442",
  class1: "55555555-5555-4555-8555-555555555551",
  class2: "55555555-5555-4555-8555-555555555552",
  subject1: "66666666-6666-4666-8666-666666666661",
  subject2: "66666666-6666-4666-8666-666666666662",
  student1: "77777777-7777-4777-8777-777777777771",
  student2: "77777777-7777-4777-8777-777777777772",
  schedule1: "88888888-8888-4888-8888-888888888881",
};

const TOKENS = {
  admin: "jwt-admin-valid",
  guru1: "jwt-guru1-valid",
  guru2: "jwt-guru2-valid",
  siswa1: "jwt-siswa1-valid",
  siswa2: "jwt-siswa2-valid",
};

function createTestFixture(): { db: MockDbTables; authUsers: MockAuthUser[] } {
  const now = new Date().toISOString();
  const db: MockDbTables = {
    profiles: [
      {
        id: IDS.adminProfile,
        email: "admin@sipsi.sch.id",
        full_name: "Drs. Hendra Wijaya",
        role: "admin",
        phone: "0811111111",
        address: "Bandung",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.guru1Profile,
        email: "guru@sipsi.sch.id",
        full_name: "Siti Rahmawati, S.Pd.",
        role: "guru",
        phone: "0812222222",
        address: "Bandung",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.guru2Profile,
        email: "guru2@sipsi.sch.id",
        full_name: "Ahmad Fauzi, M.Pd.",
        role: "guru",
        phone: "0812333333",
        address: "Bandung",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.siswa1Profile,
        email: "alya@siswa.sipsi.sch.id",
        full_name: "Alya Putri Ramadhani",
        role: "siswa",
        phone: "0813444444",
        address: "Bandung",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.siswa2Profile,
        email: "bagas@siswa.sipsi.sch.id",
        full_name: "Bagas Pratama",
        role: "siswa",
        phone: "0813555555",
        address: "Bandung",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    teachers: [
      {
        id: IDS.guru1,
        profile_id: IDS.guru1Profile,
        nip: "198609212011012011",
        nuptk: "2253764665210042",
        title: "Guru Matematika",
        department: "MIPA",
        bio: "Pengampu Matematika",
        join_year: 2018,
        session_reminder_enabled: true,
        email_digest_enabled: true,
        status: "aktif",
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.guru2,
        profile_id: IDS.guru2Profile,
        nip: "198501012010011002",
        nuptk: "1122334455667788",
        title: "Guru Fisika",
        department: "MIPA",
        bio: "Pengampu Fisika",
        join_year: 2016,
        session_reminder_enabled: true,
        email_digest_enabled: false,
        status: "aktif",
        created_at: now,
        updated_at: now,
      },
    ],
    classes: [
      {
        id: IDS.class1,
        code: "X-IPA-1",
        name: "X IPA 1",
        grade: "X",
        major: "MIPA",
        room: "Ruang A-101",
        academic_year: "2026/2027",
        homeroom_teacher_id: IDS.guru1,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.class2,
        code: "XI-IPS-1",
        name: "XI IPS 1",
        grade: "XI",
        major: "IPS",
        room: "Ruang B-201",
        academic_year: "2026/2027",
        homeroom_teacher_id: IDS.guru2,
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    subjects: [
      {
        id: IDS.subject1,
        code: "MAT-W",
        name: "Matematika Wajib",
        category: "Wajib",
        hours_per_week: 4,
        kkm: 75,
        semester: "Ganjil 2026/2027",
        description: "Matematika Wajib",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.subject2,
        code: "FIS-P",
        name: "Fisika",
        category: "Peminatan",
        hours_per_week: 4,
        kkm: 75,
        semester: "Ganjil 2026/2027",
        description: "Fisika",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    teacher_assignments: [
      {
        id: "99999999-9999-4999-8999-999999999991",
        teacher_id: IDS.guru1,
        class_id: IDS.class1,
        subject_id: IDS.subject1,
        academic_year: "2026/2027",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: "99999999-9999-4999-8999-999999999992",
        teacher_id: IDS.guru2,
        class_id: IDS.class2,
        subject_id: IDS.subject2,
        academic_year: "2026/2027",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    schedules: [
      {
        id: IDS.schedule1,
        assignment_id: "99999999-9999-4999-8999-999999999991",
        teacher_id: IDS.guru1,
        class_id: IDS.class1,
        subject_id: IDS.subject1,
        day_of_week: 1,
        day_name: "Senin",
        start_time: "07:30:00",
        end_time: "09:00:00",
        room: "Ruang A-101",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    students: [
      {
        id: IDS.student1,
        profile_id: IDS.siswa1Profile,
        class_id: IDS.class1,
        nis: "24101001",
        nisn: "0091234501",
        gender: "P",
        parent_name: "Budi Santoso",
        parent_phone: "0812000001",
        mobile_account_status: "aktif",
        face_enrollment_status: "terdaftar",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
      {
        id: IDS.student2,
        profile_id: IDS.siswa2Profile,
        class_id: IDS.class1,
        nis: "24101002",
        nisn: "0091234502",
        gender: "L",
        parent_name: "Heri Nugroho",
        parent_phone: "0812000002",
        mobile_account_status: "aktif",
        face_enrollment_status: "terdaftar",
        is_active: true,
        created_at: now,
        updated_at: now,
      },
    ],
    attendance_sessions: [],
    attendance_records: [],
    notifications: [],
    audit_logs: [],
  };

  const authUsers: MockAuthUser[] = [
    {
      id: IDS.adminProfile,
      email: "admin@sipsi.sch.id",
      password: "Password123",
      token: TOKENS.admin,
    },
    {
      id: IDS.guru1Profile,
      email: "guru@sipsi.sch.id",
      password: "Password123",
      token: TOKENS.guru1,
    },
    {
      id: IDS.guru2Profile,
      email: "guru2@sipsi.sch.id",
      password: "Password123",
      token: TOKENS.guru2,
    },
    {
      id: IDS.siswa1Profile,
      email: "alya@siswa.sipsi.sch.id",
      password: "Password123",
      token: TOKENS.siswa1,
    },
    {
      id: IDS.siswa2Profile,
      email: "bagas@siswa.sipsi.sch.id",
      password: "Password123",
      token: TOKENS.siswa2,
    },
  ];

  return { db, authUsers };
}

describe("SIPSI Backend Express API — Auth, RBAC, Sesi Absensi, Laporan & Mobile Siswa", () => {
  const app = createApp();
  let fixture: { db: MockDbTables; authUsers: MockAuthUser[] };

  beforeEach(() => {
    invalidateSiswaDashboardCache();
    fixture = createTestFixture();
    const mock = createMockSupabase(fixture.db, fixture.authUsers);
    setSupabaseClientsForTesting(mock);
  });

  it("GET /api/health mengembalikan status ok tanpa membocorkan secret", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("ok");
    expect(JSON.stringify(res.body)).not.toContain("SERVICE_ROLE");
  });

  it("Autentikasi Admin, Guru, dan Siswa berhasil (Cookie HttpOnly + Bearer Token) dan tolak kredensial salah", async () => {
    const badRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "guru@sipsi.sch.id", password: "salahpassword" });
    expect(badRes.status).toBe(401);

    const loginGuru = await request(app)
      .post("/api/auth/login")
      .send({ email: "guru@sipsi.sch.id", password: "Password123" });
    expect(loginGuru.status).toBe(200);
    expect(loginGuru.body.data.user.role).toBe("guru");
    expect(loginGuru.body.data.accessToken).toBe(TOKENS.guru1);
    expect(loginGuru.headers["set-cookie"]).toBeDefined();

    // Uji /api/auth/me menggunakan Bearer Token (gaya Mobile Flutter)
    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${TOKENS.guru1}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.role).toBe("guru");
    expect(meRes.body.data.teacherId).toBe(IDS.guru1);

    // Uji /api/auth/me untuk Siswa
    const meSiswa = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`);
    expect(meSiswa.status).toBe(200);
    expect(meSiswa.body.data.role).toBe("siswa");
    expect(meSiswa.body.data.studentId).toBe(IDS.student1);

    // Tolak tanpa token
    const noAuth = await request(app).get("/api/auth/me");
    expect(noAuth.status).toBe(401);
  });

  it("Pembatasan akses API berbasis role (RBAC) bekerja ketat", async () => {
    // Guru tidak boleh akses Admin API
    const guruToAdmin = await request(app)
      .get("/api/admin/teachers")
      .set("Authorization", `Bearer ${TOKENS.guru1}`);
    expect(guruToAdmin.status).toBe(403);

    // Siswa tidak boleh akses Guru API maupun Admin API
    const siswaToGuru = await request(app)
      .get("/api/guru/sessions")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`);
    expect(siswaToGuru.status).toBe(403);

    const siswaToAdmin = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`);
    expect(siswaToAdmin.status).toBe(403);

    // Admin tidak boleh mengakses endpoint khusus Guru / Siswa
    const adminToGuru = await request(app)
      .get("/api/guru/sessions")
      .set("Authorization", `Bearer ${TOKENS.admin}`);
    expect(adminToGuru.status).toBe(403);

    // Admin boleh mengakses Admin API
    const adminTeachers = await request(app)
      .get("/api/admin/teachers")
      .set("Authorization", `Bearer ${TOKENS.admin}`);
    expect(adminTeachers.status).toBe(200);
    expect(adminTeachers.body.data.length).toBe(2);

    const adminDashboard = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${TOKENS.admin}`);
    expect(adminDashboard.status).toBe(200);
    expect(adminDashboard.body.data.summary.totalSiswa).toBe(2);
    expect(adminDashboard.body.data.summary.totalGuru).toBe(2);
  });

  it("Admin dapat CRUD data guru (POST, PUT, DELETE)", async () => {
    const createRes = await request(app)
      .post("/api/admin/teachers")
      .set("Authorization", `Bearer ${TOKENS.admin}`)
      .send({
        email: "guru.baru@sipsi.sch.id",
        password: "Password123",
        fullName: "Dewi Lestari, S.Pd.",
        nip: "199002022015012009",
        title: "Guru Kimia",
        department: "MIPA",
      });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.data.id as string;

    const updateRes = await request(app)
      .put(`/api/admin/teachers/${createdId}`)
      .set("Authorization", `Bearer ${TOKENS.admin}`)
      .send({ title: "Guru Kimia Senior" });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.title).toBe("Guru Kimia Senior");

    const delRes = await request(app)
      .delete(`/api/admin/teachers/${createdId}`)
      .set("Authorization", `Bearer ${TOKENS.admin}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.mode).toBe("deleted");
  });

  it("Alur lengkap Sesi Absensi Guru: validasi penugasan, cegah sesi ganda, kepemilikan sesi, start, simpan presensi, akhiri & kunci sesi", async () => {
    const today = getLocalIsoDate();

    // 1. Tolak guru1 membuka sesi pada class2 milik guru2
    const forbiddenSession = await request(app)
      .post("/api/guru/sessions")
      .set("Authorization", `Bearer ${TOKENS.guru1}`)
      .send({
        classId: IDS.class2,
        subjectId: IDS.subject2,
        date: today,
        startTime: "07:30",
        endTime: "09:00",
        durationMinutes: 90,
        radiusMeters: 100,
      });
    expect(forbiddenSession.status).toBe(403);

    // 2. Guru1 membuat sesi pada class1 & subject1 yang ditugaskan
    const created = await request(app)
      .post("/api/guru/sessions")
      .set("Authorization", `Bearer ${TOKENS.guru1}`)
      .send({
        scheduleId: IDS.schedule1,
        classId: IDS.class1,
        subjectId: IDS.subject1,
        date: today,
        startTime: "07:30",
        endTime: "09:00",
        room: "Ruang A-101",
        durationMinutes: 90,
        radiusMeters: 100,
        notes: "Bab Fungsi Kuadrat",
      });
    expect(created.status).toBe(201);
    const sessionId = created.body.data.id as string;
    expect(created.body.data.status).toBe("belum_dimulai");
    expect(created.body.data.stats.totalStudents).toBe(2);

    // 3. Cegah sesi ganda untuk jadwal & tanggal sama
    const duplicate = await request(app)
      .post("/api/guru/sessions")
      .set("Authorization", `Bearer ${TOKENS.guru1}`)
      .send({
        scheduleId: IDS.schedule1,
        classId: IDS.class1,
        subjectId: IDS.subject1,
        date: today,
        startTime: "07:30",
        endTime: "09:00",
        durationMinutes: 90,
        radiusMeters: 100,
      });
    expect(duplicate.status).toBe(409);

    // 4. Guru2 dilarang melihat atau memulai sesi milik Guru1
    const stealDetail = await request(app)
      .get(`/api/guru/sessions/${sessionId}`)
      .set("Authorization", `Bearer ${TOKENS.guru2}`);
    expect(stealDetail.status).toBe(403);

    // 5. Tolak simpan presensi saat sesi masih belum_dimulai
    const prematureSave = await request(app)
      .put(`/api/guru/sessions/${sessionId}/attendance`)
      .set("Authorization", `Bearer ${TOKENS.guru1}`)
      .send({
        records: [{ studentId: IDS.student1, status: "hadir", notes: "" }],
      });
    expect(prematureSave.status).toBe(400);

    // 6. Mulai sesi -> berlangsung
    const started = await request(app)
      .patch(`/api/guru/sessions/${sessionId}/start`)
      .set("Authorization", `Bearer ${TOKENS.guru1}`);
    expect(started.status).toBe(200);
    expect(started.body.data.status).toBe("berlangsung");

    // 7. Siswa1 melakukan check-in dari luar radius sekolah -> 400
    const farCheckIn = await request(app)
      .post("/api/siswa/attendance/check-in")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`)
      .send({
        sessionId,
        latitude: -6.2,
        longitude: 106.8,
        accuracyMeters: 12,
        faceVerified: true,
      });
    expect(farCheckIn.status).toBe(400);

    // 8. Siswa1 check-in dari dalam radius sekolah -> 201
    const okCheckIn = await request(app)
      .post("/api/siswa/attendance/check-in")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`)
      .send({
        sessionId,
        latitude: -5.9707907,
        longitude: 106.093545,
        accuracyMeters: 10,
        faceVerified: true,
        faceConfidence: 0.96,
      });
    expect(okCheckIn.status).toBe(201);

    // 9. Siswa1 mencoba check-in kedua kali pada sesi yang sama -> 409 (anti presensi ganda)
    const doubleCheckIn = await request(app)
      .post("/api/siswa/attendance/check-in")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`)
      .send({
        sessionId,
        latitude: -5.9707907,
        longitude: 106.093545,
      });
    expect(doubleCheckIn.status).toBe(409);

    // 10. Guru1 menyimpan presensi siswa (siswa1 hadir, siswa2 izin)
    const saved = await request(app)
      .put(`/api/guru/sessions/${sessionId}/attendance`)
      .set("Authorization", `Bearer ${TOKENS.guru1}`)
      .send({
        records: [
          { studentId: IDS.student1, status: "hadir", notes: "Hadir tepat waktu" },
          { studentId: IDS.student2, status: "izin", notes: "Izin acara keluarga" },
        ],
      });
    expect(saved.status).toBe(200);
    expect(saved.body.data.stats.hadir).toBe(1);
    expect(saved.body.data.stats.izin).toBe(1);

    // 11. Cek GET /api/guru/sessions/:id/students
    const studentsRes = await request(app)
      .get(`/api/guru/sessions/${sessionId}/students`)
      .set("Authorization", `Bearer ${TOKENS.guru1}`);
    expect(studentsRes.status).toBe(200);
    expect(studentsRes.body.data.length).toBe(2);

    // 12. Akhiri sesi -> selesai & terkunci
    const finished = await request(app)
      .patch(`/api/guru/sessions/${sessionId}/finish`)
      .set("Authorization", `Bearer ${TOKENS.guru1}`);
    expect(finished.status).toBe(200);
    expect(finished.body.data.status).toBe("selesai");

    // 13. Cegah perubahan presensi setelah sesi selesai
    const editAfterFinish = await request(app)
      .put(`/api/guru/sessions/${sessionId}/attendance`)
      .set("Authorization", `Bearer ${TOKENS.guru1}`)
      .send({
        records: [
          { studentId: IDS.student2, status: "tidak_hadir", notes: "Ubah paksa" },
        ],
      });
    expect(editAfterFinish.status).toBe(409);

    // 14. Verifikasi laporan daily, monthly, summary & rekap guru sinkron
    const [dailyRes, monthlyRes, summaryRes, recapRes] = await Promise.all([
      request(app)
        .get(`/api/guru/reports/daily?date=${today}`)
        .set("Authorization", `Bearer ${TOKENS.guru1}`),
      request(app)
        .get(`/api/guru/reports/monthly?month=${today.slice(0, 7)}`)
        .set("Authorization", `Bearer ${TOKENS.guru1}`),
      request(app)
        .get("/api/guru/reports/summary?period=bulanan")
        .set("Authorization", `Bearer ${TOKENS.guru1}`),
      request(app)
        .get("/api/guru/attendance")
        .set("Authorization", `Bearer ${TOKENS.guru1}`),
    ]);

    expect(dailyRes.status).toBe(200);
    expect(dailyRes.body.data.totalSessions).toBe(1);
    expect(dailyRes.body.data.totals.hadir).toBe(1);
    expect(dailyRes.body.data.totals.izin).toBe(1);
    expect(monthlyRes.status).toBe(200);
    expect(summaryRes.status).toBe(200);
    expect(recapRes.status).toBe(200);
    expect(recapRes.body.data.length).toBe(2);
  });

  it("API Mobile Siswa (SIPSI Student): refresh token, dashboard, jadwal, statistik, filter riwayat, notifikasi & isolasi lintas siswa", async () => {
    const today = getLocalIsoDate();

    // 1. Refresh token valid & tidak valid
    const badRefresh = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: "refresh-token-salah-12345" });
    expect(badRefresh.status).toBe(401);

    const okRefresh = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: `refresh-${TOKENS.siswa1}` });
    expect(okRefresh.status).toBe(200);
    expect(okRefresh.body.data.user.role).toBe("siswa");
    expect(okRefresh.body.data.accessToken).toBe(TOKENS.siswa1);

    // 2. Guru & Admin ditolak mengakses endpoint /api/siswa/*
    const guruToSiswa = await request(app)
      .get("/api/siswa/dashboard")
      .set("Authorization", `Bearer ${TOKENS.guru1}`);
    expect(guruToSiswa.status).toBe(403);

    const adminToSiswa = await request(app)
      .get("/api/siswa/schedules")
      .set("Authorization", `Bearer ${TOKENS.admin}`);
    expect(adminToSiswa.status).toBe(403);

    // 3. Buat & mulai sesi absensi oleh guru1 -> otomatis kirim notifikasi ke siswa1 & siswa2
    const created = await request(app)
      .post("/api/guru/sessions")
      .set("Authorization", `Bearer ${TOKENS.guru1}`)
      .send({
        scheduleId: IDS.schedule1,
        classId: IDS.class1,
        subjectId: IDS.subject1,
        date: today,
        startTime: "07:30",
        endTime: "09:00",
        room: "Ruang A-101",
        durationMinutes: 90,
        radiusMeters: 100,
      });
    const sessionId = created.body.data.id as string;

    await request(app)
      .patch(`/api/guru/sessions/${sessionId}/start`)
      .set("Authorization", `Bearer ${TOKENS.guru1}`);

    // 4. Siswa1 check-in valid
    const checkIn = await request(app)
      .post("/api/siswa/attendance/check-in")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`)
      .send({
        sessionId,
        latitude: -5.9707907,
        longitude: 106.093545,
        accuracyMeters: 8,
      });
    expect(checkIn.status).toBe(201);

    // 5. Cek Dashboard, Schedules, History (terfilter), Statistics, dan Notifications siswa1
    const [dashRes, schedRes, histRes, statRes, notifRes] = await Promise.all([
      request(app)
        .get("/api/siswa/dashboard")
        .set("Authorization", `Bearer ${TOKENS.siswa1}`),
      request(app)
        .get("/api/siswa/schedules?day=Senin")
        .set("Authorization", `Bearer ${TOKENS.siswa1}`),
      request(app)
        .get("/api/siswa/attendance/history?period=harian")
        .set("Authorization", `Bearer ${TOKENS.siswa1}`),
      request(app)
        .get("/api/siswa/statistics")
        .set("Authorization", `Bearer ${TOKENS.siswa1}`),
      request(app)
        .get("/api/siswa/notifications")
        .set("Authorization", `Bearer ${TOKENS.siswa1}`),
    ]);

    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.student.nis).toBe("24101001");
    expect(dashRes.body.data.student.academicYear).toBe("2026/2027");
    expect(dashRes.body.data.summary.totalRecords).toBe(1);
    expect(dashRes.body.data.unreadNotifications).toBeGreaterThanOrEqual(1);

    expect(schedRes.status).toBe(200);
    expect(schedRes.body.data.schedules.length).toBe(1);
    expect(schedRes.body.data.schedules[0].teacherName).toBe("Siti Rahmawati, S.Pd.");

    expect(histRes.status).toBe(200);
    expect(histRes.body.data.length).toBe(1);
    expect(histRes.body.data[0].teacherName).toBe("Siti Rahmawati, S.Pd.");

    expect(statRes.status).toBe(200);
    expect(statRes.body.data.totalRecords).toBe(1);
    expect(statRes.body.data.attendancePercentage).toBe(100);
    expect(statRes.body.data.monthly.length).toBe(1);

    expect(notifRes.status).toBe(200);
    const siswa1NotifId = notifRes.body.data.items[0].id as string;

    // 6. Isolasi lintas siswa: siswa2 TIDAK BOLEH menandai notifikasi milik siswa1
    const crossRead = await request(app)
      .patch(`/api/siswa/notifications/${siswa1NotifId}/read`)
      .set("Authorization", `Bearer ${TOKENS.siswa2}`);
    expect(crossRead.status).toBe(404);

    // Siswa2 juga hanya melihat statistik dirinya sendiri (belum check-in -> tidak_hadir, bukan hadir milik siswa1)
    const siswa2Stat = await request(app)
      .get("/api/siswa/statistics")
      .set("Authorization", `Bearer ${TOKENS.siswa2}`);
    expect(siswa2Stat.status).toBe(200);
    expect(siswa2Stat.body.data.hadir).toBe(0);
    expect(siswa2Stat.body.data.terlambat).toBe(0);

    // 7. Siswa1 menandai notifikasinya sendiri sudah dibaca
    const markRead = await request(app)
      .patch(`/api/siswa/notifications/${siswa1NotifId}/read`)
      .set("Authorization", `Bearer ${TOKENS.siswa1}`);
    expect(markRead.status).toBe(200);
    expect(markRead.body.data.isRead).toBe(true);

    // 8. Update profil siswa: field yang diizinkan berhasil, field administratif (role/nis/classId) ditolak 400
    const badPatch = await request(app)
      .patch("/api/siswa/profile")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`)
      .send({ role: "admin", nis: "99999999" });
    expect(badPatch.status).toBe(400);

    const okPatch = await request(app)
      .patch("/api/siswa/profile")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`)
      .send({ phone: "081399998888", address: "Jl. Merdeka No. 10, Bandung" });
    expect(okPatch.status).toBe(200);
    expect(okPatch.body.data.phone).toBe("081399998888");
    expect(okPatch.body.data.nis).toBe("24101001");

    // 9. Akhiri sesi -> siswa2 mencoba check-in pada sesi sudah selesai -> 400
    await request(app)
      .patch(`/api/guru/sessions/${sessionId}/finish`)
      .set("Authorization", `Bearer ${TOKENS.guru1}`);

    const lateClosedCheckIn = await request(app)
      .post("/api/siswa/attendance/check-in")
      .set("Authorization", `Bearer ${TOKENS.siswa2}`)
      .send({
        sessionId,
        latitude: -5.9707907,
        longitude: 106.093545,
      });
    expect(lateClosedCheckIn.status).toBe(400);
  });

  it("Koordinat lokasi sesi ditentukan dari Web Guru + pendaftaran & verifikasi wajah server-side", async () => {
    const today = getLocalIsoDate();
    const customLat = -6.2088;
    const customLng = 106.8456;

    // 1. Guru membuat sesi dengan koordinat kustom dari Web Guru & radius 150 m
    const created = await request(app)
      .post("/api/guru/sessions")
      .set("Authorization", `Bearer ${TOKENS.guru1}`)
      .send({
        classId: IDS.class1,
        subjectId: IDS.subject1,
        date: today,
        startTime: "10:00",
        endTime: "11:30",
        room: "Lab Komputer",
        durationMinutes: 90,
        radiusMeters: 150,
        schoolLat: customLat,
        schoolLng: customLng,
      });
    expect(created.status).toBe(201);
    expect(created.body.data.schoolLat).toBeCloseTo(customLat, 4);
    expect(created.body.data.schoolLng).toBeCloseTo(customLng, 4);
    const sessionId = created.body.data.id as string;

    // 2. Guru memulai sesi (bisa memperbarui radius langsung dari dialog Mulai Sesi Web)
    const started = await request(app)
      .patch(`/api/guru/sessions/${sessionId}/start`)
      .set("Authorization", `Bearer ${TOKENS.guru1}`)
      .send({ radiusMeters: 120, schoolLat: customLat, schoolLng: customLng });
    expect(started.status).toBe(200);
    expect(started.body.data.radiusMeters).toBe(120);

    // 3. Siswa1 mendaftarkan template wajah (dengan livenessPassed=true)
    const enrolledDescriptor = [0.48, 0.35, 0.62, 0.51, 0.28, 0.74, 0.41, 0.55];
    const enrollRes = await request(app)
      .post("/api/siswa/face/enroll")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`)
      .send({
        descriptor: enrolledDescriptor,
        livenessPassed: true,
        qualityScore: 0.94,
      });
    expect(enrollRes.status).toBe(201);
    expect(enrollRes.body.data.faceEnrollmentStatus).toBe("terdaftar");

    // 4. Wajah tidak cocok -> ditolak 400 oleh server
    const mismatchRes = await request(app)
      .post("/api/siswa/attendance/check-in")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`)
      .send({
        sessionId,
        latitude: customLat,
        longitude: customLng,
        livenessPassed: true,
        faceDescriptor: [0.05, 0.99, 0.02, 0.95, 0.91, 0.04, 0.98, 0.03],
      });
    expect(mismatchRes.status).toBe(400);

    // 5. Wajah cocok + koordinat dalam radius sesi Web Guru -> 201 BERHASIL
    const matchRes = await request(app)
      .post("/api/siswa/attendance/check-in")
      .set("Authorization", `Bearer ${TOKENS.siswa1}`)
      .send({
        sessionId,
        latitude: customLat + 0.0002,
        longitude: customLng + 0.0002,
        accuracyMeters: 10,
        livenessPassed: true,
        faceDescriptor: [0.49, 0.34, 0.61, 0.52, 0.29, 0.73, 0.42, 0.54],
      });
    expect(matchRes.status).toBe(201);
    expect(matchRes.body.data.faceVerified).toBe(true);
    expect(matchRes.body.data.faceConfidence).toBeGreaterThanOrEqual(0.72);
  });
});
