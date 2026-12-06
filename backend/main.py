"""
Điểm vào chính của máy chủ nội bộ cấp Tiểu đoàn (FastAPI + SQLite WAL).
Chỉ mount 3 cụm router của TV1, TV2, TV3 và phục vụ giao diện offline.
"""

from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles

from backend.core.config import DB_PATH, PAGES_DIR, STATIC_DIR
from backend.core.db import get_connection
from backend.modules.m01_auth import router as m01_router
from backend.modules.m02_catalog import router as m02_router
from backend.modules.m03_plan import router as m03_router
from backend.modules.m04_scoring import router as m04_router
from backend.modules.m05_result_appeal import router as m05_router
from backend.modules.m06_training import router as m06_router
from backend.modules.m07_dss_isr import router as m07_router
from backend.modules.m08_admin import router as m08_router
from backend.modules.sync_desk import router as sync_router

app = FastAPI(
    title="HTTT Quản lý Kiểm tra Điều lệnh Đội ngũ — Cấp Tiểu đoàn (Nhóm 24)",
    version="8.0.0",
    description="Hệ thống quản lý điều hành kiểm tra, phúc tra, luyện tập và hỗ trợ ra quyết định (100% Offline, SQLite WAL).",
)

# Cụm router TV1 (Đào Việt Toàn)
app.include_router(m01_router)
app.include_router(m02_router)
app.include_router(m08_router)

# Cụm router TV2 (Dương Công Lương)
app.include_router(m03_router)
app.include_router(m05_router)
app.include_router(m07_router)

# Cụm router TV3 (Trần Tuấn Dũng)
app.include_router(m04_router)
app.include_router(m06_router)
app.include_router(sync_router)

# Tài nguyên giao diện offline (Cấm CDN)
STATIC_DIR.mkdir(parents=True, exist_ok=True)
PAGES_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
app.mount("/pages", StaticFiles(directory=str(PAGES_DIR), html=True), name="pages")


@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse(url="/pages/index.html")


@app.get("/health", tags=["Hệ thống"])
def health_check():
    table_count = 0
    wal_mode = "unknown"
    if DB_PATH.exists():
        with get_connection(DB_PATH) as conn:
            table_count = conn.execute(
                "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            ).fetchone()[0]
            wal_mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
    return {
        "status": "ok",
        "db_exists": DB_PATH.exists(),
        "tables": table_count,
        "journal_mode": wal_mode,
        "ai_modules": "Đang xây dựng (Thị giác máy tính & Khẩu lệnh)",
    }
