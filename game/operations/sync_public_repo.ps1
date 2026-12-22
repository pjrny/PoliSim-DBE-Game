# Sync the verified playable core of PoliSim-DBE to the public pjrny/PoliSim-Game repo.
# Run AFTER release gates pass. Never copy observatory/audits/formal/operations/research.
# Usage: powershell -File game/operations/sync_public_repo.ps1 [-Version "0.8.4"]
param(
  [string]$PublicRepo = "https://github.com/pjrny/PoliSim-Game.git",
  [string]$Version = "",
  [string]$Staging = "$env:TEMP\polisim-public-sync"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)   # repo root (contains game/)
$Core = @(
  "index.html", "style.css", "js",
  "game/index.html", "game/js", "game/css", "game/data",
  "README.md", "LICENSE"
)

# Gate: engine.js and data.js must match the protected production hashes before publishing.
$expected = @{
  "game/js/engine.js" = "ff4605c1c8eafc7bb058c5724409fc7a7a66ba555438d18369cfc5218b3decfb"
  "game/js/data.js"   = "a49404b1cfd491db52229a412a409e552e1b2607594ff1bf6769ff8a3130fb6b"
}
foreach ($rel in $expected.Keys) {
  $actual = (Get-FileHash (Join-Path $Root $rel) -Algorithm SHA256).Hash.ToLower()
  if ($actual -ne $expected[$rel]) {
    throw "Gate FAILED: $rel sha256 $actual != expected $($expected[$rel]). Update the expected hash only after a deliberate release decision."
  }
}

if (Test-Path $Staging) { Remove-Item -Recurse -Force $Staging }
git clone --depth 1 $PublicRepo $Staging
foreach ($item in $Core) {
  $src = Join-Path $Root $item
  $dst = Join-Path $Staging $item
  if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }
  Copy-Item -Recurse $src $dst
}
Push-Location $Staging
git add -A
git -c user.name="pjrny" -c user.email="pjrny@users.noreply.github.com" commit -m "Sync verified core from private dev repo (engine $((Get-FileHash (Join-Path $Root 'game/js/engine.js') -Algorithm SHA256).Hash.Substring(0,8)))"
git push origin HEAD:main
if ($Version -ne "") {
  git tag -a "v$Version" -m "PoliSim-DBE v$Version public core"
  git push origin "v$Version"
  Write-Output "Public download: https://github.com/pjrny/PoliSim-Game/archive/refs/tags/v$Version.zip"
}
Pop-Location
Remove-Item -Recurse -Force $Staging
Write-Output "Sync complete."
