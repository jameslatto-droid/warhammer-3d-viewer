$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

try {
    $port = if ($env:PORT) { [int]$env:PORT } else { 3000 }
    if ($port -lt 1 -or $port -gt 65535) { throw 'PORT must be between 1 and 65535.' }
    $node = Join-Path $root 'runtime\node.exe'
    $bundle = Join-Path $root 'dist\index.js'
    if (-not (Test-Path -LiteralPath $node -PathType Leaf) -or
        -not (Test-Path -LiteralPath $bundle -PathType Leaf)) {
        throw 'Application files are missing. Extract the entire ZIP before launching.'
    }

    $listeners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
    if ($listeners.Count -gt 0) {
        $ids = @($listeners | Select-Object -ExpandProperty OwningProcess -Unique)
        if ($ids.Count -ne 1) { throw "Port $port has multiple listeners." }
        $existing = Get-CimInstance Win32_Process -Filter "ProcessId=$($ids[0])"
        if (-not $existing -or $existing.ExecutablePath -ne $node -or
            -not $existing.CommandLine.Contains($bundle)) {
            throw "Port $port is already used by another application. Close it only if safe, or choose another PORT."
        }
        Start-Process "http://localhost:$port"
        exit 0
    }

    $data = Join-Path $root 'data'
    New-Item -ItemType Directory -Force -Path $data | Out-Null
    $jwtFile = Join-Path $data '.jwt_secret'
    if (-not (Test-Path -LiteralPath $jwtFile)) {
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        [IO.File]::WriteAllText($jwtFile, [Convert]::ToBase64String($bytes))
    }
    $env:NODE_ENV = 'production'
    $env:PORT = [string]$port
    $env:DB_PATH = Join-Path $data 'library-warhammer.db'
    $env:DATA_DIR = $data
    $env:PORTABLE_ROOT = $root
    $env:JWT_SECRET = [IO.File]::ReadAllText($jwtFile).Trim()
    $log = Join-Path $data 'server.log'
    $err = Join-Path $data 'server-err.log'
    $process = Start-Process -FilePath $node -ArgumentList "`"$bundle`"" -WorkingDirectory $root `
        -WindowStyle Hidden -PassThru -RedirectStandardOutput $log -RedirectStandardError $err
    $ready = $false
    for ($i = 0; $i -lt 60 -and -not $ready; $i++) {
        Start-Sleep -Seconds 1
        $process.Refresh()
        if ($process.HasExited) { throw "Server exited during startup. See $err" }
        try {
            $response = Invoke-WebRequest "http://127.0.0.1:$port/api/health" -UseBasicParsing -TimeoutSec 2
            $ready = $response.StatusCode -eq 200
        } catch {
            if ($i -eq 59) { throw "Server did not become ready. See $err" }
        }
    }
    Start-Process "http://localhost:$port"
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) { throw "Server exited with code $($process.ExitCode). See $err" }
} catch {
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show($_.Exception.Message, 'Warhammer Workbench', 0, 16) | Out-Null
    exit 1
}
