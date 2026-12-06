import json
import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent.parent
DATABASE_DIR = BASE_DIR / "database"
DB_PATH = Path(os.environ.get("HTTT_DB_PATH", DATABASE_DIR / "httt_central.db"))
DESK_DB_PATH = Path(os.environ.get("HTTT_DESK_DB_PATH", DATABASE_DIR / "httt_desk_offline.db"))
SCHEMA_CENTRAL_PATH = DATABASE_DIR / "schema_central.sql"
SCHEMA_DESK_PATH = DATABASE_DIR / "schema_desk_offline.sql"

STORAGE_DIR = BASE_DIR / "storage"
EVIDENCE_DIR = STORAGE_DIR / "minhchung"
BACKUP_DIR = STORAGE_DIR / "backups"
EXPORT_DIR = STORAGE_DIR / "exports"

FRONTEND_DIR = BASE_DIR / "frontend"
STATIC_DIR = FRONTEND_DIR / "static"
PAGES_DIR = FRONTEND_DIR / "pages"

SECRET_KEY_FILE = BASE_DIR / ".secret_keys"

MAX_LOGIN_ATTEMPTS = 5
LOCK_DURATION_MINUTES = 15
TOKEN_EXPIRE_MINUTES = 480
PBKDF2_ITERATIONS = 200_000


def _load_or_create_keys() -> dict[str, str]:
    """Đọc hoặc tạo bộ khóa cục bộ ngoài CSDL (Báo cáo v8 - Phần 11.II)."""
    if SECRET_KEY_FILE.exists():
        try:
            data = json.loads(SECRET_KEY_FILE.read_text(encoding="utf-8"))
            if all(k in data for k in ("aes_key", "hmac_key", "jwt_secret", "integrity_salt")):
                return data
        except (OSError, json.JSONDecodeError):
            pass

    keys = {
        "aes_key": secrets.token_hex(32),
        "hmac_key": secrets.token_hex(32),
        "jwt_secret": secrets.token_hex(32),
        "integrity_salt": secrets.token_hex(16),
    }
    SECRET_KEY_FILE.write_text(json.dumps(keys, indent=2), encoding="utf-8")
    return keys


_KEYS = _load_or_create_keys()
AES_KEY_BYTES = bytes.fromhex(_KEYS["aes_key"])
HMAC_KEY_BYTES = bytes.fromhex(_KEYS["hmac_key"])
JWT_SECRET = _KEYS["jwt_secret"]
INTEGRITY_SALT = _KEYS["integrity_salt"]
