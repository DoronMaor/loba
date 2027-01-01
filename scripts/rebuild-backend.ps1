<#
.SYNOPSIS
Rebuilds and restarts the local Loba backend using Docker Compose.

.EXAMPLE
.\scripts\rebuild-backend.ps1

.EXAMPLE
.\scripts\rebuild-backend.ps1 -NoCache -BackfillShapes
#>
[CmdletBinding()]
param(
    [switch]$NoCache,
    [switch]$BackfillShapes,
    [ValidateRange(10, 600)]
    [int]$ReadyTimeoutSeconds = 90
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$composeArgs = @('compose', '-f', 'compose.yaml', '-f', 'compose.dev.yaml')
$grafanaConfig = Join-Path $env:LOCALAPPDATA 'Loba/telemetry/grafana.env'
$observabilityEnabled = Test-Path -LiteralPath $grafanaConfig -PathType Leaf
if ($observabilityEnabled) {
    $composeArgs = @('compose')
    if (Test-Path -LiteralPath (Join-Path $repoRoot '.env') -PathType Leaf) {
        $composeArgs += @('--env-file', '.env')
    }
    $composeArgs += @(
        '--env-file', $grafanaConfig,
        '-f', 'compose.yaml', '-f', 'compose.dev.yaml', '-f', 'compose.observability.yaml'
    )
}

function Invoke-Compose {
    & docker @composeArgs @args
    if ($LASTEXITCODE -ne 0) {
        throw "Docker Compose $($args -join ' ') failed with exit code $LASTEXITCODE."
    }
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker is required. Start Docker Desktop and confirm docker is on PATH.'
}

Push-Location -LiteralPath $repoRoot
try {
    Invoke-Compose version
    Invoke-Compose config --quiet

    Write-Host 'Building API, worker, ingest, and prediction images'
    $buildArgs = @('build')
    if ($NoCache) {
        $buildArgs += '--no-cache'
    }
    $buildArgs += @('api', 'worker', 'ingest', 'prediction')
    Invoke-Compose @buildArgs

    Write-Host 'Waiting for Postgres, Redis, and NATS'
    Invoke-Compose up --wait --wait-timeout $ReadyTimeoutSeconds postgres redis nats

    Write-Host 'Applying database migrations'
    Invoke-Compose run --rm --no-deps --entrypoint /usr/local/bin/loba-migrate api

    if ($BackfillShapes) {
        Write-Host 'Importing route shapes from the active GTFS archive'
        Invoke-Compose run --rm --no-deps --entrypoint /usr/local/bin/loba-ingest ingest --backfill-shapes
    }

    if ($observabilityEnabled) {
        Write-Host 'Ensuring the OpenTelemetry Collector is running'
        Invoke-Compose up -d --no-deps otel-logs
    }

    Write-Host 'Restarting prediction, API, worker, and ingest'
    Invoke-Compose up --no-deps --force-recreate --wait --wait-timeout $ReadyTimeoutSeconds prediction
    Invoke-Compose up -d --no-deps --force-recreate api worker ingest

    $binding = Invoke-Compose port api 8080 | Select-Object -First 1
    if ($binding -notmatch '^127\.0\.0\.1:(\d+)$') {
        throw 'Expected the API to be bound to loopback. Check the port with Docker Compose ps.'
    }
    $readyUrl = "http://${binding}/api/v1/ready"
    $deadline = [DateTime]::UtcNow.AddSeconds($ReadyTimeoutSeconds)
    $lastError = 'No readiness response received.'
    $response = $null

    Write-Host "Waiting for $readyUrl"
    do {
        try {
            $response = Invoke-RestMethod -Uri $readyUrl -TimeoutSec 5
            if ($response.status -eq 'ready') {
                break
            }
            $lastError = "Readiness status: $($response.status)"
        } catch {
            $lastError = $_.Exception.Message
        }
        Start-Sleep -Seconds 2
    } while ([DateTime]::UtcNow -lt $deadline)

    if ($response.status -ne 'ready') {
        throw "API readiness timed out. $lastError"
    }

    $services = @('api', 'worker', 'ingest', 'prediction')
    if ($observabilityEnabled) {
        $services += 'otel-logs'
    }
    Invoke-Compose ps @services
    Write-Host 'Local backend is ready.'
} finally {
    Pop-Location
}
