<#
.SYNOPSIS
Starts Expo Metro through a tunnel for the Loba Android development client.
.EXAMPLE
.\apps\mobile\scripts\run-android-tunnel.ps1 -ApiUrl https://api.example.com/api/v1 -InstallDevClient
.EXAMPLE
.\apps\mobile\scripts\run-android-tunnel.ps1 -ApiUrl https://api.example.com/api/v1
#>
[CmdletBinding()]
param(
    [string]$ApiUrl = $env:EXPO_PUBLIC_LOBA_API_URL,
    [ValidateRange(1024, 65535)]
    [int]$Port = 8082,
    [switch]$InstallDevClient,
    [switch]$Clear
)

$ErrorActionPreference = 'Stop'
$mobileDir = Split-Path -Parent $PSScriptRoot
$uri = $null
if (-not [Uri]::TryCreate($ApiUrl, [UriKind]::Absolute, [ref]$uri) -or $uri.Scheme -ne 'https' -or
    -not $uri.AbsolutePath.TrimEnd('/').EndsWith('/api/v1') -or $uri.Query -or $uri.Fragment -or $uri.UserInfo) {
    throw 'Pass -ApiUrl with an HTTPS backend URL ending in /api/v1, reachable from the phone. The Expo tunnel only exposes Metro.'
}
if (-not (Test-Path -LiteralPath (Join-Path $mobileDir 'node_modules\expo-dev-client\package.json'))) {
    throw "Run npm.cmd ci in $mobileDir to install the Expo development client."
}
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    throw "Port $Port is in use. Stop that Metro instance or choose another port with -Port."
}

$previousApiUrl = $env:EXPO_PUBLIC_LOBA_API_URL
$previousJavaHome = $env:JAVA_HOME
$env:EXPO_PUBLIC_LOBA_API_URL = $uri.AbsoluteUri.TrimEnd('/')
Push-Location -LiteralPath $mobileDir
try {
    if ($InstallDevClient) {
        $studioJava = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
        if (-not $env:JAVA_HOME -and (Test-Path -LiteralPath (Join-Path $studioJava 'bin\java.exe'))) {
            $env:JAVA_HOME = $studioJava
        }
        $installArgs = @('run', 'android', '--', '--no-bundler')
        & npm.cmd @installArgs
        if ($LASTEXITCODE -ne 0) { throw "Development client install failed with exit code $LASTEXITCODE." }
    }

    $expoArgs = @('run', 'start', '--', '--dev-client', '--tunnel', '--scheme', 'loba', '--port', "$Port")
    if ($Clear) { $expoArgs += '--clear' }
    Write-Host 'Scan the QR code with the Loba development client installed. Keep this window open.'
    & npm.cmd @expoArgs
    if ($LASTEXITCODE -ne 0) { throw "Expo tunnel exited with code $LASTEXITCODE." }
} finally {
    Pop-Location
    $env:EXPO_PUBLIC_LOBA_API_URL = $previousApiUrl
    $env:JAVA_HOME = $previousJavaHome
}
