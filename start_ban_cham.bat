@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo ============================================================
echo   HTTT DIEU LENH - CHE DO BAN CHAM (khung tam, Dung hoan thien o PR-04/PR-09)
echo ============================================================
where node >nul 2>nul || (echo [LOI] Chua cai Node.js 20 tro len. & pause & exit /b 1)
if not exist "frontend\node_modules" ( pushd frontend & call npm ci & popd )
if not exist "frontend\dist\index.html" ( pushd frontend & call npm run build & popd )
rem Phuc vu ban build o http://localhost (ngu canh an toan cho Service Worker va camera, muc 10.3).
start "" http://localhost:4173/ban-cham
pushd frontend & call npx vite preview --port 4173 --strictPort & popd
