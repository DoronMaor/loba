[CmdletBinding()]
param([string]$Serial)

$ErrorActionPreference = 'Stop'
$mobileDir = Split-Path $PSScriptRoot -Parent
$repoDir = (Resolve-Path (Join-Path $mobileDir '..\..')).Path
$expo = Join-Path $mobileDir 'node_modules\.bin\expo.cmd'
if (!(Test-Path -LiteralPath $expo)) {
    throw "Mobile dependencies are missing. Run npm.cmd ci in $mobileDir first."
}

$adb = (Get-Command adb.exe -CommandType Application -ErrorAction SilentlyContinue).Source
if (!$adb) {
    foreach ($sdk in @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk")) {
        if (!$sdk) { continue }
        $candidate = Join-Path $sdk 'platform-tools\adb.exe'
        if (Test-Path -LiteralPath $candidate) {
            $adb = $candidate
            break
        }
    }
}
if (!$adb) { throw 'Install Android SDK Platform-Tools or set ANDROID_HOME to your SDK directory.' }

if (!$Serial) {
    $devices = & $adb -d get-serialno
    if ($LASTEXITCODE -ne 0) {
        throw 'Connect one phone by USB, enable USB debugging, and accept the prompt. For multiple phones, pass -Serial from adb devices.'
    }
    $Serial = "$devices".Trim()
}

$package = & $adb -s $Serial shell pm path com.loba.preview
if ($LASTEXITCODE -ne 0 -or $package -notmatch '^package:') {
    throw 'The Loba preview must already be installed on an authorized Android phone.'
}

Push-Location $repoDir
try {
    & docker compose -f compose.yaml -f compose.dev.yaml up -d --no-build --wait --wait-timeout 90
    if ($LASTEXITCODE -ne 0) {
        throw 'Could not start the backend. Check Docker Desktop and make sure the local backend images already exist.'
    }
    $apiBinding = & docker compose -f compose.yaml -f compose.dev.yaml port api 8080
    if ($LASTEXITCODE -ne 0 -or "$apiBinding" -notmatch '^127\.0\.0\.1:(\d+)$') {
        throw 'Could not find a loopback port for the Go API.'
    }
    $apiPort = $Matches[1]
    $composeConfig = & docker compose -f compose.yaml -f compose.dev.yaml config --format json
    if ($LASTEXITCODE -ne 0) { throw 'Could not read the local API configuration.' }
    $apiToken = ($composeConfig | ConvertFrom-Json).services.api.environment.LOBA_DEV_API_TOKEN
}
finally { Pop-Location }

$forwardedPorts = @(8081, $apiPort)
foreach ($port in $forwardedPorts) {
    & $adb -s $Serial reverse "tcp:$port" "tcp:$port"
    if ($LASTEXITCODE -ne 0) { throw "USB forwarding failed for port $port." }
}

$reverseMappings = & $adb -s $Serial reverse --list
if ($LASTEXITCODE -ne 0) { throw 'Could not verify USB port forwarding. Check that the phone is still connected.' }

foreach ($port in $forwardedPorts) {
    if (-not ($reverseMappings -match "\s+tcp:${port}\s+tcp:${port}\s*$")) {
        throw "USB forwarding for port $port is missing. Reconnect the phone and rerun this script."
    }
}

$listenerIds = @(Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique)
if ($listenerIds.Count -gt 0) {
    # npm and the local expo.cmd shim can spell the same CLI path differently.
    $cliPath = Join-Path $mobileDir 'node_modules\expo\bin\cli'
    $metroCommand = '^\s*(?:"[^"]+"|\S+)\s+(?:"(?<cli>[^"]+)"|(?<cli>\S+))\s+start(?:\s|$)'

    $lobaListeners = foreach ($listenerId in $listenerIds) {
        $listenerProcess = Get-Process -Id $listenerId
        $process = Get-CimInstance Win32_Process -Filter "ProcessId=$listenerId"
        if ($process.Name -ne 'node.exe' -or $process.CommandLine -notmatch $metroCommand -or
            ![regex]::IsMatch($Matches.cli, '^[A-Za-z]:[\\/]') -or
            [IO.Path]::GetFullPath($Matches.cli) -ne $cliPath) {
            throw "Port 8081 is owned by PID $listenerId, which could not be verified as this checkout's Loba Metro. No process was stopped."
        }
        $listenerProcess
    }
    foreach ($process in $lobaListeners) {
        Write-Host "Restarting Loba Metro (PID $($process.Id))."
        Stop-Process -InputObject $process
        $process.WaitForExit(5000) | Out-Null
    }
    if (Get-NetTCPConnection -LocalPort 8081 -State Listen -ErrorAction SilentlyContinue) {
        throw 'Port 8081 is still in use after stopping Loba Metro.'
    }
}

$previousApiUrl = $env:EXPO_PUBLIC_LOBA_API_URL
$previousApiToken = $env:EXPO_PUBLIC_LOBA_API_TOKEN
$env:EXPO_PUBLIC_LOBA_API_URL = "http://127.0.0.1:${apiPort}/api/v1"
$env:EXPO_PUBLIC_LOBA_API_TOKEN = $apiToken
Push-Location $mobileDir
try {
    Write-Host 'Open Loba on your phone once Metro is ready. Keep this window open.'
    & $expo start --localhost --port 8081
    if ($LASTEXITCODE -ne 0) { throw "Metro exited with code $LASTEXITCODE." }
}
finally {
    Pop-Location
    $env:EXPO_PUBLIC_LOBA_API_URL = $previousApiUrl
    $env:EXPO_PUBLIC_LOBA_API_TOKEN = $previousApiToken
}
