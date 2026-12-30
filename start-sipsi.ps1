<#
.SYNOPSIS
    Launcher 1-klik untuk menjalankan SIPSI Absensi secara rapi
    (Backend port 4000, Web Admin & Guru port 5173, dan ADB Reverse HP Android).

.EXAMPLE
    .\start-sipsi.ps1
    Menyalakan Backend + Web + ADB Reverse otomatis.

.EXAMPLE
    .\start-sipsi.ps1 -OpenBrowser
    Menyalakan semuanya lalu membuka http://localhost:5173 di browser.

.EXAMPLE
    .\start-sipsi.ps1 -Setup
    Menjalankan check:db, seed:dev, dan verify:live terlebih dahulu sebelum start server.

.EXAMPLE
    .\start-sipsi.ps1 -WithMobile
    Menyalakan Backend + Web + ADB Reverse + jendela Flutter Mobile (flutter run).
#>
param(
    [switch]$Setup,
    [switch]$WithMobile,
    [switch]$OpenBrowser
)

$ErrorActionPreference = "Stop"

$RootDir    = Split-Path -Parent $MyInvocation.MyCommand.Path
$MlDir      = Join-Path $RootDir "ml"
$BackendDir = Join-Path $RootDir "backend"
$WebDir     = Join-Path $RootDir "web admin dan guru"
$MobileDir  = Join-Path $RootDir "mobile"
$AdbPath    = "D:\Android\Sdk\platform-tools\adb.exe"

function Write-Header($text) {
    Write-Host ""
    Write-Host "============================================================" -ForegroundColor Cyan
    Write-Host "  $text" -ForegroundColor Cyan
    Write-Host "============================================================" -ForegroundColor Cyan
}

function Write-Step($msg) {
    Write-Host "[*] $msg" -ForegroundColor Yellow
}

function Write-Ok($msg) {
    Write-Host "[OK] $msg" -ForegroundColor Green
}

function Write-Warn($msg) {
    Write-Host "[!] $msg" -ForegroundColor DarkYellow
}

function Test-PortListening([int]$Port) {
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    return ($null -ne $conn)
}

function Start-LabeledPowerShell([string]$Title, [string]$WorkingDir, [string]$Command) {
    $safeTitle = $Title.Replace("'", "''")
    $safeDir   = $WorkingDir.Replace("'", "''")
    $scriptText = "`$Host.UI.RawUI.WindowTitle = '$safeTitle'; Set-Location -LiteralPath '$safeDir'; $Command"
    $encoded = [Convert]::ToBase64String([System.Text.Encoding]::Unicode.GetBytes($scriptText))
    Start-Process -FilePath "powershell.exe" -ArgumentList @("-NoExit", "-NoProfile", "-EncodedCommand", $encoded) | Out-Null
}

function Wait-HttpReady([string[]]$Urls, [int]$TimeoutSeconds = 35) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        foreach ($url in $Urls) {
            try {
                $resp = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
                if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500) {
                    return $true
                }
            } catch {
                # coba ulang sampai siap
            }
        }
        Start-Sleep -Milliseconds 600
    }
    return $false
}

Write-Header "SIPSI ABSENSI - 1-KLIK LAUNCHER"

# Validasi folder proyek
foreach ($dir in @($BackendDir, $WebDir)) {
    if (-not (Test-Path $dir)) {
        Write-Host "[ERROR] Folder tidak ditemukan: $dir" -ForegroundColor Red
        exit 1
    }
}

# 0. Opsional: Setup & Verifikasi Database Live (-Setup)
if ($Setup) {
    Write-Step "Menjalankan check:db, seed:dev, dan verify:live..."
    Push-Location $BackendDir
    try {
        npm.cmd run check:db
        if ($LASTEXITCODE -ne 0) { throw "check:db gagal." }

        npm.cmd run seed:dev
        if ($LASTEXITCODE -ne 0) { throw "seed:dev gagal." }

        npm.cmd run verify:live
        if ($LASTEXITCODE -ne 0) { throw "verify:live gagal." }

        Write-Ok "Setup & verifikasi Supabase selesai."
    } finally {
        Pop-Location
    }
}

