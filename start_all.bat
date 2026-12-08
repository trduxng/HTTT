@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo ============================================================
echo   HTTT DIEU LENH CAP TIEU DOAN - NHOM 24 (MAY CHU TIEU DOAN)
echo ============================================================

where node >nul 2>nul || (echo [LOI] Chua cai Node.js 20 tro len. & pause & exit /b 1)

if not exist "backend\node_modules" (
  echo [1/4] Cai thu vien may chu - bo qua build native better-sqlite3...
  pushd backend & call npm ci --ignore-scripts & popd
) else ( echo [1/4] Da co thu vien may chu )

if not exist "frontend\node_modules" (
  echo [2/4] Cai thu vien giao dien...
  pushd frontend & call npm ci & popd
) else ( echo [2/4] Da co thu vien giao dien )
if not exist "frontend\dist\index.html" (
  echo [2/4] Dong goi giao dien...
  pushd frontend & call npm run build & popd
) else ( echo [2/4] Da co ban dong goi giao dien )

if not exist "backend\data\httt.db" (
  echo [3/4] Tao CSDL 41 bang va nap du lieu mau 450 hoc vien...
  pushd backend & call npm run seed & popd
) else ( echo [3/4] Da co CSDL tai backend\data\httt.db )

set "URL_MO=http://localhost:3000/"
if "%HTTT_HTTPS%"=="1" (
  if exist "backend\certs\server.crt" (
    set "URL_MO=https://localhost:3000/"
  )
)

echo [4/4] Khoi dong may chu tai %URL_MO% ...
start "" %URL_MO%
pushd backend & call npm start & popd
if errorlevel 1 (
  echo [LOI] May chu dung dot ngot. Kiem tra lai cong 3000 hoac Node.js.
  pause
)
