<#
.SYNOPSIS
    One-command launcher for PDF Master (Backend FastAPI + Frontend Next.js) on Windows.
.PARAMETER Mode
    Run mode: 'dev' (hot reload, default) or 'prod' (production build + next start).
.PARAMETER BackendPort
    Port for FastAPI/Uvicorn backend (default: 8000).
.PARAMETER FrontendPort
    Port for Next.js frontend (default: 3000).
.PARAMETER SkipInstall
    Skip automatic venv/pip/npm dependency checks.
#>
[CmdletBinding()]
param(
    [ValidateSet("dev", "prod")]
    [string]$Mode = "dev",

    [int]$BackendPort = 8000,

    [int]$FrontendPort = 3000,

    [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
$VenvDir = Join-Path $BackendDir ".venv"
$VenvPython = Join-Path $VenvDir "Scripts\python.exe"
$EnvFile = Join-Path $RootDir ".env"

function Write-Info([string]$Msg) {
    Write-Host "[PDF Master] $Msg" -ForegroundColor Cyan
}

# Load .env variables into process environment if present
if (Test-Path $EnvFile) {
    Write-Info "Loading environment variables from .env"
    Get-Content $EnvFile | ForEach-Object {
        $line = $_.Trim()
        if (-not $line -or $line.StartsWith("#")) { return }
        $idx = $line.IndexOf("=")
        if ($idx -gt 0) {
            $key = $line.Substring(0, $idx).Trim()
            $val = $line.Substring($idx + 1).Trim().Trim('"').Trim("'")
            [Environment]::SetEnvironmentVariable($key, $val, "Process")
        }
    }
}

# Ensure Python virtual environment & packages exist
if (-not (Test-Path $VenvPython)) {
    if ($SkipInstall) {
        throw "Python venv not found at $VenvPython and -SkipInstall was specified."
    }
    Write-Info "Creating Python 3.11 virtual environment at backend\.venv..."
    if (Get-Command py -ErrorAction SilentlyContinue) {
        & py -3.11 -m venv $VenvDir
    } elseif (Get-Command python -ErrorAction SilentlyContinue) {
        & python -m venv $VenvDir
    } else {
        throw "Python 3.11+ was not found on PATH."
    }
    if ($LASTEXITCODE -ne 0) { throw "Failed to create Python virtual environment." }

    Write-Info "Installing backend dependencies from requirements.txt..."
    & $VenvPython -m pip install --upgrade pip
    & $VenvPython -m pip install -r (Join-Path $BackendDir "requirements.txt")
    if ($LASTEXITCODE -ne 0) { throw "Failed to install backend Python requirements." }
} elseif (-not $SkipInstall) {
    & $VenvPython -c "import fastapi, uvicorn, fitz" 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Info "Installing missing backend dependencies..."
        & $VenvPython -m pip install -r (Join-Path $BackendDir "requirements.txt")
        if ($LASTEXITCODE -ne 0) { throw "Failed to install backend dependencies." }
    }
}

# Ensure frontend node_modules exist
$NodeModules = Join-Path $FrontendDir "node_modules"
if (-not (Test-Path $NodeModules)) {
    if ($SkipInstall) {
        throw "frontend\node_modules not found and -SkipInstall was specified."
    }
    Write-Info "Installing frontend npm dependencies..."
    Push-Location $FrontendDir
    try {
        & npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
    } finally {
        Pop-Location
    }
}

$env:BACKEND_INTERNAL_URL = "http://127.0.0.1:$BackendPort"
if (-not $env:NEXT_PUBLIC_API_URL) {
    $env:NEXT_PUBLIC_API_URL = "http://127.0.0.1:$BackendPort"
}

if ($Mode -eq "prod") {
    Write-Info "Building Next.js frontend for production..."
    Push-Location $FrontendDir
    try {
        & npm run build
        if ($LASTEXITCODE -ne 0) { throw "Frontend production build failed." }
    } finally {
        Pop-Location
    }
}

$uvicornArgs = @(
    "-m", "uvicorn", "app.main:app",
    "--host", "127.0.0.1",
    "--port", "$BackendPort",
    "--workers", "1"
)
if ($Mode -eq "dev") {
    $uvicornArgs += "--reload"
}

Write-Info "Starting FastAPI backend on http://127.0.0.1:$BackendPort ($Mode mode)..."
$backendProc = Start-Process -FilePath $VenvPython `
    -ArgumentList $uvicornArgs `
    -WorkingDirectory $BackendDir `
    -NoNewWindow `
    -PassThru

try {
    # Wait briefly for backend health check
    $healthUrl = "http://127.0.0.1:$BackendPort/api/health"
    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        if ($backendProc.HasExited) {
            throw "Backend process exited unexpectedly with code $($backendProc.ExitCode)."
        }
        try {
            $resp = Invoke-WebRequest -Uri $healthUrl -UseBasicParsing -TimeoutSec 2
            if ($resp.StatusCode -eq 200) {
                $ready = $true
                break
            }
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    if (-not $ready) {
        Write-Warning "Backend health endpoint did not respond within 15s; starting frontend anyway."
    } else {
        Write-Info "Backend healthy at $healthUrl"
    }

    Write-Info "Starting Next.js frontend on http://127.0.0.1:$FrontendPort ($Mode mode)..."
    Write-Host ""
    Write-Host "  Frontend : http://127.0.0.1:$FrontendPort" -ForegroundColor Green
    Write-Host "  API Docs : http://127.0.0.1:$BackendPort/docs" -ForegroundColor Green
    Write-Host "  Press Ctrl+C to stop both services." -ForegroundColor Yellow
    Write-Host ""

    Push-Location $FrontendDir
    try {
        if ($Mode -eq "prod") {
            & npx next start -H 127.0.0.1 -p "$FrontendPort"
        } else {
            & npx next dev -H 127.0.0.1 -p "$FrontendPort"
        }
    } finally {
        Pop-Location
    }
} finally {
    if ($backendProc -and -not $backendProc.HasExited) {
        Write-Info "Stopping backend process (PID $($backendProc.Id))..."
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
