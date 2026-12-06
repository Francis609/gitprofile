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

Write-Host "Created localhost TLS certificate in $certDirectory"
Write-Host 'This self-signed certificate is not trusted automatically by browsers.'
