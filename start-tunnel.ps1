param(
  [switch]$Rebuild
)

$ErrorActionPreference = 'Continue'
Set-Location $PSScriptRoot

$logFile = Join-Path $env:TEMP 'codeforge-tunnel.log'
Set-Content -Path $logFile -Value "=== CodeForge Tunnel Log ($(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')) ===" -Encoding UTF8

function Show-Step {
  param([string]$Message)
  Write-Host "[CodeForge] $Message" -ForegroundColor Cyan
}

function Show-TunnelBanner {
  param(
    [string]$Url,
    [string]$Provider
  )

  $copied = $false
  try {
    Set-Clipboard -Value $Url
    $copied = $true
  } catch {}

  try {
    if ($Host.UI -and $Host.UI.RawUI) { Clear-Host }
  } catch {}

  Write-Host ''
  Write-Host '======================================================================' -ForegroundColor Green
  Write-Host '  CODEFORGE SAN SANG DE BAN BE TEST!' -ForegroundColor Green
  Write-Host '======================================================================' -ForegroundColor Green
  Write-Host ''
  Write-Host '  LINK GUI BAN BE :' -ForegroundColor Yellow -NoNewline
  Write-Host "  $Url" -ForegroundColor White -BackgroundColor DarkBlue
  Write-Host '  LINK TREN MAY   :' -ForegroundColor DarkGray -NoNewline
  Write-Host '  http://127.0.0.1:8080' -ForegroundColor Gray
  Write-Host ''
  if ($copied) {
    Write-Host '  [OK] Da tu dong copy link vao Clipboard (chi can Ctrl+V de gui).' -ForegroundColor Green
  } else {
    Write-Host '  Copy dong LINK GUI BAN BE o tren de gui cho ban be.' -ForegroundColor Green
  }
  Write-Host "  Nguon tunnel    : $Provider" -ForegroundColor DarkGray
  Write-Host "  Log chi tiet    : $logFile" -ForegroundColor DarkGray
  Write-Host ''
  Write-Host '  LUU Y:' -ForegroundColor Yellow
  Write-Host '   - Giu nguyen cua so nay trong suot luc ban be test.' -ForegroundColor Yellow
  Write-Host '   - Test xong: bam Ctrl + C de tat tunnel, roi chay .\stop-tunnel.ps1' -ForegroundColor Yellow
  Write-Host '======================================================================' -ForegroundColor Green
  Write-Host ''
}

if (-not (Test-Path '.env')) {
  Write-Host "Thieu file .env trong $PSScriptRoot." -ForegroundColor Red
  Write-Host 'Chay: Copy-Item .env.example .env roi dien POSTGRES_PASSWORD va Jwt__Secret (>= 32 ky tu).' -ForegroundColor Yellow
  exit 1
}

Show-Step 'Dang kiem tra Docker Engine...'
docker info --format '{{.ServerVersion}}' *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Docker Engine chua chay. Hay mo Docker Desktop va doi Engine san sang roi thu lai.' -ForegroundColor Red
  exit 1
}

$judgeImages = @('gcc:14', 'python:3.12-slim', 'eclipse-temurin:21-jdk')
foreach ($image in $judgeImages) {
  docker image inspect $image *> $null
  if ($LASTEXITCODE -ne 0) {
    Show-Step "Dang tai image cham bai $image (chi tai 1 lan)..."
    docker pull $image *>> $logFile
    if ($LASTEXITCODE -ne 0) {
      Write-Host "Khong tai duoc image $image. Xem log: $logFile" -ForegroundColor Red
      exit $LASTEXITCODE
    }
  }
}

if ($Rebuild) {
  Show-Step 'Dang rebuild va khoi dong cac container CodeForge...'
  docker compose up -d --build *>> $logFile
} else {
  Show-Step 'Dang khoi dong cac container CodeForge (postgres, api, frontend)...'
  docker compose up -d *>> $logFile
}
if ($LASTEXITCODE -ne 0) {
  Write-Host 'Khoi dong Docker Compose that bai. Chi tiet loi:' -ForegroundColor Red
  Get-Content -Tail 20 $logFile
  exit $LASTEXITCODE
}

