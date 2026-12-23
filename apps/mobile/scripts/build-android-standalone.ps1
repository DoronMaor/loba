param(
    [string]$BuildDirectory,
    [ValidatePattern('^[A-Za-z]:$')]
    [string]$GradleDrive = 'G:',
    [string]$AndroidSdk = $(if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }),
    [string]$JavaHome = $(if ($env:JAVA_HOME) { $env:JAVA_HOME } else { 'C:\Program Files\Android\Android Studio\jbr' }),
    [switch]$RegenerateNative,
    [ValidateRange(1, 128)]
    [int]$MaxWorkers
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'android-build-helpers.ps1')
$sourceDirectory = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$buildDirectory = if ([string]::IsNullOrWhiteSpace($BuildDirectory)) {
    $sourceDirectory
} else {
    (Resolve-Path -LiteralPath $BuildDirectory).Path
}
$gradleCache = Join-Path $env:TEMP 'loba-android-gradle'
$gradleRoot = "$GradleDrive\"
$ownsMapping = $false
$originalAndroidHome = $env:ANDROID_HOME
$originalJavaHome = $env:JAVA_HOME
$originalGradleHome = $env:GRADLE_USER_HOME

if (!(Test-Path -LiteralPath (Join-Path $buildDirectory 'node_modules\expo\package.json'))) {
    throw "Expo dependencies are missing from $buildDirectory. Install them with npm.cmd ci first."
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

    if ($buildDirectory -ne $sourceDirectory) {
        Write-Host "Syncing mobile source and config to $buildDirectory..."
        foreach ($file in 'babel.config.js', 'tsconfig.json', 'expo-env.d.ts') {
            $srcFile = Join-Path $sourceDirectory $file
            if (Test-Path -LiteralPath $srcFile) {
                Copy-LobaBuildFile -Source $srcFile -Destination (Join-Path $buildDirectory $file)
            }
        }
        foreach ($dir in 'src', 'assets', 'scripts\babel') {
            $srcDir = Join-Path $sourceDirectory $dir
            $dstDir = Join-Path $buildDirectory $dir
            if (Test-Path -LiteralPath $srcDir) {
                if ((Test-Path -LiteralPath $dstDir) -and
                    ((Get-Item -LiteralPath $dstDir).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                    throw "Cannot mirror files into the linked build directory $dstDir."
                }
                & robocopy $srcDir $dstDir /MIR /NFL /NDL /NJH /NJS /NC /NS /NP | Out-Null
                if ($LASTEXITCODE -ge 8) { throw "Failed to sync $dir to $buildDirectory." }
            }
        }
    }

    Sync-LobaAndroidDependencies -SourceDirectory $sourceDirectory -BuildDirectory $buildDirectory

    $env:ANDROID_HOME = $AndroidSdk
    $env:JAVA_HOME = $JavaHome
    $env:GRADLE_USER_HOME = $gradleRoot

    Update-LobaAndroidProject -SourceDirectory $sourceDirectory -BuildDirectory $buildDirectory -Force:$RegenerateNative

    $localProperties = Join-Path $buildDirectory 'android\local.properties'
    $escapedSdk = $AndroidSdk -replace '\\', '\\' -replace ':', '\:'
    $sdkProperty = "sdk.dir=$escapedSdk"
    if (!(Test-Path -LiteralPath $localProperties) -or
        (Get-Content -LiteralPath $localProperties -Raw).Trim() -ne $sdkProperty) {
        Set-Content -LiteralPath $localProperties -Value $sdkProperty -Encoding ASCII
    }

    Write-Host 'Building standalone Android release APK (arm64-v8a)...'
    $gradleArgs = @('assembleRelease', '--build-cache', '-PreactNativeArchitectures=arm64-v8a')
    if ($MaxWorkers) { $gradleArgs += "--max-workers=$MaxWorkers" }
    & (Join-Path $buildDirectory 'android\gradlew.bat') -p (Join-Path $buildDirectory 'android') @gradleArgs
    if ($LASTEXITCODE -ne 0) { throw 'Gradle release build failed.' }

    $builtApk = Join-Path $buildDirectory 'android\app\build\outputs\apk\release\app-release.apk'
    $outputApk = Join-Path $sourceDirectory 'loba-arm64-release.apk'
    Copy-Item -LiteralPath $builtApk -Destination $outputApk -Force
    Write-Host "Standalone APK ready at: $outputApk"

    $adb = Join-Path $AndroidSdk 'platform-tools\adb.exe'
    if (Test-Path -LiteralPath $adb) {
        $devices = & $adb devices | Select-String '\tdevice$'
        if ($devices) {
            Write-Host 'Installing APK on connected Android device...'
            & $adb install -r $outputApk
            if ($LASTEXITCODE -ne 0) { throw 'adb install failed.' }
            Write-Host 'Installed! You can now unplug your phone and run loba standalone.'
        }
    }
} finally {
    Pop-Location
    $env:ANDROID_HOME = $originalAndroidHome
    $env:JAVA_HOME = $originalJavaHome
    $env:GRADLE_USER_HOME = $originalGradleHome
    if ($ownsMapping) { subst.exe $GradleDrive /D }
}