# 1. Jalankan ML Face Engine (Port 5000)
if (Test-Path $MlDir) {
    if (Test-PortListening -Port 5000) {
        Write-Ok "ML Face Engine sudah berjalan di http://localhost:5000"
    } else {
        Write-Step "Menyalakan ML Face Engine (MobileFaceNet, port 5000)..."
        Start-LabeledPowerShell -Title "SIPSI ML Face Engine (Port 5000)" -WorkingDir $MlDir -Command "npm.cmd run dev"

        if (Wait-HttpReady -Urls @("http://127.0.0.1:5000/health", "http://localhost:5000/health") -TimeoutSeconds 20) {
            Write-Ok "ML Face Engine siap di http://localhost:5000/health"
        } else {
            Write-Warn "ML Face Engine masih memuat. Cek jendela 'SIPSI ML Face Engine (Port 5000)'."
        }
    }
} else {
    Write-Warn "Folder ml tidak ditemukan: $MlDir (Backend akan memakai mesin ML bawaan)."
}

# 2. Jalankan Backend (Port 4000) terhubung ke ML Face Engine
if (Test-PortListening -Port 4000) {
    Write-Ok "Backend sudah berjalan di http://localhost:4000"
} else {
    Write-Step "Menyalakan Backend SIPSI (port 4000)..."
    Start-LabeledPowerShell -Title "SIPSI Backend (Port 4000)" -WorkingDir $BackendDir -Command "`$env:ML_SERVICE_URL='http://127.0.0.1:5000'; npm.cmd run dev"

    if (Wait-HttpReady -Urls @("http://127.0.0.1:4000/api/health", "http://localhost:4000/api/health") -TimeoutSeconds 35) {
        Write-Ok "Backend SIPSI siap di http://localhost:4000/api/health"
    } else {
        Write-Warn "Backend masih memuat atau gagal start. Cek jendela 'SIPSI Backend (Port 4000)'."
    }
}

# 2. Jalankan Web Admin & Guru (Port 5173)
if (Test-PortListening -Port 5173) {
    Write-Ok "Web Admin & Guru sudah berjalan di http://localhost:5173"
} else {
    Write-Step "Menyalakan Web Admin & Guru (port 5173)..."
    Start-LabeledPowerShell -Title "SIPSI Web Admin dan Guru (Port 5173)" -WorkingDir $WebDir -Command "npm.cmd run dev"

    if (Wait-HttpReady -Urls @("http://localhost:5173", "http://127.0.0.1:5173") -TimeoutSeconds 35) {
        Write-Ok "Web Admin & Guru siap di http://localhost:5173"
    } else {
        Write-Warn "Web masih memuat atau gagal start. Cek jendela 'SIPSI Web Admin dan Guru (Port 5173)'."
    }
}

# 3. Otomatis ADB Reverse untuk HP Android (jika tercolok USB)
$adbSummary = "Tidak ada HP Android tercolok USB (gunakan Wi-Fi yang sama dengan laptop)"
$adbExe = $null
if (Test-Path $AdbPath) {
    $adbExe = $AdbPath
} else {
    $foundAdb = Get-Command adb -ErrorAction SilentlyContinue
    if ($foundAdb) { $adbExe = $foundAdb.Source }
}

