<#
.SYNOPSIS
Builds and installs the Android debug test app, then starts the local backend and Metro over USB.
.EXAMPLE
.\apps\mobile\scripts\install-android-test.ps1
#>
[CmdletBinding()]
param(
    [Alias('Device')]
    [string]$Serial,
    [switch]$InstallOnly
)

$ErrorActionPreference = 'Stop'
$mobileDir = Split-Path -Parent $PSScriptRoot
$expo = Join-Path $mobileDir 'node_modules\.bin\expo.cmd'
if (-not (Test-Path -LiteralPath $expo)) {
    throw "Run npm.cmd ci in $mobileDir before building."
}

$previousJavaHome = $env:JAVA_HOME
$studioJava = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
if (-not $env:JAVA_HOME -and (Test-Path -LiteralPath (Join-Path $studioJava 'bin\java.exe'))) {
    $env:JAVA_HOME = $studioJava
}
Push-Location -LiteralPath $mobileDir
try {
    $expoArgs = @('run:android', '--variant', 'debug', '--no-bundler')
    if ($Serial) { $expoArgs += @('--device', $Serial) }
    & $expo @expoArgs
    if ($LASTEXITCODE -ne 0) { throw "Android test build or install failed with exit code $LASTEXITCODE." }
} finally {
    Pop-Location
    $env:JAVA_HOME = $previousJavaHome
}

if (-not $InstallOnly) {
    & (Join-Path $PSScriptRoot 'run-android-usb.ps1') -Serial $Serial
}
