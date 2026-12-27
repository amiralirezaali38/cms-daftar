param(
  [string]$LicensePublicKey = $env:LICENSE_PUBLIC_KEY,
  [switch]$UseGarble,
  [string]$TargetOS = "linux",
  [string]$TargetArch = "amd64"
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$OutDir = Join-Path $RootDir "dist"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$LdFlags = "-s -w"
if ($LicensePublicKey) {
  $LdFlags = "$LdFlags -X github.com/daftar-fani/backend/internal/license.EmbeddedPublicKey=$LicensePublicKey"
}

$Ext = if ($TargetOS -eq "windows") { ".exe" } else { "" }
$OutFile = Join-Path $OutDir "daftar-fani-server-$TargetOS-$TargetArch$Ext"

Push-Location (Join-Path $RootDir "backend")
try {
  $env:CGO_ENABLED = "0"
  $env:GOOS = $TargetOS
  $env:GOARCH = $TargetArch

  if ($UseGarble) {
    Write-Host "[build] Building obfuscated static binary with garble..."
    garble -literals -tiny build -trimpath -ldflags="$LdFlags" -o $OutFile ./cmd/server
  } else {
    Write-Host "[build] Building stripped static binary with go build..."
    & "C:\Program Files\Go\bin\go.exe" build -trimpath -ldflags="$LdFlags" -o $OutFile ./cmd/server
  }
  Write-Host "[build] Done: $OutFile"
} finally {
  Pop-Location
}