if ($adbExe) {
    $rawDevices = & $adbExe devices 2>$null
    $serials = @()
    foreach ($line in $rawDevices) {
        if ($line -match "^([A-Za-z0-9._:-]+)\s+device$") {
            $serials += $Matches[1]
        }
    }

    if ($serials.Count -gt 0) {
        foreach ($serial in $serials) {
            & $adbExe -s $serial reverse tcp:4000 tcp:4000 | Out-Null
            & $adbExe -s $serial reverse tcp:5000 tcp:5000 | Out-Null
            if ($LASTEXITCODE -eq 0) {
                Write-Ok "ADB Reverse aktif untuk HP [$serial] (tcp:4000 & tcp:5000, aman walau pakai 4G/5G)"
            } else {
                Write-Warn "Gagal set ADB Reverse pada HP [$serial]."
            }
        }
        $adbSummary = "AKTIF ($($serials -join ', ')) -> http://127.0.0.1:4000/api"
    } else {
        Write-Warn "Tidak ada HP Android terdeteksi lewat USB. Jika nanti colok USB, jalankan ulang start-sipsi.ps1."
    }
} else {
    Write-Warn "adb.exe tidak ditemukan di $AdbPath. Lewati setup ADB Reverse."
}

# Ambil IP Wi-Fi aktif lebih awal agar bisa disuntikkan ke Flutter Mobile sebagai fallback nirkabel
$wifiIp = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.InterfaceAlias -match "Wi-Fi|Ethernet" } |
    Select-Object -First 1 -ExpandProperty IPAddress)
if (-not $wifiIp) { $wifiIp = "" }

# 4. Opsional: Jalankan Flutter Mobile (-WithMobile)
if ($WithMobile) {
    if (Test-Path $MobileDir) {
        Write-Step "Membuka jendela Flutter Mobile (flutter run)..."
        if (-not (Test-Path "D:\temp")) { New-Item -ItemType Directory -Path "D:\temp" -Force | Out-Null }
        $flutterCmd = "`$env:TEMP='D:\temp'; `$env:TMP='D:\temp'; flutter run"
        if ($wifiIp) {
            $flutterCmd += " --dart-define=LAN_API_BASE_URL=http://${wifiIp}:4000/api"
        }
        Start-LabeledPowerShell -Title "SIPSI Mobile Flutter" -WorkingDir $MobileDir -Command $flutterCmd
        Write-Ok "Jendela Flutter Mobile dibuka."
    } else {
        Write-Warn "Folder mobile tidak ditemukan: $MobileDir"
    }
}

# 5. Opsional: Buka Browser (-OpenBrowser)
if ($OpenBrowser) {
    Start-Process "http://localhost:5173"
    if (Test-PortListening -Port 5000) {
        Start-Process "http://localhost:5000/dashboard"
    }
}

if (-not $wifiIp) { $wifiIp = "(tidak terdeteksi)" }

Write-Header "RINGKASAN SERVER & AKUN RESMI SIPSI"
Write-Host "  ML Grafik Demo   : http://localhost:5000/dashboard" -ForegroundColor Yellow
Write-Host "  ML Face Engine   : http://localhost:5000/health" -ForegroundColor White
Write-Host "  Web Admin & Guru : http://localhost:5173" -ForegroundColor White
Write-Host "  Backend API      : http://localhost:4000/api/health" -ForegroundColor White
Write-Host "  IP Wi-Fi Laptop  : http://${wifiIp}:4000/api" -ForegroundColor White
Write-Host "  ADB Reverse HP   : $adbSummary" -ForegroundColor White
Write-Host ""
Write-Host "  Akun Resmi Supabase (Password SEMUA akun: Password123):" -ForegroundColor Cyan
Write-Host "    - Admin         : admin@sipsi.sch.id"
Write-Host "    - Guru          : guru@sipsi.sch.id"
Write-Host "    - Siswa X IPA 1 : alya@siswa.sipsi.sch.id  | bagas@siswa.sipsi.sch.id"
Write-Host "    - Siswa XI IPA 1: fajar@siswa.sipsi.sch.id | gita@siswa.sipsi.sch.id"
Write-Host "    - Siswa XII IPA1: jihan@siswa.sipsi.sch.id | kevin@siswa.sipsi.sch.id"
Write-Host "    - Siswa XII IPA2: nadia@siswa.sipsi.sch.id | okta@siswa.sipsi.sch.id"
Write-Host ""
Write-Host "  Untuk mematikan semua server dengan rapi: .\stop-sipsi.ps1" -ForegroundColor DarkGray
Write-Host "============================================================" -ForegroundColor Cyan
