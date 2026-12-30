import type { SchoolSettingsItem } from "@/services/admin-attendance-api";
import { formatIndonesianDate } from "@/utils";

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface PrintableReportRow {
  className: string;
  grade: string;
  subjectName: string;
  totalSessions: number;
  studentCount: number;
  hadir: number;
  terlambat: number;
  izin: number;
  sakit: number;
  tidakHadir: number;
  attendanceRate: number;
}

export interface PrintSchoolReportOptions {
  reportTitle: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  printedByName: string;
  printedByRole: "Admin Tata Usaha" | "Guru Mata Pelajaran";
  totalSessions: number;
  totalRecords: number;
  averageAttendanceRate: number;
  totals: {
    hadir: number;
    terlambat: number;
    izin: number;
    sakit: number;
    tidakHadir: number;
  };
  rows: PrintableReportRow[];
  settings?: Partial<SchoolSettingsItem> | null;
}

/**
 * Membuka jendela cetak resmi (Siap Simpan PDF) dengan Kop Surat SMAN 1 Bojonegara
 * dan blok tanda tangan Kepala Sekolah / Penanggung Jawab.
 */
export function printOfficialSchoolReport(opts: PrintSchoolReportOptions): boolean {
  const popup = window.open("", "_blank", "width=980,height=740");
  if (!popup) return false;

  const schoolName = opts.settings?.schoolName || "SMAN 1 BOJONEGARA";
  const schoolAddress =
    opts.settings?.schoolAddress ||
    "Jl. Kh. A. Bakri, Bojonegara, Kec. Bojonegara, Kabupaten Serang, Banten 42455";
  const schoolPhone = opts.settings?.schoolPhone || "(0254) 5750123";
  const schoolWebsite = opts.settings?.schoolWebsite || "sman1bojonegara.sch.id";
  const principalName =
    opts.settings?.principalName || "Kepala SMAN 1 Bojonegara";
  const principalNip = opts.settings?.principalNip || "-";
  const academicYear = opts.settings?.academicYear || "2026/2027";
  const semester = opts.settings?.semester || "Ganjil";

  const todayFormatted = formatIndonesianDate(
    new Date().toISOString().slice(0, 10),
  );

  const tableRowsHtml =
    opts.rows.length > 0
      ? opts.rows
          .map(
            (r, idx) => `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><strong>${escapeHtml(r.className)}</strong></td>
          <td>${escapeHtml(r.subjectName || "-")}</td>
          <td style="text-align:center;">${r.totalSessions}</td>
          <td style="text-align:center;">${r.hadir}</td>
          <td style="text-align:center;">${r.terlambat}</td>
          <td style="text-align:center;">${r.izin}</td>
          <td style="text-align:center;">${r.sakit}</td>
          <td style="text-align:center;">${r.tidakHadir}</td>
          <td style="text-align:center;"><strong>${r.attendanceRate.toFixed(1)}%</strong></td>
        </tr>`,
          )
          .join("")
      : `<tr><td colspan="10" style="text-align:center;padding:18px;color:#64748b;">Tidak ada catatan kehadiran pada periode yang dipilih.</td></tr>`;

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(opts.reportTitle)} - ${escapeHtml(schoolName)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: "Segoe UI", Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 28px 34px;
      background: #ffffff;
      font-size: 12.5px;
      line-height: 1.45;
    }
    .kop {
      display: flex;
      align-items: center;
      gap: 18px;
      border-bottom: 3px double #0f172a;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .kop-badge {
      width: 66px;
      height: 66px;
      border-radius: 14px;
      background: #1d4ed8;
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      font-weight: 900;
      letter-spacing: 0.5px;
      flex-shrink: 0;
    }
    .kop-text { flex: 1; text-align: center; }
    .kop-text .inst { font-size: 12px; font-weight: 700; letter-spacing: 0.8px; text-transform: uppercase; color: #334155; }
    .kop-text .school { font-size: 20px; font-weight: 900; letter-spacing: 0.6px; text-transform: uppercase; margin: 2px 0; color: #0f172a; }
    .kop-text .addr { font-size: 11px; color: #475569; }
    .title-block { text-align: center; margin: 14px 0 18px; }
    .title-block h1 { font-size: 15px; text-transform: uppercase; margin: 0 0 4px; letter-spacing: 0.4px; }
    .title-block p { margin: 0; color: #475569; font-size: 12px; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }
    .meta-box {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .meta-box .lbl { font-size: 10.5px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .meta-box .val { font-size: 17px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 22px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 7px 8px;
      font-size: 11.5px;
    }
    th {
      background: #eff6ff;
      color: #1e3a8a;
      font-weight: 800;
      text-transform: uppercase;
      font-size: 10.5px;
    }
    tr:nth-child(even) td { background: #f8fafc; }
    tfoot td {
      background: #e2e8f0 !important;
      font-weight: 800;
    }
    .sign-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 40px;
      margin-top: 32px;
      page-break-inside: avoid;
    }
    .sign-col { text-align: center; }
    .sign-space { height: 64px; }
    .sign-name { font-weight: 800; text-decoration: underline; }
    .sign-nip { font-size: 11px; color: #475569; }
    .footer-note {
      margin-top: 28px;
      border-top: 1px dashed #cbd5e1;
      padding-top: 8px;
      font-size: 10.5px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 12px 16px; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:14px;text-align:right;">
    <button onclick="window.print()" style="background:#1d4ed8;color:#fff;border:none;border-radius:8px;padding:8px 16px;font-weight:700;cursor:pointer;">
      Cetak / Simpan PDF
    </button>
  </div>

  <div class="kop">
    <div class="kop-badge">SA</div>
    <div class="kop-text">
      <div class="inst">Pemerintah Provinsi Banten · Dinas Pendidikan dan Kebudayaan</div>
      <div class="school">${escapeHtml(schoolName)}</div>
      <div class="addr">${escapeHtml(schoolAddress)}</div>
      <div class="addr">Telp: ${escapeHtml(schoolPhone)} · Website: ${escapeHtml(schoolWebsite)} · SIPSI Absensi Digital</div>
    </div>
  </div>

  <div class="title-block">
    <h1>${escapeHtml(opts.reportTitle)}</h1>
    <p>${escapeHtml(opts.periodLabel)} · Semester ${escapeHtml(semester)} Tahun Ajaran ${escapeHtml(academicYear)}</p>
    <p>Rentang Tanggal: ${escapeHtml(formatIndonesianDate(opts.startDate))} s.d. ${escapeHtml(formatIndonesianDate(opts.endDate))}</p>
  </div>

  <div class="meta-grid">
    <div class="meta-box">
      <div class="lbl">Rata-Rata Kehadiran</div>
      <div class="val">${opts.averageAttendanceRate.toFixed(1)}%</div>
    </div>
    <div class="meta-box">
      <div class="lbl">Total Sesi Efektif</div>
      <div class="val">${opts.totalSessions} Sesi</div>
    </div>
    <div class="meta-box">
      <div class="lbl">Hadir + Terlambat</div>
      <div class="val">${opts.totals.hadir + opts.totals.terlambat}</div>
    </div>
    <div class="meta-box">
      <div class="lbl">Izin / Sakit / Alpa</div>
      <div class="val">${opts.totals.izin} / ${opts.totals.sakit} / ${opts.totals.tidakHadir}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:36px;">No</th>
        <th>Kelas</th>
        <th>Mata Pelajaran</th>
        <th>Sesi</th>
        <th>Hadir</th>
        <th>Terlambat</th>
        <th>Izin</th>
        <th>Sakit</th>
        <th>Alpa</th>
        <th>Persentase</th>
      </tr>
    </thead>
    <tbody>
      ${tableRowsHtml}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="3" style="text-align:right;">TOTAL KESELURUHAN</td>
        <td style="text-align:center;">${opts.totalSessions}</td>
        <td style="text-align:center;">${opts.totals.hadir}</td>
        <td style="text-align:center;">${opts.totals.terlambat}</td>
        <td style="text-align:center;">${opts.totals.izin}</td>
        <td style="text-align:center;">${opts.totals.sakit}</td>
        <td style="text-align:center;">${opts.totals.tidakHadir}</td>
        <td style="text-align:center;">${opts.averageAttendanceRate.toFixed(1)}%</td>
      </tr>
    </tfoot>
  </table>

  <div class="sign-grid">
    <div class="sign-col">
      <div>Mengetahui,</div>
      <div>Kepala ${escapeHtml(schoolName)}</div>
      <div class="sign-space"></div>
      <div class="sign-name">${escapeHtml(principalName)}</div>
      <div class="sign-nip">NIP. ${escapeHtml(principalNip)}</div>
    </div>
    <div class="sign-col">
      <div>Bojonegara, ${escapeHtml(todayFormatted)}</div>
      <div>${escapeHtml(opts.printedByRole)}</div>
      <div class="sign-space"></div>
      <div class="sign-name">${escapeHtml(opts.printedByName)}</div>
      <div class="sign-nip">Dicetak melalui SIPSI Absensi</div>
    </div>
  </div>

  <div class="footer-note">
    <span>Dokumen resmi dihasilkan otomatis oleh SIPSI Absensi ${escapeHtml(schoolName)}</span>
    <span>Total Catatan: ${opts.totalRecords} baris presensi</span>
  </div>
</body>
</html>`;

  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  window.setTimeout(() => {
    try {
      popup.print();
    } catch {
      // Pengguna tetap bisa klik tombol Cetak manual pada jendela pratinjau
    }
  }, 350);
  return true;
}
