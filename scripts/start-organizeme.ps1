# Starts OrganizeMe (backend and frontend) if it is not running yet, then opens it in the browser.
# The two servers run in minimised windows. Close those windows to stop the app.
# What happened is written to scripts/start.log, which helps when nothing seems to start.

$root = Split-Path -Parent $PSScriptRoot
$url = 'http://localhost:5391'
$log = Join-Path $PSScriptRoot 'start.log'

function Write-Log($text) {
  "$(Get-Date -Format 's')  $text" | Add-Content -Path $log -Encoding utf8
}

function Test-Port($port) {
  [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-Port($port, $seconds = 90) {
  $until = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $until) {
    if (Test-Port $port) { return $true }
    Start-Sleep -Milliseconds 400
  }
  return $false
}

function Start-Server($name, $folder, $command, $port) {
  if (Test-Port $port) { Write-Log "$name already runs on port $port"; return }
  # cmd /k keeps the window open, so an error message stays readable
  Write-Log "starting $name in $folder"
  Start-Process cmd.exe -ArgumentList '/k', "title OrganizeMe $name && $command" -WorkingDirectory (Join-Path $root $folder) -WindowStyle Minimized
}

try {
  if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'npm was not found. Install Node.js from https://nodejs.org and try again.' }
  foreach ($folder in 'backend', 'frontend') {
    if (-not (Test-Path (Join-Path $root "$folder\node_modules"))) { throw "The packages of the $folder are not installed. Run npm install in the $folder folder." }
  }

  Start-Server 'backend' 'backend' 'npm start' 3001
  Start-Server 'frontend' 'frontend' 'npm run dev' 5391

  if ((Wait-Port 3001) -and (Wait-Port 5391)) {
    Write-Log "up, opening $url"
    Start-Process $url
  } else {
    throw 'OrganizeMe did not start within 90 seconds. Open the two minimised windows to see the error.'
  }
} catch {
  Write-Log "failed: $($_.Exception.Message)"
  Add-Type -AssemblyName PresentationFramework
  [void][System.Windows.MessageBox]::Show("$($_.Exception.Message)`n`nDetails: $log", 'OrganizeMe')
}
