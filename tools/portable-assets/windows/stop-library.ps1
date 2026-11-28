$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = if ($env:PORT) { [int]$env:PORT } else { 3000 }
if ($port -lt 1 -or $port -gt 65535) { throw 'PORT must be between 1 and 65535.' }
$listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
if ($listeners.Count -eq 0) {
    Write-Output "Warhammer Workbench is not listening on port $port."
    exit 0
}
$ids = @($listeners | Select-Object -ExpandProperty OwningProcess -Unique)
if ($ids.Count -ne 1) { throw "Port $port has multiple listeners; refusing to stop them." }
$server = Get-CimInstance Win32_Process -Filter "ProcessId=$($ids[0])"
$node = Join-Path $root 'runtime\node.exe'
$bundle = Join-Path $root 'dist\index.js'
$launcherPath = Join-Path $root 'launcher.ps1'
if (-not $server -or $server.ExecutablePath -ne $node -or
    -not $server.CommandLine.Contains($bundle)) {
    throw "The listener on port $port is not this installation; refusing to stop it."
}
$launcher = Get-CimInstance Win32_Process -Filter "ProcessId=$($server.ParentProcessId)"
if (-not $launcher -or $launcher.Name -ne 'powershell.exe' -or
    -not $launcher.CommandLine.Contains($launcherPath)) {
    throw 'The launcher could not be verified; refusing to stop the server.'
}
Stop-Process -Id $launcher.ProcessId
Stop-Process -Id $server.ProcessId
Write-Output 'Warhammer Workbench stopped. Ollama and other applications were not stopped.'
