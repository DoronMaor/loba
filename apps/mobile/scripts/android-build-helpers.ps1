function Copy-LobaBuildFile {
    param([string]$Source, [string]$Destination)

    if (!(Test-Path -LiteralPath $Destination) -or
        (Get-FileHash -LiteralPath $Source).Hash -ne (Get-FileHash -LiteralPath $Destination).Hash) {
        Copy-Item -LiteralPath $Source -Destination $Destination -Force
    }
}

function Sync-LobaAndroidDependencies {
    param([string]$SourceDirectory, [string]$BuildDirectory)

    $sourceLock = Join-Path $SourceDirectory 'package-lock.json'
    $buildLock = Join-Path $BuildDirectory 'package-lock.json'
    $pending = Join-Path $BuildDirectory '.loba-dependencies-pending'
    $splashModule = Join-Path $BuildDirectory 'node_modules\expo-splash-screen\package.json'
    if ((Test-Path -LiteralPath $buildLock) -and (Test-Path -LiteralPath $splashModule) -and
        !(Test-Path -LiteralPath $pending) -and
        (Get-FileHash -LiteralPath $sourceLock).Hash -eq (Get-FileHash -LiteralPath $buildLock).Hash) {
        return
    }

    Set-Content -LiteralPath $pending -Value 'Dependency sync in progress.'
    Copy-Item -LiteralPath (Join-Path $SourceDirectory 'package.json'), $sourceLock -Destination $BuildDirectory -Force
    npm.cmd install --allow-scripts= --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'Could not sync dependencies for the Android build.' }
    Remove-Item -LiteralPath $pending
}

function Update-LobaAndroidProject {
    param([string]$SourceDirectory, [string]$BuildDirectory, [switch]$Force)

    $inputs = @('app.json', 'app.config.js', 'palette.json', 'assets\branding\app-icon.png', 'assets\branding\android-icon-foreground.png')
    $branding = Join-Path $BuildDirectory 'assets\branding'
    New-Item -ItemType Directory -Path $branding -Force | Out-Null
    foreach ($inputFile in $inputs) {
        Copy-LobaBuildFile -Source (Join-Path $SourceDirectory $inputFile) -Destination (Join-Path $BuildDirectory $inputFile)
    }

    $fingerprint = (@($inputs + 'package-lock.json') | ForEach-Object {
        (Get-FileHash -LiteralPath (Join-Path $SourceDirectory $_)).Hash
    }) -join ':'
    $stamp = Join-Path $BuildDirectory 'android\.loba-prebuild-fingerprint'
    $wrapper = Join-Path $BuildDirectory 'android\gradlew.bat'
    if (!$Force -and (Test-Path -LiteralPath $wrapper) -and (Test-Path -LiteralPath $stamp) -and
        (Get-Content -LiteralPath $stamp -Raw).Trim() -eq $fingerprint) {
        Write-Host 'Native inputs unchanged. Reusing the Android project.'
        return
    }

    npx.cmd expo prebuild --platform android --no-install
    if ($LASTEXITCODE -ne 0) { throw 'Expo could not generate the Android project.' }
    Set-Content -LiteralPath $stamp -Value $fingerprint
}
