<#
.SYNOPSIS
Starts Expo Metro through a tunnel for the Loba Android development client.
.EXAMPLE
.\apps\mobile\scripts\run-android-tunnel.ps1 -ApiUrl https://api.example.com/api/v1 -InstallDevClient
.EXAMPLE
.\apps\mobile\scripts\run-android-tunnel.ps1 -ApiUrl https://api.example.com/api/v1
.EXAMPLE
.\apps\mobile\scripts\run-android-tunnel.ps1 --ngrok -ApiPort 8080
#>
[CmdletBinding(PositionalBinding = $false)]
param(
    [string]$ApiUrl = $env:EXPO_PUBLIC_LOBA_API_URL,
    [ValidateRange(1024, 65535)]
    [int]$Port = 8082,
    [ValidateRange(1, 65535)]
    [int]$ApiPort = 8080,
    [switch]$Ngrok,
    [switch]$InstallDevClient,
    [switch]$Clear,
    [Parameter(ValueFromRemainingArguments)]
    [string[]]$Options
)

$ErrorActionPreference = 'Stop'
$mobileDir = Split-Path -Parent $PSScriptRoot
foreach ($option in $Options) {
    if ($option -ne '--ngrok') { throw "Unknown argument: $option" }
    $Ngrok = $true
}

if ($Ngrok) {
    if ($InstallDevClient -or $PSBoundParameters.ContainsKey('ApiUrl')) {
        throw 'Use --ngrok with the installed development client and the local API port (-ApiPort).'
    }
} else {
    $uri = $null
    if (-not [Uri]::TryCreate($ApiUrl, [UriKind]::Absolute, [ref]$uri) -or $uri.Scheme -ne 'https' -or
        -not $uri.AbsolutePath.TrimEnd('/').EndsWith('/api/v1') -or $uri.Query -or $uri.Fragment -or $uri.UserInfo) {
        throw 'Pass -ApiUrl with an HTTPS backend URL ending in /api/v1, or use --ngrok for the local API.'
    }
    $ApiUrl = $uri.AbsoluteUri.TrimEnd('/')
}
if (-not (Test-Path -LiteralPath (Join-Path $mobileDir 'node_modules\expo-dev-client\package.json'))) {
    throw "Run npm.cmd ci in $mobileDir to install the Expo development client."
}
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    throw "Port $Port is in use. Stop that Metro instance or choose another port with -Port."
}

$previousApiUrl = $env:EXPO_PUBLIC_LOBA_API_URL
$previousApiToken = $env:EXPO_PUBLIC_LOBA_API_TOKEN
$previousJavaHome = $env:JAVA_HOME
$ngrokProcess = $null
Push-Location -LiteralPath $mobileDir
try {
    if ($Ngrok) {
        $ngrokExe = (Get-Command ngrok.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
        if (-not $ngrokExe) {
            $npmShim = Get-Command ngrok.cmd -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($npmShim) {
                $ngrokExe = Join-Path (Split-Path -Parent $npmShim.Source) 'node_modules\ngrok\bin\ngrok.exe'
            }
        }
        if (-not $ngrokExe -or -not (Test-Path -LiteralPath $ngrokExe)) {
            throw 'Install and authenticate the ngrok agent on this computer before using --ngrok.'
        }
        if (Get-NetTCPConnection -LocalPort 4040 -State Listen -ErrorAction SilentlyContinue) {
            throw 'Port 4040 is in use. Stop the existing ngrok agent before starting this tunnel.'
        }

        $upstream = "http://127.0.0.1:$ApiPort"
        try {
            Invoke-RestMethod "$upstream/api/v1/health" -TimeoutSec 3 | Out-Null
        } catch {
            throw "Start the local Go backend on port $ApiPort before using --ngrok, or pass its host port with -ApiPort."
        }

        if (-not $env:EXPO_PUBLIC_LOBA_API_TOKEN -and (Get-Command docker -ErrorAction SilentlyContinue)) {
            $containers = & docker ps --filter 'label=com.docker.compose.service=api' --format '{{.ID}} {{.Ports}}' 2>$null
            if ($LASTEXITCODE -eq 0) {
                $apiContainer = $containers | Where-Object { $_ -match "(?:^|\s)127\.0\.0\.1:${ApiPort}->8080/tcp(?:,|$)" } |
                    Select-Object -First 1
                if ($apiContainer) {
                    $containerId = ($apiContainer -split ' ', 2)[0]
                    $containerEnv = & docker inspect --format '{{json .Config.Env}}' $containerId 2>$null
                    if ($LASTEXITCODE -eq 0) {
                        $entries = ConvertFrom-Json -InputObject $containerEnv
                        $tokenEntry = $entries | Where-Object { $_ -like 'LOBA_DEV_API_TOKEN=*' } | Select-Object -First 1
                        if ($tokenEntry) {
                            $env:EXPO_PUBLIC_LOBA_API_TOKEN = $tokenEntry.Substring('LOBA_DEV_API_TOKEN='.Length)
                        }
                    }
                }
            }
        }
        $headers = @{}
        if ($env:EXPO_PUBLIC_LOBA_API_TOKEN) {
            $headers.Authorization = "Bearer $env:EXPO_PUBLIC_LOBA_API_TOKEN"
        }
        try {
            Invoke-RestMethod "$upstream/api/v1/stops?limit=1" -Headers $headers -TimeoutSec 10 | Out-Null
        } catch {
            if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 401) {
                throw 'The Go API rejected the development token. Set EXPO_PUBLIC_LOBA_API_TOKEN to the value used by the local backend, then rerun.'
            }
            throw 'The local station endpoint failed. Check the Go API and its active transit dataset before starting the tunnel.'
        }

        $ngrokProcess = Start-Process -FilePath $ngrokExe -ArgumentList @('http', $upstream, '--inspect=false') -WindowStyle Hidden -PassThru
        $deadline = [DateTime]::UtcNow.AddSeconds(20)
        $tunnel = $null
        while (-not $ngrokProcess.HasExited -and [DateTime]::UtcNow -lt $deadline) {
            try {
                $tunnels = Invoke-RestMethod 'http://127.0.0.1:4040/api/tunnels' -TimeoutSec 2
                $tunnel = $tunnels.tunnels | Where-Object {
                    $_.public_url -like 'https://*' -and $_.config.addr -eq $upstream
                } | Select-Object -First 1
            } catch {
                # The agent's local API may not be listening yet.
            }
            if ($tunnel) { break }
            Start-Sleep -Milliseconds 250
        }
        if (-not $tunnel) {
            throw 'ngrok did not open an HTTPS tunnel. Check your ngrok authentication and ensure the agent web interface uses 127.0.0.1:4040.'
        }
        $ApiUrl = $tunnel.public_url.TrimEnd('/') + '/api/v1'
        Write-Host "Forwarding the local Go API on port $ApiPort through ngrok."
    }
    $env:EXPO_PUBLIC_LOBA_API_URL = $ApiUrl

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
    if ($ngrokProcess -and -not $ngrokProcess.HasExited) {
        Stop-Process -InputObject $ngrokProcess -ErrorAction SilentlyContinue
    }
    Pop-Location
    $env:EXPO_PUBLIC_LOBA_API_URL = $previousApiUrl
    $env:EXPO_PUBLIC_LOBA_API_TOKEN = $previousApiToken
    $env:JAVA_HOME = $previousJavaHome
}
