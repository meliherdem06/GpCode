param([switch]$TestPackage)
$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot/../../.."
$env:GPCODE_STORE_TEST = if ($TestPackage) { '1' } else { '0' }
$stage = (Resolve-Path 'dist/windows/win-unpacked').Path
$tools = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" |
    Sort-Object { [version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
if (!$tools) { throw 'Install Windows SDK with MakeAppx.exe' }
foreach ($file in 'GpCode.exe','resources/workbench/client/assets/gpcode-tr.js','resources/tools/codex/bin/codex.exe','resources/runtime/bin/node.exe') {
    if (!(Test-Path "$stage/$file")) { throw "Missing $file. Run npm run win:dir first." }
}
node platforms/windows/store/manifest.cjs $stage
if ($LASTEXITCODE) { throw 'Invalid Store identity' }
Add-Type -AssemblyName System.Drawing
$assets = New-Item -ItemType Directory -Force -Path "$stage/Assets"
$icon = [Drawing.Image]::FromFile((Resolve-Path 'apps/desktop/mobile/gpcode.png').Path)
try {
    foreach ($size in 44,50,150) {
        $name = if ($size -eq 50) { 'StoreLogo' } else { "Square${size}x${size}Logo" }
        $bitmap = [Drawing.Bitmap]::new($size, $size)
        $graphics = [Drawing.Graphics]::FromImage($bitmap)
        try {
            $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $graphics.DrawImage($icon, 0, 0, $size, $size)
            $bitmap.Save("$assets/$name.png", [Drawing.Imaging.ImageFormat]::Png)
        } finally { $graphics.Dispose(); $bitmap.Dispose() }
    }
} finally { $icon.Dispose() }
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$kind = if ($TestPackage) { 'TEST-ONLY' } else { 'Store' }
$out = New-Item -ItemType Directory -Force -Path "dist/msix/$kind"
$package = "$out/GpCode-$kind-$version-x64.msix"
& $tools.FullName pack /o /d $stage /p $package
if ($LASTEXITCODE) { throw 'MakeAppx pack failed' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($package)
try {
    foreach ($file in 'AppxManifest.xml','AppxBlockMap.xml','GpCode.exe','Assets/StoreLogo.png','Assets/Square44x44Logo.png','Assets/Square150x150Logo.png') {
        if (!$zip.GetEntry($file)) { throw "Missing MSIX entry: $file" }
    }
} finally { $zip.Dispose() }
Get-FileHash $package
