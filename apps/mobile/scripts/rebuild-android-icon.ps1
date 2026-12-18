param(
    [string]$BuildDirectory = 'D:\lb',
    [ValidatePattern('^[A-Za-z]:$')]
    [string]$GradleDrive = 'G:',
    [string]$AndroidSdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }),
    [string]$JavaHome = $(if ($env:JAVA_HOME) { $env:JAVA_HOME } else { 'C:\Program Files\Android\Android Studio\jbr' })
)

$ErrorActionPreference = 'Stop'
$sourceDirectory = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$buildDirectory = (Resolve-Path -LiteralPath $BuildDirectory).Path
$gradleCache = Join-Path $env:TEMP 'loba-android-gradle'
$gradleRoot = "$GradleDrive\"
$ownsMapping = $false
$originalAndroidHome = $env:ANDROID_HOME
$originalJavaHome = $env:JAVA_HOME
$originalGradleHome = $env:GRADLE_USER_HOME

if ($buildDirectory -eq $sourceDirectory) {
    throw 'Use a separate short-path build copy, such as D:\lb.'
}
if (!(Test-Path -LiteralPath (Join-Path $buildDirectory 'node_modules\expo\package.json'))) {
    throw "Expo dependencies are missing from $buildDirectory. Prepare the build copy first."
}

Push-Location -LiteralPath $buildDirectory
try {
    if (Test-Path -LiteralPath $gradleRoot) {
        $mappingPattern = '^{0}\\:\s*=>\s*(.+)$' -f [regex]::Escape($GradleDrive)
        $existingTarget = subst.exe | ForEach-Object {
            if ($_ -match $mappingPattern) { $Matches[1].TrimEnd('\') }
        }
        if ($existingTarget -ne $gradleCache.TrimEnd('\')) {
            throw "$GradleDrive is in use. Pass a free drive letter with -GradleDrive."
        }
    } else {
        New-Item -ItemType Directory -Path $gradleCache -Force | Out-Null
        subst.exe $GradleDrive $gradleCache
        if ($LASTEXITCODE -ne 0) { throw "Could not map $GradleDrive to the Gradle cache." }
        $ownsMapping = $true
    }

    Copy-Item -LiteralPath (Join-Path $sourceDirectory 'app.json') -Destination $buildDirectory -Force
    $sourceBranding = Join-Path $sourceDirectory 'assets\branding'
    $buildBranding = Join-Path $buildDirectory 'assets\branding'
    New-Item -ItemType Directory -Path $buildBranding -Force | Out-Null
    foreach ($icon in 'app-icon.png', 'android-icon-foreground.png') {
        Copy-Item -LiteralPath (Join-Path $sourceBranding $icon) -Destination $buildBranding -Force
    }

    $sourceLock = Join-Path $sourceDirectory 'package-lock.json'
    $buildLock = Join-Path $buildDirectory 'package-lock.json'
    if (!(Test-Path -LiteralPath (Join-Path $buildDirectory 'node_modules\expo-splash-screen\package.json')) -or
        !(Test-Path -LiteralPath $buildLock) -or
        (Get-FileHash -LiteralPath $sourceLock).Hash -ne (Get-FileHash -LiteralPath $buildLock).Hash) {
        Copy-Item -LiteralPath (Join-Path $sourceDirectory 'package.json'), $sourceLock -Destination $buildDirectory -Force
        npm.cmd install --allow-scripts= --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'Could not sync dependencies for the Android build.' }
    }

    $env:ANDROID_HOME = $AndroidSdk
    $env:JAVA_HOME = $JavaHome
    $env:GRADLE_USER_HOME = $gradleRoot

    npx.cmd expo prebuild --platform android --no-install
    if ($LASTEXITCODE -ne 0) { throw 'Expo could not generate the Android launcher and splash assets.' }
    npx.cmd expo run:android --no-bundler
    if ($LASTEXITCODE -ne 0) { throw 'Expo could not build or install the Android app.' }
} finally {
    Pop-Location
    $env:ANDROID_HOME = $originalAndroidHome
    $env:JAVA_HOME = $originalJavaHome
    $env:GRADLE_USER_HOME = $originalGradleHome
    if ($ownsMapping) { subst.exe $GradleDrive /D }
}
