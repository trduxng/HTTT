@echo off
chcp 65001 >nul
echo ============================================================
echo   HTTT DIEU LENH DOI NGU CAP TIEU DOAN (NHOM 24 - OFFLINE)
echo ============================================================

if not exist "database\httt_central.db" (
    echo [1/2] Khoi tao CSDL 41 bang va nap du lieu mau 450 hoc vien...
    python database\seed_data.py
) else (
    echo [1/2] Da co CSDL tai database\httt_central.db
)

echo [2/2] Khoi dong may chu noi bo tai http://127.0.0.1:8000 ...
start "" http://127.0.0.1:8000/pages/index.html
uvicorn backend.main:app --host 127.0.0.1 --port 8000
