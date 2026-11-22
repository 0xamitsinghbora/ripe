# Flow - Start All Development Services
$ProjectRoot = (Resolve-Path "$PSScriptRoot\..").Path
$Runners = Join-Path $PSScriptRoot "runners"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  Flow: Launching Full Stack in Visible Windows           " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan

Write-Host "Opening Ollama AI window..." -ForegroundColor Cyan
Start-Process -FilePath "$Runners\run-ollama.bat"

Write-Host "Opening FastAPI Backend window..." -ForegroundColor Green
Start-Process -FilePath "$Runners\run-backend.bat"

Write-Host "Opening Cloudflare Tunnel window..." -ForegroundColor Magenta
Start-Process -FilePath "$Runners\run-tunnel.bat"

Write-Host "Opening Android Emulator & Port Forwarding window..." -ForegroundColor Blue
Start-Process -FilePath "$Runners\run-emulator.bat"

Write-Host "Opening Expo Metro Bundler window..." -ForegroundColor White
Start-Process -FilePath "$Runners\run-metro.bat"

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "  All 5 services launched in visible terminal windows!    " -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan
