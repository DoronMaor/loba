# Run in a local PowerShell window. This script does not deploy containers.
$ErrorActionPreference = 'Stop'
$endpoint = Read-Host 'Grafana Cloud OTLP base endpoint (https://...grafana.net/otlp)'
$instance = Read-Host 'Grafana Cloud OTLP instance ID'
if ($endpoint -notmatch '^https://otlp-(gateway|endpoint)-[a-z0-9-]+\.(grafana\.net|grafana\.com)/otlp/?$' -or $instance -notmatch '^\d+$') {
    throw 'Use the OTLP endpoint and numeric instance ID shown in Grafana Cloud OpenTelemetry settings.'
}

$directory = Join-Path $env:LOCALAPPDATA 'Loba\telemetry'
$tokenPath = Join-Path $directory 'grafana-cloud-logs-token'
if (Test-Path -LiteralPath $tokenPath) {
    throw "A token file already exists at $tokenPath."
}

New-Item -ItemType Directory -Force -Path $directory | Out-Null
$identity = [Security.Principal.WindowsIdentity]::GetCurrent().User
$acl = Get-Acl -LiteralPath $directory
$acl.SetAccessRuleProtection($true, $false)
foreach ($rule in $acl.GetAccessRules($true, $false, [Security.Principal.SecurityIdentifier])) {
    $acl.RemoveAccessRuleSpecific($rule)
}
foreach ($sid in @($identity, [Security.Principal.SecurityIdentifier]::new('S-1-5-18'))) {
    $rule = [Security.AccessControl.FileSystemAccessRule]::new(
        $sid, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow'
    )
    $acl.AddAccessRule($rule)
}
Set-Acl -LiteralPath $directory -AclObject $acl

$token = Read-Host 'Stack-scoped logs:write token (hidden)' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($token)
try {
    $value = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    if ($value -notmatch '^\S+$') {
        throw 'Enter the raw token without whitespace.'
    }
    [IO.File]::WriteAllText($tokenPath, $value)
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    $token.Dispose()
    Remove-Variable value -ErrorAction SilentlyContinue
}

$normalizedPath = $tokenPath.Replace('\', '/')
$configPath = Join-Path $directory 'grafana.env'
[IO.File]::WriteAllLines($configPath, @(
    "GRAFANA_CLOUD_OTLP_ENDPOINT=$($endpoint.TrimEnd('/'))"
    "GRAFANA_CLOUD_INSTANCE_ID=$instance"
    "LOBA_GRAFANA_LOGS_TOKEN_FILE='$normalizedPath'"
))
Write-Output "Saved Grafana settings in $directory. The token is separate from the Compose environment file."
