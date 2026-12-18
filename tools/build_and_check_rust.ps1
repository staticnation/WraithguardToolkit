<#
.SYNOPSIS
    Builds the cell viewer and runs every Rust check CI runs, in CI's order.

.DESCRIPTION
    The Rust side of the preflight (PREFLIGHT.md, section 1). Steps:

        viewer      cargo build --release in viewer-shell/        (the program)
        viewcore    cargo test  viewer-shell/viewcore/            (the viewer's engine)
        luacore     cargo test  viewer-shell/luacore/             (OpenMW Lua, with the Teal checks)
        ordercore   cargo test  viewer-shell/ordercore/           (the openmw.cfg reader)
        conflicts   cargo test  viewer-shell/conflictcore/        (record and loose-file conflicts)
        tools       cargo test  viewer-shell/toolscore/           (the Tools page: lint, ...)
        land        cargo test  viewer-shell/landcore/            (Merge Settings, Merge Lands as it moves)
        cli         cargo test  viewer-shell/cli/                 (the wraithguard command line, against the cases from the Python's last build)
        editcore    cargo test  viewer-shell/editcore/            (the Editor's backend)
        gardenfell  cargo test  viewer-shell/gardenfell-g7/ + our tests in viewer-shell/gardenfell/
                    (G7's tes3 crate against Gardenfell's readers; patches 0004, 0007, 0008)
        meshopt     cargo test  viewer-shell/meshopt-port/        (meshoptimizer's ports, against the C++'s values)
        physics     cargo test  viewer-shell/physcore/            (the Editor's Physics drop, Rapier)
        mcp         cargo test  viewer-shell/mcp/ (plain, then --features http), then cargo build --release --features http
                    (the MCP server, viewer-shell/target/release/wraithguard-mcp.exe)
        commands    cargo build + test viewer-shell/check-commands/  (the viewer's commands, without Tauri; every command registered)
        check       cargo build viewer-shell/check/
        clippy      cargo clippy on luacore, ordercore, conflictcore, toolscore, landcore, cli, editcore, gardenfell-g7, meshopt-port, physcore, imgcore, mcp (plain and with --features http), viewcore, check-commands and the viewer
                    (a warning fails it, as in CI; -ClippyReport only lists them)
        pages       wg-view-serve + node boot.js, cell and mesh   (only with -Pages; needs Node 22)

    Every step runs even if an earlier one fails, and a table at the end says which
    passed. The exit code is 1 if any failed, so it can gate a push.

.PARAMETER Pages
    Also run the viewer page boot tests. Needed after changing viewer-shell/ui/ or
    the viewer's commands.

.PARAMETER SkipViewer
    Skip the release build of the viewer (the slowest step) when you only want the checks.

.PARAMETER ClippyReport
    List clippy's warnings without failing the step (every lint capped at a warning).
    By default the step is strict (-D warnings), as CI's is.

.PARAMETER Only
    Run just the named steps, e.g. -Only viewcore,cli

.PARAMETER Clean
    First trim viewer-shell/target: in each build profile, only the newest copy of each test
    program and binary is kept (cargo leaves the old ones behind, one per build of a changed
    crate, and they add up to many gigabytes), and the incremental caches are removed (cargo
    makes them again). With -Only clean nothing else runs.

.EXAMPLE
    .\tools\build_and_check_rust.ps1
    Build the viewer and run the Rust checks.

.EXAMPLE
    .\tools\build_and_check_rust.ps1 -Pages
    The same, plus the page boot tests.
#>
[CmdletBinding()]
param(
    [switch]$Pages,
    [switch]$SkipViewer,
    [switch]$ClippyReport,
    [ValidateSet('viewer', 'viewcore', 'luacore', 'ordercore', 'conflicts', 'tools', 'land', 'cli', 'editcore', 'gardenfell', 'meshopt', 'physics', 'mcp', 'commands', 'check', 'clippy', 'pages', 'clean')]
    [string[]]$Only,
    [switch]$Clean
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo

# Node and cargo print UTF-8; Windows PowerShell decodes program output with the
# console's code page (437/850), which garbles anything non-ASCII. Read it as UTF-8.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    throw "Rust is not installed (no 'cargo' on PATH). Install it from https://rustup.rs, open a new window, and run this again."
}

function Invoke-Native {
    # Run a program; return $true when it exits 0. Its output goes to the console
    # (Out-Host), not into this function's return value.
    param([string]$Exe, [string[]]$Arguments)
    & $Exe @Arguments | Out-Host
    return ($LASTEXITCODE -eq 0)
}

function Invoke-PageTests {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        Write-Host "  Node is not installed (needs Node 22)" -ForegroundColor Red
        return $false
    }
    # The `serve` profile (viewer-shell/Cargo.toml): the binary is viewer-shell/target/serve/wg-view-serve.
    $ok = Invoke-Native cargo @('build', '--profile', 'serve', '--manifest-path', 'viewer-shell/check-commands/Cargo.toml', '--bin', 'wg-view-serve')
    if (-not $ok) { return $false }
    Push-Location 'viewer-shell/ui/tests'
    try {
        if (-not (Invoke-Native npm @('install', '--no-audit', '--no-fund'))) { return $false }
        Write-Host "  - the Editor's windows (editor/*.test.js)" -ForegroundColor Cyan
        if (-not (Invoke-Native node @('editor/run.js'))) { return $false }
        Write-Host "  - cell viewer page" -ForegroundColor Cyan
        if (-not (Invoke-Native node @('boot.js'))) { return $false }
        Write-Host "  - mesh viewer page" -ForegroundColor Cyan
        $env:WG_MESH_VIEW = '1'
        try {
            return (Invoke-Native node @('boot.js'))
        } finally {
            Remove-Item Env:WG_MESH_VIEW -ErrorAction SilentlyContinue
        }
    } finally {
        Pop-Location
    }
}

function Invoke-Clean {
    # Static 2026-11-23: viewer-shell/target grew to 16 GB, most of it test programs and
    # binaries from earlier builds (name-<16 hex digits>, and their .pdb on Windows). The newest
    # of each name is kept; the incremental caches go (cargo rebuilds them as it needs).
    $target = 'viewer-shell/target'
    if (-not (Test-Path $target)) { Write-Host "  nothing to clean ($target is not there)"; return $true }
    $freed = 0L
    $profiles = Get-ChildItem $target -Directory | ForEach-Object {
        $_
        Get-ChildItem $_.FullName -Directory -ErrorAction SilentlyContinue | Where-Object { Test-Path (Join-Path $_.FullName 'deps') }
    } | Where-Object { Test-Path (Join-Path $_.FullName 'deps') }
    foreach ($p in $profiles) {
        $deps = Join-Path $p.FullName 'deps'
        $groups = Get-ChildItem $deps -File -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -match '^(.+)-[0-9a-f]{16}(\.exe|\.pdb)?$' } |
            Group-Object { ($_.Name -replace '-[0-9a-f]{16}', '') }
        foreach ($g in $groups) {
            $g.Group | Sort-Object LastWriteTime -Descending | Select-Object -Skip 1 | ForEach-Object {
                $freed += $_.Length
                Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue
            }
        }
        $inc = Join-Path $p.FullName 'incremental'
        if (Test-Path $inc) {
            $freed += (Get-ChildItem $inc -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
            Remove-Item $inc -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
    Write-Host ("  freed {0:N1} GB" -f ($freed / 1GB)) -ForegroundColor Cyan
    return $true
}

function Invoke-Clippy {
    # Our own crates only (the forks and dependencies are not linted). Strict by default,
    # as CI is; -ClippyReport caps every lint at a warning so the step lists them and
    # passes. The lints this code base allows are in each crate's [lints.clippy].
    $lint = $(if ($ClippyReport) { @('--cap-lints', 'warn') } else { @('-D', 'warnings') })
    $ok = $true
    foreach ($m in @('viewer-shell/luacore/Cargo.toml', 'viewer-shell/ordercore/Cargo.toml', 'viewer-shell/conflictcore/Cargo.toml', 'viewer-shell/toolscore/Cargo.toml', 'viewer-shell/landcore/Cargo.toml', 'viewer-shell/cli/Cargo.toml', 'viewer-shell/editcore/Cargo.toml', 'viewer-shell/gardenfell-g7/Cargo.toml', 'viewer-shell/meshopt-port/Cargo.toml', 'viewer-shell/physcore/Cargo.toml', 'viewer-shell/imgcore/Cargo.toml', 'viewer-shell/mcp/Cargo.toml', 'viewer-shell/viewcore/Cargo.toml',
                     'viewer-shell/check-commands/Cargo.toml', 'viewer-shell/Cargo.toml')) {
        Write-Host "  - clippy $m" -ForegroundColor Cyan
        if (-not (Invoke-Native cargo (@('clippy', '--all-targets', '--manifest-path', $m, '--') + $lint))) { $ok = $false }
    }
    # The MCP server again with its HTTP transport, as CI does.
    Write-Host "  - clippy viewer-shell/mcp/Cargo.toml (--features http)" -ForegroundColor Cyan
    if (-not (Invoke-Native cargo (@('clippy', '--all-targets', '--features', 'http', '--manifest-path', 'viewer-shell/mcp/Cargo.toml', '--') + $lint))) { $ok = $false }
    return $ok
}

$steps = [ordered]@{
    viewer   = @{ Label = 'viewer release build';        Run = { Invoke-Native cargo @('build', '--release', '--manifest-path', 'viewer-shell/Cargo.toml') } }
    viewcore = @{ Label = 'viewcore tests';              Run = { Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/viewcore/Cargo.toml') } }
    luacore  = @{ Label = 'luacore tests';               Run = { Invoke-Native cargo @('test', '--features', 'teal', '--manifest-path', 'viewer-shell/luacore/Cargo.toml') } }
    ordercore = @{ Label = 'ordercore tests';            Run = { Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/ordercore/Cargo.toml') } }
    conflicts = @{ Label = 'conflictcore tests';         Run = { Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/conflictcore/Cargo.toml') } }
    tools     = @{ Label = 'toolscore tests';            Run = { Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/toolscore/Cargo.toml') } }
    land      = @{ Label = 'landcore tests';             Run = { Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/landcore/Cargo.toml') } }
    cli       = @{ Label = 'command line tests';         Run = { Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/cli/Cargo.toml') } }
    editcore = @{ Label = 'editcore tests';              Run = { Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/editcore/Cargo.toml') } }
    gardenfell = @{ Label = 'gardenfell-g7 + carried patches tests'; Run = {
        (Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/gardenfell-g7/Cargo.toml')) -and
        (Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/gardenfell/Cargo.toml', '-p', 'gardenfell-world', '--test', 'wraithguard')) -and
        (Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/gardenfell/Cargo.toml', '-p', 'gardenfell-install', '--test', 'wraithguard_weather')) -and
        (Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/gardenfell/Cargo.toml', '-p', 'gardenfell-bsa', '--test', 'wraithguard_bsa')) -and
        (Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/gardenfell/Cargo.toml', '-p', 'gardenfell-install', '--test', 'wraithguard_providers')) -and
        (Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/gardenfell/Cargo.toml', '-p', 'gardenfell-nif', '--lib')) } }
    meshopt  = @{ Label = 'meshopt-port tests';          Run = { Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/meshopt-port/Cargo.toml') } }
    physics  = @{ Label = 'physcore tests';              Run = { Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/physcore/Cargo.toml') } }
    mcp      = @{ Label = 'mcp tests and release build'; Run = {
        (Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/mcp/Cargo.toml')) -and
        (Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/mcp/Cargo.toml', '--features', 'http')) -and
        (Invoke-Native cargo @('build', '--release', '--manifest-path', 'viewer-shell/mcp/Cargo.toml', '--features', 'http')) } }
    commands = @{ Label = 'check-commands build and tests'; Run = {
        (Invoke-Native cargo @('build', '--manifest-path', 'viewer-shell/check-commands/Cargo.toml')) -and
        (Invoke-Native cargo @('test', '--manifest-path', 'viewer-shell/check-commands/Cargo.toml')) } }
    check    = @{ Label = 'check build';                 Run = { Invoke-Native cargo @('build', '--manifest-path', 'viewer-shell/check/Cargo.toml') } }
    clippy   = @{ Label = $(if ($ClippyReport) { 'clippy (report)' } else { 'clippy' }); Run = { Invoke-Clippy } }
    pages    = @{ Label = 'page boot tests (cell, mesh)'; Run = { Invoke-PageTests } }
    clean    = @{ Label = 'trim viewer-shell/target'; Run = { Invoke-Clean } }
}

if ($Only) {
    $wanted = $Only
} else {
    $wanted = @('viewer', 'viewcore', 'luacore', 'ordercore', 'conflicts', 'tools', 'land', 'cli', 'editcore', 'gardenfell', 'meshopt', 'physics', 'mcp', 'commands', 'check', 'clippy')
    if ($SkipViewer) { $wanted = $wanted | Where-Object { $_ -ne 'viewer' } }
    if ($Pages) { $wanted += 'pages' }
}
# -Clean: the trim before anything else is built.
if ($Clean -and $wanted -notcontains 'clean') { $wanted = @('clean') + $wanted }

# Cargo reports progress on stderr; don't let Windows PowerShell treat that as an error.
$ErrorActionPreference = 'Continue'

$results = @()
$order = @('clean') + @($steps.Keys | Where-Object { $_ -ne 'clean' })
foreach ($name in $order) {
    if ($wanted -notcontains $name) { continue }
    $step = $steps[$name]
    Write-Host ""
    Write-Host "== $($step.Label) ==" -ForegroundColor Yellow
    $timer = [System.Diagnostics.Stopwatch]::StartNew()
    $ok = [bool](& $step.Run)
    $timer.Stop()
    $results += [pscustomobject]@{
        Step   = $step.Label
        Result = $(if ($ok) { 'passed' } else { 'FAILED' })
        Time   = '{0:mm\:ss}' -f $timer.Elapsed
    }
}

Write-Host ""
$results | Format-Table -AutoSize
$failed = @($results | Where-Object { $_.Result -eq 'FAILED' })
if ($failed.Count -gt 0) {
    Write-Host "$($failed.Count) step(s) failed -- scroll up for the first error." -ForegroundColor Red
    exit 1
}
Write-Host "All Rust steps passed." -ForegroundColor Green
