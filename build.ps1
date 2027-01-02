# Build an offline edition with the official Blood compiler and PowerShell.
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    if (-not (Get-Command blood -ErrorAction SilentlyContinue)) {
        $env:Path += ';' + [Environment]::GetEnvironmentVariable('Path','User')
    }
    if (-not $env:BLOOD_CC) {
        $env:BLOOD_CC = [Environment]::GetEnvironmentVariable('BLOOD_CC','User')
    }
    blood check
    if ($LASTEXITCODE) {throw 'Blood check failed'}
    blood test
    if ($LASTEXITCODE) {throw 'Tests failed'}
    blood build amber --target wasm32-unknown-unknown --emit cdylib -o game.wasm
    if ($LASTEXITCODE) {throw 'Wasm build failed'}
    function Read-AmberText([string]$name) {
        return [IO.File]::ReadAllText((Join-Path $PSScriptRoot $name),[Text.Encoding]::UTF8)
    }
    function Read-AmberData([string]$name) {
        return [Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $PSScriptRoot $name)))
    }
    $styles = 'style','board','party','crown','gardens','loader' | ForEach-Object { Read-AmberText "web/$_.css" }
    $page = (Read-AmberText 'web/layout.html').Replace('/*THEME*/', ($styles -join "`n"))
    $page = $page.Replace('/*ICONS*/', (Read-AmberText 'web/icons.js'))
    $page = $page.Replace('/*LOADER*/', (Read-AmberText 'web/loader.js'))
    $scripts = 'party','crown','gardens','map','board' | ForEach-Object { Read-AmberText "web/$_.js" }
    $page = $page.Replace('/*RULES*/', ($scripts -join "`n"))
    $page = $page.Replace('/*WASM*/', (Read-AmberData 'game.wasm'))
    foreach($asset in 'arena','valley','north','ice','portraits','kipet','allies','recruits','crown','caldera','monsters','gardens','terrace','court'){
        $page = $page.Replace('/*'+$asset.ToUpperInvariant()+'*/','data:image/png;base64,'+(Read-AmberData "art/$asset.png"))
    }
    [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'index.html'),$page.Replace("`r`n","`n"),[Text.UTF8Encoding]::new($false))
    Write-Host 'Open index.html in your browser.'
} finally {Pop-Location}
