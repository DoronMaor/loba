<#
.SYNOPSIS
Builds a standalone release APK and installs it on an Android device.
.EXAMPLE
.\apps\mobile\scripts\install-android-release.ps1 -ApiUrl https://api.example.com/api/v1
.EXAMPLE
.\apps\mobile\scripts\install-android-release.ps1 -ApiUrl https://api.example.com/api/v1 -BuildOnly
#>
[CmdletBinding()]
param(
    [string]$ApiUrl = $env:EXPO_PUBLIC_LOBA_API_URL,
    [string]$Serial,
    [switch]$BuildOnly,
    [ValidateSet('arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64')]
    [string]$Architecture
)

$ErrorActionPreference = 'Stop'
$mobileDir = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $mobileDir 'android'
$apk = Join-Path $androidDir 'app\build\outputs\apk\release\app-release.apk'
$expo = Join-Path $mobileDir 'node_modules\.bin\expo.cmd'

$uri = $null
if (-not [Uri]::TryCreate($ApiUrl, [UriKind]::Absolute, [ref]$uri) -or $uri.Scheme -ne 'https' -or
    -not $uri.AbsolutePath.TrimEnd('/').EndsWith('/api/v1') -or $uri.Query -or $uri.Fragment -or $uri.UserInfo) {
    throw 'Pass -ApiUrl with an HTTPS backend URL ending in /api/v1, reachable from the phone.'
}
if (-not (Test-Path -LiteralPath $expo)) {
    throw "Run npm.cmd ci in $mobileDir before building."
}

if (-not $BuildOnly) {
    $adb = (Get-Command adb.exe -CommandType Application -ErrorAction SilentlyContinue).Source
    if (-not $adb) {
        foreach ($sdk in @($env:ANDROID_HOME, $env:ANDROID_SDK_ROOT, "$env:LOCALAPPDATA\Android\Sdk")) {
            if (-not $sdk) { continue }
            $candidate = Join-Path $sdk 'platform-tools\adb.exe'
            if (Test-Path -LiteralPath $candidate) { $adb = $candidate; break }
        }
    }
    if (-not $adb) { throw 'Install Android SDK Platform-Tools or set ANDROID_HOME.' }
    if (-not $Serial) {
        $Serial = & $adb get-serialno
        if ($LASTEXITCODE -ne 0 -or -not $Serial) {
            throw 'Connect one authorized Android device, or pass -Serial from adb devices.'
        }
        $Serial = "$Serial".Trim()
    }
    $state = & $adb -s $Serial get-state
    if ($LASTEXITCODE -ne 0 -or "$state".Trim() -ne 'device') {
        throw 'The selected Android device is offline or has not authorized USB debugging.'
    }
}

$previousApiUrl = $env:EXPO_PUBLIC_LOBA_API_URL
$previousApiToken = $env:EXPO_PUBLIC_LOBA_API_TOKEN
$previousJavaHome = $env:JAVA_HOME
$env:EXPO_PUBLIC_LOBA_API_URL = $uri.AbsoluteUri.TrimEnd('/')
$env:EXPO_PUBLIC_LOBA_API_TOKEN = $null
$studioJava = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
if (-not $env:JAVA_HOME -and (Test-Path -LiteralPath (Join-Path $studioJava 'bin\java.exe'))) {
    $env:JAVA_HOME = $studioJava
}

Push-Location -LiteralPath $mobileDir
try {
    if (-not (Test-Path -LiteralPath (Join-Path $androidDir 'gradlew.bat'))) {
        & $expo prebuild --platform android --no-install
        if ($LASTEXITCODE -ne 0) { throw 'Expo could not generate the Android project.' }
    }
    Set-Location -LiteralPath $androidDir
    # The API URL is embedded in Metro's bundle, so rerun that task even if only the URL changed.
    $gradleArgs = @(':app:createBundleReleaseJsAndAssets', '--rerun', ':app:assembleRelease')
    if ($Architecture) { $gradleArgs += "-PreactNativeArchitectures=$Architecture" }
    & .\gradlew.bat @gradleArgs
    if ($LASTEXITCODE -ne 0) { throw "Release build failed with exit code $LASTEXITCODE." }
    if (-not (Test-Path -LiteralPath $apk -PathType Leaf)) { throw "The build did not produce $apk." }
    Write-Host "Standalone APK: $apk"

    if (-not $BuildOnly) {
        & $adb -s $Serial install -r $apk
        if ($LASTEXITCODE -ne 0) { throw 'APK install failed. Check the adb error above. The existing app was not uninstalled.' }
        & $adb -s $Serial shell am start -n com.loba.preview/.MainActivity
        if ($LASTEXITCODE -ne 0) { throw 'APK installed, but adb could not launch Loba.' }
    }
} finally {
    Pop-Location
    $env:EXPO_PUBLIC_LOBA_API_URL = $previousApiUrl
    $env:EXPO_PUBLIC_LOBA_API_TOKEN = $previousApiToken
    $env:JAVA_HOME = $previousJavaHome
}
