$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
Set-Location "$PSScriptRoot/../../.."
$root = Join-Path $PWD ".native/tools"
New-Item -ItemType Directory -Force -Path $root | Out-Null
function Get-VerifiedArchive($Url, $Name, $Hash) {
    $out = ".native/$Name"
    curl.exe --fail --location --retry 3 --output $out $Url
    if ($LASTEXITCODE -ne 0) { throw "Cannot download $Name" }
    $algorithm = [System.Security.Cryptography.SHA256]::Create()
    $stream = [IO.File]::OpenRead((Join-Path $PWD $out))
    try {
        $actual = [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-', '')
    } finally {
        $stream.Dispose()
        $algorithm.Dispose()
    }
    if ($actual -ne $Hash) {
        throw "Download or checksum failed for $Name"
    }
}
Get-VerifiedArchive 'https://registry.npmjs.org/@openai/codex/-/codex-0.177.4-win32-x64.tgz' 'codex.tgz' '1974a4c0f4d21b92f01a957c4f98b638abf82c98232c66830743048e4dcbffb1'
Get-VerifiedArchive 'https://github.com/git-for-windows/git/releases/download/v2.56.1.windows.2/MinGit-2.56.1.2-64-bit.zip' 'git.zip' 'e9a9cad9be796c049d2bf709aadb728d85615011675b8e0c67548bda66f30d28'
foreach ($name in 'git','codex') {
    if (Test-Path "$root/$name") { Remove-Item -Recurse -Force "$root/$name" }
    New-Item -ItemType Directory -Path "$root/$name" | Out-Null
}
tar.exe -xf .native/codex.tgz -C "$root/codex" --strip-components 3 package/vendor/x86_64-pc-windows-msvc
if ($LASTEXITCODE -ne 0) { throw 'Codex extraction failed' }
tar.exe -xf .native/git.zip -C "$root/git"
if ($LASTEXITCODE -ne 0) { throw 'Git extraction failed' }
Copy-Item platforms/windows/build/Codex-*.txt "$root/codex/"
Copy-Item platforms/windows/build/ThirdParty.txt $root
foreach ($exe in 'codex/bin/codex.exe','git/cmd/git.exe') {
    & "$root/$exe" --version
    if ($LASTEXITCODE -ne 0) { throw "Cannot run $exe" }
}
Get-VerifiedArchive 'https://registry.npmjs.org/node-win-x64/-/node-win-x64-24.22.3.tgz' 'win-node.tgz' 'e284d488d0c7ed4cac1661a5af10a034e42a112689b329f4d0e2551e868462fd'
Get-VerifiedArchive 'https://github.com/pingdotgg/t3code/releases/download/v0.1.16/t3-0.1.16-win32-x64.zip' 'win-t3.zip' '44af39d648fccec3ae5a5c9163d527432052812bd8025c774202f0db70012219'
$runtime = ".native/win-runtime"
if (Test-Path $runtime) { Remove-Item -Recurse -Force $runtime }
New-Item -ItemType Directory -Force "$runtime/runtime","$runtime/workbench" | Out-Null
tar.exe -xf .native/win-node.tgz -C "$runtime/runtime" --strip-components 1 package/bin/node.exe
if ($LASTEXITCODE -ne 0) { throw 'Node extraction failed' }
tar.exe -xf .native/win-t3.zip -C "$runtime/workbench" --strip-components 1
if ($LASTEXITCODE -ne 0) { throw 'Workspace extraction failed' }
Copy-Item LICENSE-T3-Code "$runtime/workbench/LICENSE"
$fx = "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319"
$source = (Resolve-Path 'platforms/windows/ComputerUse.cs').Path
$wpf = Join-Path $fx 'WPF'
$output = Join-Path $root 'GpComputerUse.exe'
& "$fx/csc.exe" /nologo /target:exe /platform:x64 "/out:$output" "/reference:$wpf\WindowsBase.dll" "/reference:$wpf\UIAutomationClient.dll" "/reference:$wpf\UIAutomationTypes.dll" /reference:System.Drawing.dll /reference:System.Web.Extensions.dll "$source"
if ($LASTEXITCODE -ne 0) { throw 'Computer Use helper compilation failed' }
