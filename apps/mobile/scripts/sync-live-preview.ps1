# Only run this in the dedicated Loba preview clone. Stop with Ctrl+C.
[CmdletBinding()]
param(
    [ValidateRange(5, 3600)]
    [int] $IntervalSeconds = 5,
    [switch] $Once
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$branch = 'loba-live-preview'
$targetRef = "refs/remotes/origin/$branch"
$fetchSpec = 'refs/heads/{0}:{1}' -f $branch, $targetRef
$env:GIT_TERMINAL_PROMPT = '0'

function Assert-PreviewCheckout {
    $current = & git -C $root symbolic-ref --quiet --short HEAD
    if ($LASTEXITCODE -ne 0 -or $current -cne $branch) {
        throw "Not on $branch. Stopped without changing branches."
    }
    $status = & git -C $root status --porcelain=v1 --untracked-files=normal
    if ($LASTEXITCODE -ne 0) { throw 'Could not check the worktree.' }
    if ($status) {
        throw 'The preview checkout has local changes. Review git status before restarting; nothing was reset.'
    }
}

$origin = & git -C $root remote get-url origin
if ($LASTEXITCODE -ne 0 -or $origin -notmatch '^https://github\.com/DoronMaor/loba(?:\.git)?$') {
    throw 'Origin is not the expected Loba GitHub repository. Nothing was fetched.'
}

$delay = $IntervalSeconds
Write-Host "Watching $branch every $IntervalSeconds seconds. Press Ctrl+C to stop."
while ($true) {
    Assert-PreviewCheckout
    & git -C $root fetch --quiet --no-tags --no-recurse-submodules origin $fetchSpec
    if ($LASTEXITCODE -ne 0) {
        if ($Once) { throw 'GitHub fetch failed. No files changed.' }
        $delay = [Math]::Min([Math]::Max(60, $IntervalSeconds), $delay * 2)
        Write-Warning "GitHub fetch failed. Retrying in $delay seconds."
    } else {
        $delay = $IntervalSeconds
        $head = & git -C $root rev-parse --verify HEAD
        if ($LASTEXITCODE -ne 0) { throw 'Could not read the local commit.' }
        $target = & git -C $root rev-parse --verify $targetRef
        if ($LASTEXITCODE -ne 0) { throw 'Could not read the fetched commit.' }

        if ($head -cne $target) {
            & git -C $root merge-base --is-ancestor $head $target
            if ($LASTEXITCODE -ne 0) {
                throw 'The Git histories diverged or the local clone is too shallow. Nothing was reset or rebased.'
            }
            # --no-renames checks both paths if a file moves.
            $changed = & git -C $root -c core.quotePath=false diff --name-only --no-renames $head $target --
            if ($LASTEXITCODE -ne 0) { throw 'Could not inspect the incoming changes.' }
            $needsReview = @($changed | Where-Object {
                $_ -notmatch '^(apps/mobile/(src/|assets/|tests/)|docs/|README\.md$)' -or
                $_ -match '^apps/mobile/assets/branding/'
            })
            if ($needsReview.Count -gt 0) {
                throw ("Preview sync stopped before applying files that may need a restart or rebuild: " + ($needsReview -join ', '))
            }

            Assert-PreviewCheckout
            & git -C $root merge --ff-only --no-edit $target
            if ($LASTEXITCODE -ne 0) { throw 'Fast-forward failed; review git status before restarting.' }
            Write-Host ("[{0:HH:mm:ss}] Synced {1}. Metro can pick up the changes." -f (Get-Date), $target.Substring(0, 8))
        }
    }
    if ($Once) { break }
    Start-Sleep -Seconds $delay
}
