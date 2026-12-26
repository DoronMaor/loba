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

    Write-Host 'Building API, ingest, and prediction images'
    $buildArgs = @('build')
    if ($NoCache) {
        $buildArgs += '--no-cache'
    }
    $buildArgs += @('api', 'ingest', 'prediction')
    Invoke-Compose @buildArgs

    Write-Host 'Waiting for Postgres, Redis, and NATS'
    Invoke-Compose up --wait --wait-timeout $ReadyTimeoutSeconds postgres redis nats

    Write-Host 'Applying database migrations'
    Invoke-Compose run --rm --no-deps --entrypoint /usr/local/bin/loba-migrate api

    if ($BackfillShapes) {
        Write-Host 'Importing route shapes from the active GTFS archive'
        Invoke-Compose run --rm --no-deps --entrypoint /usr/local/bin/loba-ingest ingest --backfill-shapes
    }

    Write-Host 'Restarting prediction, API, and ingest'
    Invoke-Compose up --no-deps --force-recreate --wait --wait-timeout $ReadyTimeoutSeconds prediction
    Invoke-Compose up -d --no-deps --force-recreate api ingest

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
        throw "API readiness timed out. $lastError Inspect logs with docker compose -f compose.yaml -f compose.dev.yaml logs --tail 100 api prediction"
    }

    Invoke-Compose ps api ingest prediction
    Write-Host 'Local backend is ready.'
} finally {
    Pop-Location
}
