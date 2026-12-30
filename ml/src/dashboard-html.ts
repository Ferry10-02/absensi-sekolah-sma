/**
 * Halaman Dashboard Grafik Real-Time ML (100% offline, tanpa CDN eksternal)
 * Dilayani langsung pada http://localhost:5000/dashboard
 */
export function renderMlDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SIPSI ML Monitor — Grafik Deteksi Wajah MobileFaceNet 192-D</title>
  <style>
    :root {
      --bg: #070d1b;
      --card: #0f172a;
      --card-2: #111c33;
      --border: #1e293b;
      --text: #f8fafc;
      --muted: #94a3b8;
      --primary: #3b82f6;
      --cyan: #22d3ee;
      --green: #22c55e;
      --red: #ef4444;
      --amber: #f59e0b;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      background: radial-gradient(circle at top right, #0f254c 0%, var(--bg) 52%);
      color: var(--text);
      min-height: 100vh;
    }
    .container {
      max-width: 1240px;
      margin: 0 auto;
      padding: 24px 20px 44px;
    }
    .header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
      background: linear-gradient(135deg, rgba(30,64,175,0.35), rgba(15,23,42,0.92));
      border: 1px solid rgba(59,130,246,0.35);
      border-radius: 20px;
      padding: 20px 24px;
      margin-bottom: 20px;
    }
    .title-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    h1 { margin: 0; font-size: 21px; font-weight: 800; letter-spacing: -0.3px; }
    .pill {
      display: inline-flex; align-items: center; gap: 6px;
      font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px;
      background: rgba(34,197,94,0.16); color: #86efac; border: 1px solid rgba(34,197,94,0.38);
    }
    .pill-dot {
      width: 7px; height: 7px; border-radius: 50%; background: var(--green);
      box-shadow: 0 0 8px var(--green);
    }
    .subtitle { margin: 6px 0 0; font-size: 13px; color: var(--muted); }
    .btn-group { display: flex; flex-wrap: wrap; gap: 8px; }
    button {
      cursor: pointer; border: 1px solid transparent; border-radius: 10px;
      padding: 9px 13px; font-size: 12px; font-weight: 700; color: #fff;
      transition: transform .12s ease, opacity .15s ease;
    }
    button:hover { opacity: 0.92; transform: translateY(-1px); }
    button:active { transform: translateY(0); }
    .btn-green { background: linear-gradient(135deg, #16a34a, #15803d); }
    .btn-red { background: linear-gradient(135deg, #dc2626, #b91c1c); }
    .btn-blue { background: linear-gradient(135deg, #2563eb, #1d4ed8); }
    .btn-ghost {
      background: rgba(148,163,184,0.12);
      border-color: rgba(148,163,184,0.28);
      color: #cbd5e1;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 14px;
      margin-bottom: 18px;
    }
    .card {
      background: rgba(15,23,42,0.92);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 18px;
    }
    .kpi-label { font-size: 11.5px; color: var(--muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
    .kpi-val { font-size: 28px; font-weight: 800; margin-top: 6px; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 11.5px; color: var(--muted); margin-top: 4px; }
    .charts-grid {
      display: grid;
      grid-template-columns: 1.55fr 1fr;
      gap: 16px;
      margin-bottom: 18px;
    }
    .charts-grid-2 {
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      gap: 16px;
      margin-bottom: 18px;
    }
    @media (max-width: 900px) {
      .charts-grid, .charts-grid-2 { grid-template-columns: 1fr; }
    }
    .card-title { margin: 0; font-size: 15px; font-weight: 800; }
    .card-desc { margin: 4px 0 14px; font-size: 12px; color: var(--muted); }
    .chart-box { width: 100%; height: 245px; }
    svg { width: 100%; height: 100%; overflow: visible; }
    .donut-wrap {
      display: flex; align-items: center; justify-content: space-around;
      gap: 16px; flex-wrap: wrap; min-height: 220px;
    }
    .legend { display: flex; flex-direction: column; gap: 10px; font-size: 12.5px; }
    .legend-item { display: flex; align-items: center; gap: 8px; }
    .swatch { width: 12px; height: 12px; border-radius: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td {
      text-align: left; padding: 10px 12px;
      border-bottom: 1px solid rgba(30,41,59,0.85);
    }
    th {
      color: var(--muted); font-size: 11px; text-transform: uppercase;
      letter-spacing: 0.4px; font-weight: 700;
    }
    .badge {
      display: inline-block; padding: 3px 9px; border-radius: 999px;
      font-size: 11px; font-weight: 700;
    }
    .b-match { background: rgba(34,197,94,0.16); color: #86efac; }
    .b-reject { background: rgba(239,68,68,0.18); color: #fca5a5; }
    .b-enroll { background: rgba(34,211,238,0.16); color: #67e8f9; }
    .empty {
      text-align: center; color: var(--muted); padding: 34px 12px; font-size: 13px;
      border: 1px dashed var(--border); border-radius: 12px;
    }
    .toast {
      position: fixed; right: 20px; bottom: 20px; z-index: 50;
      background: #0f172a; border: 1px solid #334155; color: #fff;
      padding: 12px 16px; border-radius: 12px; font-size: 12.5px; font-weight: 600;
      box-shadow: 0 12px 28px rgba(0,0,0,0.45); display: none;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div>
        <div class="title-row">
          <h1>SIPSI ML Monitor — MobileFaceNet CNN 192-D</h1>
          <span class="pill"><span class="pill-dot"></span> Live Auto-Refresh (2 dtk)</span>
        </div>
        <p class="subtitle">
          Pantau grafik kemiripan wajah (Cosine Similarity), jarak vektor Euclidean L2, dan notifikasi terminal real-time saat siswa presensi atau daftar wajah.
        </p>
      </div>
      <div class="btn-group">
        <button class="btn-green" onclick="simulate('match')">+ Simulasi Wajah Cocok</button>
        <button class="btn-red" onclick="simulate('mismatch')">+ Simulasi Wajah Beda (Tolak)</button>
        <button class="btn-blue" onclick="simulate('enroll')">+ Simulasi Daftar Wajah</button>
        <button class="btn-ghost" onclick="resetDemo()">Reset Grafik</button>
      </div>
    </div>

    <!-- 4 Kartu KPI -->
    <div class="kpi-grid">
      <div class="card">
        <div class="kpi-label">Total Inferensi ML</div>
        <div class="kpi-val" id="kpiTotal">0</div>
        <div class="kpi-sub" id="kpiTotalSub">0 verifikasi · 0 pendaftaran</div>
      </div>
      <div class="card">
        <div class="kpi-label">Tingkat Kecocokan (Match Rate)</div>
        <div class="kpi-val" style="color:#4ade80" id="kpiMatchRate">0%</div>
        <div class="kpi-sub" id="kpiMatchSub">0 cocok · 0 ditolak</div>
      </div>
      <div class="card">
        <div class="kpi-label">Rata-Rata Cosine Similarity</div>
        <div class="kpi-val" style="color:#38bdf8" id="kpiCosine">0.0%</div>
        <div class="kpi-sub">Ambang batas MobileFaceNet: ≥ 68%</div>
      </div>
      <div class="card">
        <div class="kpi-label">Rata-Rata Jarak Euclidean (L2)</div>
        <div class="kpi-val" style="color:#fbbf24" id="kpiEuclidean">0.000</div>
        <div class="kpi-sub">Batas aman maksimal: ≤ 0.850</div>
      </div>
    </div>

    <!-- Baris Grafik 1: Line Chart Cosine + Donut Komposisi -->
    <div class="charts-grid">
      <div class="card">
        <h3 class="card-title">Grafik Tren Cosine Similarity (%) per Verifikasi Wajah</h3>
        <p class="card-desc">Garis putus-putus oranye menandakan ambang kelulusan 68%. Titik hijau = cocok, titik merah = ditolak.</p>
        <div class="chart-box" id="cosineChart"></div>
      </div>

      <div class="card">
        <h3 class="card-title">Komposisi Hasil Deteksi ML</h3>
        <p class="card-desc">Perbandingan wajah cocok, ditolak, dan pendaftaran template baru.</p>
        <div class="donut-wrap" id="donutChart"></div>
      </div>
    </div>

    <!-- Baris Grafik 2: Bar Chart Euclidean + Info Model -->
    <div class="charts-grid-2">
      <div class="card">
        <h3 class="card-title">Grafik Jarak Vektor Euclidean L2 (Semakin Kecil = Semakin Mirip)</h3>
        <p class="card-desc">Batang hijau berada di bawah batas 0.85 (wajah sama), batang merah melampaui 0.85 (orang berbeda).</p>
        <div class="chart-box" id="euclideanChart"></div>
      </div>

      <div class="card">
        <h3 class="card-title">Spesifikasi Model Deep Learning Aktif</h3>
        <p class="card-desc">Arsitektur on-device & server verification SIPSI Absensi.</p>
        <div id="modelInfo" style="font-size:12.5px; line-height:1.75; color:#cbd5e1">
          Memuat manifest model...
        </div>
      </div>
    </div>

    <!-- Tabel Log Real-Time -->
    <div class="card">
      <h3 class="card-title">Log Aktivitas ML Real-Time (Tersinkron dengan Notifikasi Terminal)</h3>
      <p class="card-desc">Setiap siswa yang melakukan Pendaftaran Wajah atau Presensi dari HP otomatis muncul di sini & di terminal.</p>
      <div style="overflow-x:auto" id="eventsTableWrap"></div>
    </div>
  </div>

  <div class="toast" id="toast"></div>

  <script>
    function showToast(msg) {
      const el = document.getElementById("toast");
      el.textContent = msg;
      el.style.display = "block";
      clearTimeout(window.__t);
      window.__t = setTimeout(() => { el.style.display = "none"; }, 2600);
    }

    function fmtTime(iso) {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return iso;
      return d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    }

    function renderCosineLineChart(verifications) {
      const box = document.getElementById("cosineChart");
      if (!verifications.length) {
        box.innerHTML = '<div class="empty">Belum ada data verifikasi wajah. Lakukan presensi di HP atau klik tombol <b>+ Simulasi Wajah Cocok / Beda</b> di atas untuk demo grafik live.</div>';
        return;
      }
      const W = 640, H = 220, padL = 44, padR = 18, padT = 18, padB = 34;
      const plotW = W - padL - padR, plotH = H - padT - padB;
      const yFor = (pct) => padT + plotH * (1 - Math.max(0, Math.min(100, pct)) / 100);
      const xFor = (i) => verifications.length === 1
        ? padL + plotW / 2
        : padL + (i / (verifications.length - 1)) * plotW;

      const pts = verifications.map((v, i) => ({
        x: xFor(i),
        y: yFor(Math.max(0, v.cosineSimilarity) * 100),
        pct: (Math.max(0, v.cosineSimilarity) * 100).toFixed(1),
        matched: v.matched,
        name: v.studentName,
        label: "#" + (i + 1)
      }));

      const linePath = pts.map((p, i) => (i === 0 ? "M" : "L") + p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ");
      const areaPath = linePath + " L" + pts[pts.length - 1].x.toFixed(1) + "," + (padT + plotH) + " L" + pts[0].x.toFixed(1) + "," + (padT + plotH) + " Z";
      const threshY = yFor(68);

      let grid = "";
      [0, 25, 50, 75, 100].forEach(g => {
        const y = yFor(g);
        grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="#1e293b" stroke-width="1" />';
        grid += '<text x="' + (padL - 8) + '" y="' + (y + 4) + '" fill="#94a3b8" font-size="10.5" text-anchor="end">' + g + '%</text>';
      });

      const dots = pts.map(p =>
        '<g>' +
          '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="5.5" fill="' + (p.matched ? '#22c55e' : '#ef4444') + '" stroke="#070d1b" stroke-width="2">' +
            '<title>' + p.name + ': Cosine ' + p.pct + '% (' + (p.matched ? 'COCOK' : 'DITOLAK') + ')</title>' +
          '</circle>' +
          '<text x="' + p.x.toFixed(1) + '" y="' + (p.y - 10).toFixed(1) + '" fill="' + (p.matched ? '#86efac' : '#fca5a5') + '" font-size="9.5" font-weight="700" text-anchor="middle">' + p.pct + '%</text>' +
          '<text x="' + p.x.toFixed(1) + '" y="' + (H - 10) + '" fill="#64748b" font-size="10" text-anchor="middle">' + p.label + '</text>' +
        '</g>'
      ).join("");

      box.innerHTML =
        '<svg viewBox="0 0 ' + W + ' ' + H + '">' +
          '<defs><linearGradient id="cosGrad" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="#38bdf8" stop-opacity="0.34" />' +
            '<stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02" />' +
          '</linearGradient></defs>' +
          grid +
          '<line x1="' + padL + '" y1="' + threshY + '" x2="' + (W - padR) + '" y2="' + threshY + '" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="6 4" />' +
          '<text x="' + (W - padR) + '" y="' + (threshY - 6) + '" fill="#fbbf24" font-size="10" font-weight="700" text-anchor="end">Ambang Min 68%</text>' +
          '<path d="' + areaPath + '" fill="url(#cosGrad)" />' +
          '<path d="' + linePath + '" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linejoin="round" />' +
          dots +
        '</svg>';
    }

    function renderEuclideanBarChart(verifications) {
      const box = document.getElementById("euclideanChart");
      if (!verifications.length) {
        box.innerHTML = '<div class="empty">Grafik jarak Euclidean L2 akan tampil otomatis setelah ada verifikasi wajah.</div>';
        return;
      }
      const items = verifications.slice(-14);
      const W = 580, H = 220, padL = 42, padR = 16, padT = 18, padB = 34;
      const plotW = W - padL - padR, plotH = H - padT - padB;
      const maxVal = Math.max(1.6, ...items.map(v => v.euclideanDistance + 0.1));
      const yFor = (val) => padT + plotH * (1 - Math.min(maxVal, val) / maxVal);
      const slotW = plotW / items.length;
      const barW = Math.min(34, Math.max(10, slotW * 0.56));
      const limitY = yFor(0.85);

      let grid = "";
      [0, 0.4, 0.85, 1.2, 1.6].forEach(g => {
        if (g > maxVal) return;
        const y = yFor(g);
        grid += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="#1e293b" stroke-width="1" />';
        grid += '<text x="' + (padL - 6) + '" y="' + (y + 4) + '" fill="#94a3b8" font-size="10" text-anchor="end">' + g.toFixed(2) + '</text>';
      });

      const bars = items.map((v, i) => {
        const cx = padL + slotW * i + slotW / 2;
        const y = yFor(v.euclideanDistance);
        const h = Math.max(2, (padT + plotH) - y);
        const color = v.euclideanDistance <= 0.85 && v.matched ? "#22c55e" : "#ef4444";
        return '<g>' +
          '<rect x="' + (cx - barW / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="5" fill="' + color + '" fill-opacity="0.88">' +
            '<title>' + v.studentName + ': L2=' + v.euclideanDistance.toFixed(3) + '</title>' +
          '</rect>' +
          '<text x="' + cx.toFixed(1) + '" y="' + (y - 6).toFixed(1) + '" fill="#e2e8f0" font-size="9.5" text-anchor="middle">' + v.euclideanDistance.toFixed(2) + '</text>' +
          '<text x="' + cx.toFixed(1) + '" y="' + (H - 10) + '" fill="#64748b" font-size="10" text-anchor="middle">#' + (i + 1) + '</text>' +
        '</g>';
      }).join("");

      box.innerHTML =
        '<svg viewBox="0 0 ' + W + ' ' + H + '">' +
          grid +
          '<line x1="' + padL + '" y1="' + limitY + '" x2="' + (W - padR) + '" y2="' + limitY + '" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="6 4" />' +
          '<text x="' + (W - padR) + '" y="' + (limitY - 6) + '" fill="#fbbf24" font-size="10" font-weight="700" text-anchor="end">Batas Maks L2 = 0.85</text>' +
          bars +
        '</svg>';
    }

    function renderDonut(summary) {
      const wrap = document.getElementById("donutChart");
      const m = summary.matchedCount || 0;
      const r = summary.rejectedCount || 0;
      const e = summary.totalEnrollments || 0;
      const total = m + r + e;
      const R = 64, C = 2 * Math.PI * R;

      const segs = [
        { label: "Cocok (Match)", val: m, color: "#22c55e" },
        { label: "Ditolak (Mismatch)", val: r, color: "#ef4444" },
        { label: "Daftar Wajah (Enroll)", val: e, color: "#22d3ee" }
      ];

      let offset = 0;
      const circles = total === 0
        ? '<circle cx="84" cy="84" r="' + R + '" fill="none" stroke="#1e293b" stroke-width="18" />'
        : segs.map(s => {
            const len = (s.val / total) * C;
            const el = '<circle cx="84" cy="84" r="' + R + '" fill="none" stroke="' + s.color + '" stroke-width="18" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 84 84)" />';
            offset += len;
            return el;
          }).join("");

      const legend = segs.map(s => {
        const pct = total > 0 ? ((s.val / total) * 100).toFixed(0) : "0";
        return '<div class="legend-item"><span class="swatch" style="background:' + s.color + '"></span><span><b>' + s.label + '</b>: ' + s.val + ' (' + pct + '%)</span></div>';
      }).join("");

      wrap.innerHTML =
        '<div style="width:168px;height:168px">' +
          '<svg viewBox="0 0 168 168">' +
            circles +
            '<text x="84" y="80" fill="#f8fafc" font-size="22" font-weight="800" text-anchor="middle">' + total + '</text>' +
            '<text x="84" y="99" fill="#94a3b8" font-size="10.5" text-anchor="middle">Total Event</text>' +
          '</svg>' +
        '</div>' +
        '<div class="legend">' + legend + '</div>';
    }

    function renderTable(events) {
      const wrap = document.getElementById("eventsTableWrap");
      if (!events.length) {
        wrap.innerHTML = '<div class="empty">Belum ada aktivitas ML terekam.</div>';
        return;
      }
      const rows = events.map(ev => {
        const badge = ev.type === "enroll"
          ? '<span class="badge b-enroll">DAFTAR WAJAH</span>'
          : (ev.matched ? '<span class="badge b-match">COCOK (MATCH)</span>' : '<span class="badge b-reject">DITOLAK</span>');
        const cos = ev.type === "enroll" ? "—" : ((Math.max(0, ev.cosineSimilarity) * 100).toFixed(1) + "%");
        const euc = ev.type === "enroll" ? "—" : ev.euclideanDistance.toFixed(4);
        return '<tr>' +
          '<td>' + fmtTime(ev.timestamp) + '</td>' +
          '<td><b>' + ev.studentName + '</b><div style="font-size:11px;color:#94a3b8">' + ev.className + (ev.isDemo ? ' · Demo' : '') + '</div></td>' +
          '<td><code>' + ev.modelType + '</code> (' + ev.embeddingDim + '-D)</td>' +
          '<td><b>' + cos + '</b></td>' +
          '<td>' + euc + '</td>' +
          '<td>' + ev.inferenceMs + ' ms</td>' +
          '<td>' + badge + '</td>' +
        '</tr>';
      }).join("");

      wrap.innerHTML =
        '<table><thead><tr>' +
          '<th>Waktu</th><th>Siswa</th><th>Model ML</th><th>Cosine</th><th>Euclidean L2</th><th>Latency</th><th>Status</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table>';
    }

    async function refreshDashboard() {
      try {
        const [metricsRes, healthRes] = await Promise.all([
          fetch("/api/ml/metrics"),
          fetch("/health")
        ]);
        const metrics = (await metricsRes.json()).data;
        const health = await healthRes.json();

        const s = metrics.summary;
        document.getElementById("kpiTotal").textContent = s.totalEvents;
        document.getElementById("kpiTotalSub").textContent = s.totalVerifications + " verifikasi · " + s.totalEnrollments + " pendaftaran";
        document.getElementById("kpiMatchRate").textContent = s.matchRate + "%";
        document.getElementById("kpiMatchSub").textContent = s.matchedCount + " cocok · " + s.rejectedCount + " ditolak";
        document.getElementById("kpiCosine").textContent = (s.avgCosineSimilarity * 100).toFixed(1) + "%";
        document.getElementById("kpiEuclidean").textContent = s.avgEuclideanDistance.toFixed(3);

        renderCosineLineChart(metrics.recentVerifications || []);
        renderEuclideanBarChart(metrics.recentVerifications || []);
        renderDonut(s);
        renderTable(metrics.recentEvents || []);

        const m = health.model || {};
        document.getElementById("modelInfo").innerHTML =
          '<div><b>Engine Deteksi:</b> Google ML Kit Face Detection (Real-Time Stream)</div>' +
          '<div><b>Engine Pengenalan:</b> MobileFaceNet CNN TensorFlow Lite</div>' +
          '<div><b>File Model:</b> <code>' + (m.file || 'models/mobilefacenet.tflite') + '</code> (' + ((m.sizeBytes || 0) / (1024 * 1024)).toFixed(2) + ' MB, Header <code>' + (m.magic || 'TFL3') + '</code>)</div>' +
          '<div><b>Input → Output:</b> <code>[1, 112, 112, 3] RGB</code> → <code>[1, 192] L2-Normalized</code></div>' +
          '<div><b>SHA-256:</b> <code style="font-size:10.5px;word-break:break-all">' + (m.sha256 || '-') + '</code></div>' +
          '<div><b>Status Model:</b> <span class="badge b-match">' + (m.ready ? 'SIAP INFERENSI' : 'TIDAK DITEMUKAN') + '</span></div>';
      } catch (err) {
        console.error(err);
      }
    }

    async function simulate(scenario) {
      try {
        const res = await fetch("/api/ml/face/demo-simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scenario })
        });
        const json = await res.json();
        showToast(json.message || "Simulasi ML berhasil — cek juga notifikasi di Terminal!");
        await refreshDashboard();
      } catch (err) {
        showToast("Gagal menjalankan simulasi ML.");
      }
    }

    async function resetDemo() {
      await fetch("/api/ml/metrics/reset", { method: "POST" });
      showToast("Riwayat grafik ML direset.");
      await refreshDashboard();
    }

    refreshDashboard();
    setInterval(refreshDashboard, 2000);
  </script>
</body>
</html>`;
}
