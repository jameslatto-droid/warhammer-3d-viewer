param(
    [Parameter(Mandatory = $true)]
    [string]$PortableRoot
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $PortableRoot).Path
$launcher = Join-Path $root 'Start.vbs'
$icon = Join-Path $root 'kenny-logo.ico'
foreach ($file in @($launcher, $icon)) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Required portable file not found: $file" }
}

$desktop = [Environment]::GetFolderPath('DesktopDirectory')
$programs = [Environment]::GetFolderPath('Programs')
if (-not $desktop -or -not $programs) { throw 'Windows could not resolve the current user shortcut folders.' }
$menuFolder = Join-Path $programs 'My3DLibrary'
$shell = New-Object -ComObject WScript.Shell
$target = Join-Path $env:WINDIR 'System32\wscript.exe'
$arguments = "`"$launcher`""
$links = @((Join-Path $desktop 'My3DLibrary.lnk'), (Join-Path $menuFolder 'My3DLibrary.lnk'))

foreach ($path in $links) {
    if (Test-Path -LiteralPath $path) {
        $existing = $shell.CreateShortcut($path)
        if ($existing.TargetPath -ne $target -or $existing.Arguments -ne $arguments) {
            throw "An unrelated shortcut already exists; it was not replaced: $path"
        }
    }
}
New-Item -ItemType Directory -Path $menuFolder -Force | Out-Null
foreach ($path in $links) {
    $link = $shell.CreateShortcut($path)
    $link.TargetPath = $target
    $link.Arguments = $arguments
    $link.WorkingDirectory = $root
    $link.IconLocation = "$icon,0"
    $link.Description = 'My3DLibrary - browse models and plan your next prints'
    $link.Save()
    $saved = $shell.CreateShortcut($path)
    if ($saved.TargetPath -ne $target -or $saved.Arguments -ne $arguments -or $saved.WorkingDirectory -ne $root) {
        throw "Shortcut verification failed: $path"
    }
    Write-Output "Created and verified: $path"
}
