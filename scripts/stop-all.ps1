# Flow - Stop All Running Services
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  Flow: Stopping All Services...                          " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan

# Stop Android app on emulator if connected
$adbDevice = adb devices 2>$null | Select-String "device$"
if ($adbDevice) {
    Write-Host "Stopping Flow app on Android emulator..." -ForegroundColor DarkYellow
    adb shell am force-stop com.flow.app 2>$null
}

# Kill known processes
$processes = @("cloudflared", "qemu-system-x86_64", "emulator", "ollama")
foreach ($proc in $processes) {
    $found = Get-Process -Name $proc -ErrorAction SilentlyContinue
    if ($found) {
        Write-Host "Stopping $proc ($($found.Count) process(es))..." -ForegroundColor DarkYellow
        $found | ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
    }
}

# Stop any process listening on port 8000 (FastAPI server)
$port8000 = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
if ($port8000) {
    Write-Host "Freeing Port 8000 (FastAPI)..." -ForegroundColor DarkYellow
    $port8000 | ForEach-Object {
        Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
    }
}

# Stop any process listening on port 8081 (Metro Bundler)
$port8081 = Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue
if ($port8081) {
    Write-Host "Freeing Port 8081 (Metro Bundler)..." -ForegroundColor DarkYellow
    $port8081 | ForEach-Object {
        Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
    }
}

# Stop any process listening on port 11434 (Ollama)
$port11434 = Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue
if ($port11434) {
    Write-Host "Freeing Port 11434 (Ollama)..." -ForegroundColor DarkYellow
    $port11434 | ForEach-Object {
        Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
    }
}

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  All Flow services have been stopped.                    " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan
