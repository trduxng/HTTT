# Tao chung chi HTTPS tu ky cho mang LAN noi bo (muc 10.3 ke hoach)
# Uu tien dung mkcert (neu da cai), fallback sang OpenSSL hoac New-SelfSignedCertificate.
# Ket qua: backend/certs/server.crt va backend/certs/server.key (khong commit len Git).

param(
    [string]$LanIp = "192.168.1.10"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoDir = Split-Path -Parent $ScriptDir
$CertDir = Join-Path $RepoDir "backend\certs"
$CertFile = Join-Path $CertDir "server.crt"
$KeyFile = Join-Path $CertDir "server.key"

if (-not (Test-Path $CertDir)) {
    New-Item -ItemType Directory -Path $CertDir -Force | Out-Null
}

Write-Output "[INFO] Tao chung chi HTTPS LAN cho localhost, 127.0.0.1 va $LanIp"
Write-Output "[INFO] Thu muc dich: $CertDir"

# 1. Uu tien mkcert (cho phep cai root CA len 4 may tinh bang mot lan)
$mkcert = Get-Command mkcert -ErrorAction SilentlyContinue
if ($mkcert) {
    Write-Output "[INFO] Phat hien mkcert. Dang sinh chung chi..."
    & mkcert -install
    & mkcert -cert-file $CertFile -key-file $KeyFile localhost 127.0.0.1 $LanIp
    Write-Output "[OK] Da tao chung chi bang mkcert: $CertFile"
    Write-Output "[INFO] De bat HTTPS: dat HTTT_HTTPS=1 trong backend\.env roi chay start_all.bat"
    exit 0
}

# 2. Fallback: OpenSSL (thuong co san trong Git for Windows)
$openssl = Get-Command openssl -ErrorAction SilentlyContinue
if (-not $openssl) {
    $gitOpenSsl = "C:\Program Files\Git\usr\bin\openssl.exe"
    if (Test-Path $gitOpenSsl) {
        $openssl = Get-Item $gitOpenSsl
    }
}

if ($openssl) {
    Write-Output "[INFO] Phat hien OpenSSL. Dang sinh chung chi tu ky (hieu luc 365 ngay)..."
    $extFile = Join-Path $CertDir "san.cnf"
    $extContent = @"
[req]
distinguished_name = req_distinguished_name
x509_extensions = v3_req
prompt = no

[req_distinguished_name]
CN = httt-tieudoan.local

[v3_req]
subjectAltName = @alt_names

[alt_names]
DNS.1 = localhost
IP.1 = 127.0.0.1
IP.2 = $LanIp
"@
    Set-Content -Path $extFile -Value $extContent -Encoding ASCII
    & $openssl.FullName req -x509 -nodes -days 365 -newkey rsa:2048 `
        -keyout $KeyFile -out $CertFile -config $extFile
    Remove-Item -Path $extFile -Force -ErrorAction SilentlyContinue
    Write-Output "[OK] Da tao chung chi bang OpenSSL: $CertFile"
    Write-Output "[INFO] De bat HTTPS: dat HTTT_HTTPS=1 trong backend\.env roi chay start_all.bat"
    exit 0
}

# 3. Fallback: PowerShell New-SelfSignedCertificate (chi tao PFX trong Windows Cert Store)
Write-Warning "[WARN] Khong tim thay mkcert hoac openssl tren may."
Write-Output "[INFO] Vui long cai mkcert (https://github.com/FiloSottile/mkcert) hoac Git for Windows (co san openssl), sau do chay lai script nay."
Write-Output "[INFO] Tren laptop cham diem cuc bo, co the dung start_ban_cham.bat (http://localhost:4173/ban-cham) da la Secure Context ma khong can HTTPS."
exit 1
