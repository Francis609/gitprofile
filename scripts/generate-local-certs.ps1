$ErrorActionPreference = 'Stop'
$certDirectory = Join-Path (Get-Location) '.local-certs'
New-Item -ItemType Directory -Force -Path $certDirectory | Out-Null

$openssl = Get-Command openssl -ErrorAction SilentlyContinue
if (-not $openssl) {
  throw 'OpenSSL is required. Install Git for Windows or OpenSSL, then rerun this script.'
}

& $openssl.Source req -x509 -nodes -newkey rsa:2048 -sha256 -days 365 `
  -keyout (Join-Path $certDirectory 'localhost-key.pem') `
  -out (Join-Path $certDirectory 'localhost.pem') `
  -subj '/CN=localhost' `
  -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1'
if ($LASTEXITCODE -ne 0) {
  throw 'OpenSSL failed to generate the localhost certificate.'
}

# Docker Desktop mounts this key into containers running as UID/GID 101.
# When the project also exists in the default WSL home directory, set Linux
# ownership/mode there so Nginx and Vite can read the key without making it public.
if ($env:OS -eq 'Windows_NT' -and (Get-Command wsl.exe -ErrorAction SilentlyContinue)) {
  $repoName = Split-Path (Split-Path $certDirectory -Parent) -Leaf
  $wslHome = (& wsl.exe -d Ubuntu -- printenv HOME).Trim()
  if ($LASTEXITCODE -ne 0) {
    throw 'Could not read the Ubuntu WSL home directory. Check that the Ubuntu distribution is installed and running.'
  }
  if (-not $wslHome) {
    throw 'Ubuntu WSL returned an empty home directory.'
  }

  $wslKeyPath = "$wslHome/$repoName/.local-certs/localhost-key.pem"
  & wsl.exe -d Ubuntu -u root -- chgrp 101 $wslKeyPath
  if ($LASTEXITCODE -ne 0) {
    throw "Could not set the WSL key group on '$wslKeyPath'. Confirm the project copy and key exist in the Ubuntu WSL home directory."
  }
  & wsl.exe -d Ubuntu -u root -- chmod 640 $wslKeyPath
  if ($LASTEXITCODE -ne 0) {
    throw "Could not set WSL key permissions on '$wslKeyPath'. Confirm the project copy and key exist in the Ubuntu WSL home directory."
  }
}

Write-Host "Created localhost TLS certificate in $certDirectory"
Write-Host 'This self-signed certificate is not trusted automatically by browsers.'
