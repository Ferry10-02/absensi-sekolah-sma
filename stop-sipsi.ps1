<#
.SYNOPSIS
    Mematikan server ML Face Engine (port 5000), Backend SIPSI (port 4000), dan Web Admin & Guru (port 5173) secara rapi.
#>
$ports = @(
    @{ Port = 5000; Name = "ML Face Engine" },
    @{ Port = 4000; Name = "Backend SIPSI" },
    @{ Port = 5173; Name = "Web Admin & Guru" }
)

foreach ($item in $ports) {
    $conns = Get-NetTCPConnection -LocalPort $item.Port -State Listen -ErrorAction SilentlyContinue
    if (-not $conns) {
        Write-Host "[OK] $($item.Name) (port $($item.Port)) tidak sedang berjalan." -ForegroundColor DarkGray
        continue
    }

    $pids = @($conns | Select-Object -ExpandProperty OwningProcess -Unique)
    foreach ($procId in $pids) {
        try {
            Stop-Process -Id $procId -Force -ErrorAction Stop
            Write-Host "[OK] Menghentikan $($item.Name) (port $($item.Port), PID $procId)." -ForegroundColor Green
        } catch {
            Write-Host "[!] Gagal menghentikan PID ${procId}: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    }
}
