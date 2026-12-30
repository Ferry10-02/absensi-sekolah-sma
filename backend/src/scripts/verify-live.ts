import request from "supertest";
import { createApp } from "../app.js";
import { getSupabaseAdmin } from "../config/supabase.js";
import { getLocalIsoDate } from "../utils/date.js";

async function main() {
  const app = createApp();
  const supabase = getSupabaseAdmin();
  console.log("=== VERIFIKASI API LIVE TERHADAP SUPABASE ===");

  // 1. Health
  const health = await request(app).get("/api/health");
  if (health.status !== 200 || !health.body.data.supabaseConfigured) {
    throw new Error(`Health check gagal: ${JSON.stringify(health.body)}`);
  }
  console.log("1. GET /api/health: PASS (supabaseConfigured=true)");

  // 2. Login Admin, Guru, Siswa
  const loginAdmin = await request(app)
    .post("/api/auth/login")
    .send({ email: "admin@sipsi.sch.id", password: "Password123" });
  if (loginAdmin.status !== 200 || loginAdmin.body.data.user.role !== "admin") {
    throw new Error(`Login Admin gagal: ${loginAdmin.status} ${JSON.stringify(loginAdmin.body)}`);
  }
  const adminToken = loginAdmin.body.data.accessToken as string;

  const loginGuru = await request(app)
    .post("/api/auth/login")
    .send({ email: "guru@sipsi.sch.id", password: "Password123" });
  if (loginGuru.status !== 200 || loginGuru.body.data.user.role !== "guru") {
    throw new Error(`Login Guru gagal: ${loginGuru.status} ${JSON.stringify(loginGuru.body)}`);
  }
  const guruToken = loginGuru.body.data.accessToken as string;

  const loginSiswa = await request(app)
    .post("/api/auth/login")
    .send({ email: "alya@siswa.sipsi.sch.id", password: "Password123" });
  if (loginSiswa.status !== 200 || loginSiswa.body.data.user.role !== "siswa") {
    throw new Error(`Login Siswa gagal: ${loginSiswa.status} ${JSON.stringify(loginSiswa.body)}`);
  }
  const siswaToken = loginSiswa.body.data.accessToken as string;
  console.log("2. Login LIVE Admin, Guru, dan Siswa via Supabase Auth: PASS");

  // 3. RBAC check LIVE
  const guruToAdmin = await request(app)
    .get("/api/admin/teachers")
    .set("Authorization", `Bearer ${guruToken}`);
  const siswaToGuru = await request(app)
    .get("/api/guru/sessions")
    .set("Authorization", `Bearer ${siswaToken}`);
  if (guruToAdmin.status !== 403 || siswaToGuru.status !== 403) {
    throw new Error(`RBAC gagal: guru->admin=${guruToAdmin.status}, siswa->guru=${siswaToGuru.status}`);
  }
  console.log("3. Pembatasan akses RBAC (403) LIVE: PASS");

  // 4. Admin Dashboard & Master Data LIVE
  const [admDash, admTeachers, admClasses, admStudents] = await Promise.all([
    request(app).get("/api/admin/dashboard").set("Authorization", `Bearer ${adminToken}`),
    request(app).get("/api/admin/teachers").set("Authorization", `Bearer ${adminToken}`),
    request(app).get("/api/admin/classes").set("Authorization", `Bearer ${adminToken}`),
    request(app).get("/api/admin/students").set("Authorization", `Bearer ${adminToken}`),
  ]);
  if (admDash.status !== 200 || admTeachers.status !== 200 || admClasses.status !== 200 || admStudents.status !== 200) {
    throw new Error("Admin endpoints LIVE gagal");
  }
  console.log(
    `4. Admin API LIVE: PASS (guru=${admTeachers.body.data.length}, kelas=${admClasses.body.data.length}, siswa=${admStudents.body.data.length})`,
  );

  // 5. Guru Dashboard, Profile, Classes, Subjects, Schedules, Students LIVE
  const [gDash, gProf, gClasses, gSubjects, gSchedules, gStudents] = await Promise.all([
    request(app).get("/api/guru/dashboard").set("Authorization", `Bearer ${guruToken}`),
    request(app).get("/api/guru/profile").set("Authorization", `Bearer ${guruToken}`),
    request(app).get("/api/guru/classes").set("Authorization", `Bearer ${guruToken}`),
    request(app).get("/api/guru/subjects").set("Authorization", `Bearer ${guruToken}`),
    request(app).get("/api/guru/schedules").set("Authorization", `Bearer ${guruToken}`),
    request(app).get("/api/guru/students").set("Authorization", `Bearer ${guruToken}`),
  ]);
  if ([gDash, gProf, gClasses, gSubjects, gSchedules, gStudents].some((r) => r.status !== 200)) {
    throw new Error("Salah satu endpoint Guru LIVE gagal");
  }
  console.log(
    `5. Guru API LIVE: PASS (kelas=${gClasses.body.data.length}, mapel=${gSubjects.body.data.length}, jadwal=${gSchedules.body.data.length}, siswa=${gStudents.body.data.length})`,
  );

  // 6. Alur Sesi Absensi + Check-in Siswa + Proteksi Kunci LIVE di PostgreSQL Supabase
  const classX = (gClasses.body.data as { id: string; name: string }[]).find((c) => c.name === "X IPA 1");
  const mapelW = (gSubjects.body.data as { id: string; code: string }[]).find((m) => m.code === "MAT-W");
  if (!classX || !mapelW) throw new Error("Data kelas/mapel seed tidak ditemukan");

  const today = getLocalIsoDate();
  const createSess = await request(app)
    .post("/api/guru/sessions")
    .set("Authorization", `Bearer ${guruToken}`)
    .send({
      classId: classX.id,
      subjectId: mapelW.id,
      date: today,
      startTime: "15:00",
      endTime: "16:00",
      room: "Ruang A-101",
      durationMinutes: 60,
      radiusMeters: 100,
      notes: "Verifikasi koneksi live Supabase",
    });

  if (createSess.status !== 201) {
    throw new Error(`Buat sesi LIVE gagal: ${createSess.status} ${JSON.stringify(createSess.body)}`);
  }
  const sessionId = createSess.body.data.id as string;

  try {
    // Anti sesi ganda
    const dupSess = await request(app)
      .post("/api/guru/sessions")
      .set("Authorization", `Bearer ${guruToken}`)
      .send({
        classId: classX.id,
        subjectId: mapelW.id,
        date: today,
        startTime: "15:00",
        endTime: "16:00",
        durationMinutes: 60,
        radiusMeters: 100,
      });
    if (dupSess.status !== 409) throw new Error(`Anti sesi ganda gagal: ${dupSess.status}`);

    // Start sesi
    const started = await request(app)
      .patch(`/api/guru/sessions/${sessionId}/start`)
      .set("Authorization", `Bearer ${guruToken}`);
    if (started.status !== 200 || started.body.data.status !== "berlangsung") {
      throw new Error(`Start sesi LIVE gagal: ${started.status}`);
    }

    // Siswa check-in dalam radius GPS
    const checkIn = await request(app)
      .post("/api/siswa/attendance/check-in")
      .set("Authorization", `Bearer ${siswaToken}`)
      .send({
        sessionId,
        latitude: -6.917464,
        longitude: 107.619123,
        accuracyMeters: 10,
        faceVerified: true,
        faceConfidence: 0.97,
      });
    if (checkIn.status !== 201) {
      throw new Error(`Check-in siswa LIVE gagal: ${checkIn.status} ${JSON.stringify(checkIn.body)}`);
    }

    // Anti check-in ganda
    const dupCheckIn = await request(app)
      .post("/api/siswa/attendance/check-in")
      .set("Authorization", `Bearer ${siswaToken}`)
      .send({
        sessionId,
        latitude: -6.917464,
        longitude: 107.619123,
      });
    if (dupCheckIn.status !== 409) {
      throw new Error(`Anti check-in ganda LIVE gagal: ${dupCheckIn.status}`);
    }

    // Guru simpan presensi siswa
    const sessStudents = await request(app)
      .get(`/api/guru/sessions/${sessionId}/students`)
      .set("Authorization", `Bearer ${guruToken}`);
    const stList = sessStudents.body.data as { studentId: string }[];

    const saveAtt = await request(app)
      .put(`/api/guru/sessions/${sessionId}/attendance`)
      .set("Authorization", `Bearer ${guruToken}`)
      .send({
        records: stList.map((st, i) => ({
          studentId: st.studentId,
          status: i === 0 ? "hadir" : "izin",
          notes: i === 0 ? "Hadir live test" : "Izin live test",
        })),
      });
    if (saveAtt.status !== 200) {
      throw new Error(`Simpan presensi LIVE gagal: ${saveAtt.status} ${JSON.stringify(saveAtt.body)}`);
    }

    // Akhiri sesi
    const finished = await request(app)
      .patch(`/api/guru/sessions/${sessionId}/finish`)
      .set("Authorization", `Bearer ${guruToken}`);
    if (finished.status !== 200 || finished.body.data.status !== "selesai") {
      throw new Error(`Finish sesi LIVE gagal: ${finished.status}`);
    }

    // Proteksi edit setelah sesi selesai (backend + trigger PostgreSQL)
    const editLocked = await request(app)
      .put(`/api/guru/sessions/${sessionId}/attendance`)
      .set("Authorization", `Bearer ${guruToken}`)
      .send({
        records: [{ studentId: stList[0].studentId, status: "tidak_hadir", notes: "Coba ubah" }],
      });
    if (editLocked.status !== 409) {
      throw new Error(`Kunci sesi selesai LIVE gagal: ${editLocked.status}`);
    }

    // Cek laporan harian & summary
    const summaryRep = await request(app)
      .get("/api/guru/reports/summary?period=harian")
      .set("Authorization", `Bearer ${guruToken}`);
    if (summaryRep.status !== 200 || summaryRep.body.data.totalSessions < 1) {
      throw new Error(`Laporan LIVE gagal: ${summaryRep.status}`);
    }

    // Cek seluruh endpoint Mobile Siswa (SIPSI Student) LIVE
    const [sDash, sSched, sHist, sStat, sNotif, sMe] = await Promise.all([
      request(app).get("/api/siswa/dashboard").set("Authorization", `Bearer ${siswaToken}`),
      request(app).get("/api/siswa/schedules").set("Authorization", `Bearer ${siswaToken}`),
      request(app).get("/api/siswa/attendance/history?period=harian").set("Authorization", `Bearer ${siswaToken}`),
      request(app).get("/api/siswa/statistics").set("Authorization", `Bearer ${siswaToken}`),
      request(app).get("/api/siswa/notifications").set("Authorization", `Bearer ${siswaToken}`),
      request(app).get("/api/siswa/me").set("Authorization", `Bearer ${siswaToken}`),
    ]);
    if ([sDash, sSched, sHist, sStat, sNotif, sMe].some((r) => r.status !== 200)) {
      throw new Error("Salah satu endpoint Mobile Siswa LIVE gagal");
    }

    // Cek refresh token LIVE
    const refreshToken = loginSiswa.body.data.refreshToken as string;
    const refreshRes = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken });
    if (refreshRes.status !== 200 || !refreshRes.body.data.accessToken) {
      throw new Error(`Refresh token LIVE gagal: ${refreshRes.status}`);
    }

    console.log("6. Alur Sesi Absensi + GPS Check-in Siswa + Anti Ganda + Kunci Sesi + Laporan + Mobile Siswa API LIVE: PASS");
  } finally {
    // Bersihkan sesi uji sementara & notifikasi sesi uji
    await supabase
      .from("attendance_sessions")
      .update({ status: "belum_dimulai" })
      .eq("id", sessionId);
    await supabase.from("attendance_sessions").delete().eq("id", sessionId);
    await supabase
      .from("notifications")
      .delete()
      .eq("category", "sesi")
      .ilike("message", "%15:00%");
    console.log("[CLEANUP] Sesi uji sementara dibersihkan dari database.");
  }

  console.log("\n=== SEMUA VERIFIKASI LIVE SUPABASE LULUS 100% ===");
}

main().catch((err) => {
  console.error("Verifikasi LIVE gagal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