Show-Step 'Dang cho web & API san sang tai http://127.0.0.1:8080 ...'
$apiReady = $false
for ($i = 0; $i -lt 45; $i++) {
  try {
    $res = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8080/api/courses' -TimeoutSec 2
    if ($res.StatusCode -eq 200) {
      $apiReady = $true
      break
    }
  } catch {}
  Start-Sleep -Seconds 1
}

if (-not $apiReady) {
  Write-Host 'He thong local chua phan hoi HTTP 200. Xem log:' -ForegroundColor Red
  Get-Content -Tail 25 $logFile
  exit 1
}

$cloudflared = Join-Path $PSScriptRoot 'tools\cloudflared.exe'
$useFallback = $false
$lastUrl = $null

if (Test-Path $cloudflared) {
  $maxCloudflareAttempts = 3
  for ($attempt = 1; $attempt -le $maxCloudflareAttempts; $attempt++) {
    $lastUrl = $null
    Show-Step "Dang mo link cong khai qua Cloudflare Quick Tunnel (lan $attempt/$maxCloudflareAttempts)..."
    & $cloudflared tunnel --url http://127.0.0.1:8080 2>&1 | ForEach-Object {
      $line = $_.ToString()
      Add-Content -Path $logFile -Value $line -Encoding UTF8
      if ($line -match '(https://[a-z0-9-]+\.trycloudflare\.com)') {
        $url = $Matches[1]
        if ($url -ne $lastUrl) {
          $lastUrl = $url
          Show-TunnelBanner -Url $url -Provider 'Cloudflare Quick Tunnel'
        }
      }
    }

    if ($LASTEXITCODE -eq 0 -and $lastUrl) {
      exit 0
    }

    if ($attempt -lt $maxCloudflareAttempts) {
      Show-Step 'Cloudflare tam qua tai (429), doi 4 giay roi thu lai...'
      Start-Sleep -Seconds 4
    }
  }

  Write-Host ''
  Write-Host 'Cloudflare Quick Tunnel khong kha dung sau 3 lan thu. Dang chuyen sang Serveo...' -ForegroundColor Yellow
  $useFallback = $true
} else {
  Show-Step 'Khong thay tools\cloudflared.exe, dang mo qua Serveo...'
  $useFallback = $true
}

if ($useFallback) {
  if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
    Write-Host 'May thieu OpenSSH (ssh.exe) de mo tunnel du phong.' -ForegroundColor Red
    exit 1
  }

  $lastUrl = $null
  Show-Step 'Dang mo link cong khai qua Serveo (SSH)...'
  & ssh -T -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R 80:127.0.0.1:8080 serveo.net 2>&1 | ForEach-Object {
    $line = $_.ToString()
    Add-Content -Path $logFile -Value $line -Encoding UTF8
    if ($line -match '(https://[a-z0-9.-]+\.serveousercontent\.com)') {
      $url = $Matches[1]
      if ($url -ne $lastUrl) {
        $lastUrl = $url
        Show-TunnelBanner -Url $url -Provider 'Serveo (du phong nhanh)'
      }
    }
  }

  if ($LASTEXITCODE -eq 0 -and $lastUrl) {
    exit 0
  }

  $lastUrl = $null
  Write-Host 'Serveo tam gian doan. Dang thu du phong cuoi qua localhost.run (co the hoi cham)...' -ForegroundColor Yellow
  & ssh -T -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R 80:127.0.0.1:8080 nokey@localhost.run 2>&1 | ForEach-Object {
    $line = $_.ToString()
    Add-Content -Path $logFile -Value $line -Encoding UTF8
    if ($line -match '(https://[a-z0-9.-]+\.lhr\.life)') {
      $url = $Matches[1]
      if ($url -ne $lastUrl) {
        $lastUrl = $url
        Show-TunnelBanner -Url $url -Provider 'localhost.run (du phong cuoi - bang thong han che)'
      }
    }
  }

  if (-not $lastUrl) {
    Write-Host 'Khong lay duoc link cong khai. Log loi gan nhat:' -ForegroundColor Red
    Get-Content -Tail 15 $logFile
    exit 1
  }
}
