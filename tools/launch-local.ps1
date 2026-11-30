# Opens one ICY environment locally. -Mode author: your local preview including drafts/private (port 4322, this PC only).
# -Mode public: exactly what visitors would see (fresh public build, port 4380). -Mode phone: public build over Tailscale Serve HTTPS.
param([string]$Page = '/experiments.html', [ValidateSet('author', 'public', 'phone')][string]$Mode = 'author')
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
function Test-Port($p) { try { $c = New-Object Net.Sockets.TcpClient; $c.Connect('127.0.0.1', $p); $c.Close(); $true } catch { $false } }
function Wait-Url($u) { for ($i = 0; $i -lt 90; $i++) { try { Invoke-WebRequest $u -UseBasicParsing -TimeoutSec 2 | Out-Null; return } catch { Start-Sleep 1 } }; throw "Timed out waiting for $u" }
if ($Mode -eq 'author') {
  if (-not (Test-Port 4322)) { Start-Process cmd -ArgumentList '/k', 'title ICY local preview with drafts (close to stop) && node tools\astro.mjs dev --mode author --port 4322 --host 127.0.0.1' -WorkingDirectory $repo }
  $u = "http://127.0.0.1:4322$Page"; Wait-Url $u; Start-Process $u
} elseif ($Mode -eq 'public') {
  if (Test-Port 4380) { throw 'Close the existing process on 4380 before rebuilding the public preview.' }
  Write-Host 'Building the public preview (about 15 seconds)...'
  & node tools\astro.mjs build --outDir .horizon-preview
  if ($LASTEXITCODE -ne 0) { throw 'Public build failed. The preview was not started.' }
  Start-Process cmd -ArgumentList '/k', 'title ICY public preview (close to stop) && node tools\astro.mjs preview --outDir .horizon-preview --port 4380 --host 127.0.0.1' -WorkingDirectory $repo
  $u = "http://127.0.0.1:4380$Page"; Wait-Url $u; Start-Process $u
} else {
  if (Test-Port 4390) { throw 'Close the existing process on 4390 before rebuilding the phone preview.' }
  Get-Command tailscale -ErrorAction Stop | Out-Null
  $statusJson = & tailscale serve status --json
  if ($LASTEXITCODE -ne 0) { throw 'Could not check existing Tailscale Serve settings.' }
  $serveStatus = $statusJson | ConvertFrom-Json
  if (($serveStatus.Web.PSObject.Properties.Name -match ':8443$') -or ($serveStatus.TCP.PSObject.Properties.Name -contains '8443')) {
    throw 'Tailscale port 8443 is already in use. Close the previous ICY Serve session or choose an unused Serve port.'
  }
  Write-Host 'Building the public preview for your phone...'
  & node tools\astro.mjs build --outDir .icy-phone-preview
  if ($LASTEXITCODE -ne 0) { throw 'Public build failed. The preview was not started.' }
  Start-Process cmd -ArgumentList '/k', 'title ICY phone preview (close to stop) && node tools\device-preview.mjs' -WorkingDirectory $repo
  Wait-Url 'http://127.0.0.1:4390/'
  Write-Host 'Open the HTTPS address below on your phone. Add /horizon.html to go straight to the shore.'
  & tailscale serve --https=8443 http://127.0.0.1:4390
  if ($LASTEXITCODE -ne 0) { throw 'Tailscale Serve could not start. Check your tailnet HTTPS settings.' }
}
