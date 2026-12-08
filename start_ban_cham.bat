@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo ============================================================
echo   HTTT DIEU LENH - CHE DO BAN CHAM PWA (NGOAI TUYEN / LAN)
echo ============================================================

where node >nul 2>nul || (echo [LOI] Chua cai Node.js 20 tro len. & pause & exit /b 1)

if not exist "frontend\node_modules" (
  echo [1/3] Cai thu vien giao dien...
  pushd frontend & call npm ci & popd
) else ( echo [1/3] Da co thu vien giao dien )

if not exist "frontend\dist\index.html" (
  echo [2/3] Dong goi ban build PWA - Service Worker va Manifest...
  pushd frontend & call npm run build & popd
) else ( echo [2/3] Da co ban dong goi PWA tai frontend\dist )

rem Phuc vu ban build PWA o http://localhost:4173/ban-cham (Secure Context cho Service Worker va Camera, muc 10.3).
rem preview.proxy trong vite.config.ts tu chuyen /api ve may chu tieu doan (cong 3000).
echo [3/3] Khoi dong Ban cham PWA tai http://localhost:4173/ban-cham ...
start "" http://localhost:4173/ban-cham
pushd frontend & call npx vite preview --port 4173 --strictPort --host & popd
if errorlevel 1 (
  echo [LOI] Ban cham PWA dung dot ngot. Kiem tra lai cong 4173 hoac frontend\dist.
  pause
)
