# Starts OrganizeMe (backend and frontend) if it is not running yet, then opens it in the browser.
# The two servers run in minimised windows. Close those windows to stop the app.

$root = Split-Path -Parent $PSScriptRoot
$url = 'http://localhost:5174'

function Test-Port($port) {
  [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-Port($port, $seconds = 60) {
  $until = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $until) {
    if (Test-Port $port) { return $true }
    Start-Sleep -Milliseconds 400
  }
  return $false
}

if (-not (Test-Port 3001)) {
  Start-Process cmd.exe -ArgumentList '/k', 'title OrganizeMe backend && npm start' -WorkingDirectory (Join-Path $root 'backend') -WindowStyle Minimized
}
if (-not (Test-Port 5174)) {
  Start-Process cmd.exe -ArgumentList '/k', 'title OrganizeMe frontend && npm run dev' -WorkingDirectory (Join-Path $root 'frontend') -WindowStyle Minimized
}

if ((Wait-Port 3001) -and (Wait-Port 5174)) {
  Start-Process $url
} else {
  Add-Type -AssemblyName PresentationFramework
  [void][System.Windows.MessageBox]::Show('OrganizeMe did not start within a minute. Open the minimised windows to see the error.', 'OrganizeMe')
}
