$ErrorActionPreference = "Stop"

$source = Join-Path $PSScriptRoot "..\models\mobilefacenet.tflite"
$targetDir = Join-Path $PSScriptRoot "..\..\mobile\android\app\src\main\assets"
$target = Join-Path $targetDir "mobilefacenet.tflite"

if (-not (Test-Path $source)) {
  Write-Error "Model sumber tidak ditemukan di: $source"
  exit 1
}

New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
Copy-Item -Path $source -Destination $target -Force

$srcHash = (Get-FileHash $source -Algorithm SHA256).Hash.ToLower()
$dstHash = (Get-FileHash $target -Algorithm SHA256).Hash.ToLower()

if ($srcHash -ne $dstHash) {
  Write-Error "Checksum model tidak cocok setelah penyalinan!"
  exit 1
}

Write-Host "Sinkronisasi MobileFaceNet berhasil!" -ForegroundColor Green
Write-Host "  Sumber : $source"
Write-Host "  Tujuan : $target"
Write-Host "  SHA256 : $dstHash"
