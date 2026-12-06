import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Generator

from .config import DB_PATH, SCHEMA_CENTRAL_PATH


def _configure_connection(conn: sqlite3.Connection) -> sqlite3.Connection:
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    return conn


@contextmanager
def get_connection(db_path: Path = DB_PATH) -> Generator[sqlite3.Connection, None, None]:
    """Context manager mở kết nối SQLite WAL an toàn."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    try:
        _configure_connection(conn)
        yield conn
    finally:
        conn.close()


def get_db() -> Generator[sqlite3.Connection, None, None]:
    """FastAPI dependency cung cấp kết nối SQLite WAL cho mỗi request."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    try:
        _configure_connection(conn)
        yield conn
    finally:
        conn.close()


def init_db(db_path: Path = DB_PATH, schema_path: Path = SCHEMA_CENTRAL_PATH) -> None:
    """Khởi tạo cấu trúc bảng, chỉ mục và trigger từ file SQL."""
    sql_script = schema_path.read_text(encoding="utf-8")
    with get_connection(db_path) as conn:
        conn.executescript(sql_script)
        conn.commit()


def rows_to_dicts(rows: list[sqlite3.Row]) -> list[dict[str, Any]]:
    """Chuyển danh sách sqlite3.Row thành list[dict] để trả JSON."""
    return [dict(r) for r in rows]
