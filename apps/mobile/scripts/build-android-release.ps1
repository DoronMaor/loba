<#
.SYNOPSIS
Builds the standalone Android release APK without installing it.
.EXAMPLE
.\apps\mobile\scripts\build-android-release.ps1 -ApiUrl https://api.example.com/api/v1
#>
[CmdletBinding()]
param(
    [string]$ApiUrl = $env:EXPO_PUBLIC_LOBA_API_URL,
    [ValidateSet('arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64')]
    [string]$Architecture
)

$ErrorActionPreference = 'Stop'
$buildArgs = @{ ApiUrl = $ApiUrl; BuildOnly = $true }
if ($Architecture) { $buildArgs.Architecture = $Architecture }
& (Join-Path $PSScriptRoot 'install-android-release.ps1') @buildArgs
