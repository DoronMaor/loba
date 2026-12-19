param(
    [string]$BuildDirectory = 'D:\lb',
    [ValidatePattern('^[A-Za-z]:$')]
    [string]$GradleDrive = 'G:',
    [string]$AndroidSdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }),
    [string]$JavaHome = $(if ($env:JAVA_HOME) { $env:JAVA_HOME } else { 'C:\Program Files\Android\Android Studio\jbr' }),
    [switch]$RegenerateNative
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'android-build-helpers.ps1')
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

    Sync-LobaAndroidDependencies -SourceDirectory $sourceDirectory -BuildDirectory $buildDirectory

    $env:ANDROID_HOME = $AndroidSdk
    $env:JAVA_HOME = $JavaHome
    $env:GRADLE_USER_HOME = $gradleRoot

    Update-LobaAndroidProject -SourceDirectory $sourceDirectory -BuildDirectory $buildDirectory -Force:$RegenerateNative
    npx.cmd expo run:android --no-bundler
    if ($LASTEXITCODE -ne 0) { throw 'Expo could not build or install the Android app.' }
} finally {
    Pop-Location
    $env:ANDROID_HOME = $originalAndroidHome
    $env:JAVA_HOME = $originalJavaHome
    $env:GRADLE_USER_HOME = $originalGradleHome
    if ($ownsMapping) { subst.exe $GradleDrive /D }
}
