import base64
import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import jwt
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from .config import (
    AES_KEY_BYTES,
    HMAC_KEY_BYTES,
    INTEGRITY_SALT,
    JWT_SECRET,
    PBKDF2_ITERATIONS,
    TOKEN_EXPIRE_MINUTES,
)


def hash_password(password: str, salt_hex: str | None = None) -> tuple[str, str]:
    """Băm mật khẩu bằng PBKDF2-SHA256 (200.000 vòng) kèm muối ngẫu nhiên 16 byte."""
    if salt_hex is None:
        salt_hex = os.urandom(16).hex()
    dk = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        bytes.fromhex(salt_hex),
        PBKDF2_ITERATIONS,
    )
    return dk.hex(), salt_hex


def verify_password(password: str, salt_hex: str, expected_hash_hex: str) -> bool:
    """Kiểm tra mật khẩu chống timing-attack."""
    actual_hash, _ = hash_password(password, salt_hex)
    return hmac.compare_digest(actual_hash, expected_hash_hex)


def encrypt_aes(plaintext: str) -> str:
    """Mã hóa chuỗi (vd: NgaySinh) bằng AES-256-GCM, trả về Base64 <= 64 ký tự."""
    if not plaintext:
        return ""
    nonce = os.urandom(12)
    ct = AESGCM(AES_KEY_BYTES).encrypt(nonce, plaintext.encode("utf-8"), None)
    return base64.b64encode(nonce + ct).decode("ascii")


def decrypt_aes(token_b64: str) -> str:
    """Giải mã chuỗi AES-256-GCM Base64."""
    if not token_b64:
        return ""
    raw = base64.b64decode(token_b64.encode("ascii"))
    nonce, ct = raw[:12], raw[12:]
    return AESGCM(AES_KEY_BYTES).decrypt(nonce, ct, None).decode("utf-8")


def make_pseudonym(ma_hv: str) -> str:
    """Sinh MaGiaDanh 16 ký tự hex bằng HMAC-SHA256(MaHV, khoá bí mật)."""
    digest = hmac.new(HMAC_KEY_BYTES, ma_hv.encode("utf-8"), hashlib.sha256).hexdigest()
    return digest[:16].upper()


def mask_cadet_display(ho_dem: str, ten: str, ngay_sinh_iso: str | None = None) -> str:
    """Che thông tin hiển thị cho vai trò không cần biết (Báo cáo v8 - Bảng 48)."""
    prefix = ho_dem.strip()[0] if ho_dem and ho_dem.strip() else "?"
    year = ngay_sinh_iso[:4] if ngay_sinh_iso and len(ngay_sinh_iso) >= 4 else "****"
    return f"{prefix}* {ten}, /**/{year}"


def hash_sha256(data_str: str) -> str:
    """Tính mã băm SHA-256 hex cho dữ liệu hoặc chuỗi kiểm tra."""
    return hashlib.sha256(data_str.encode("utf-8")).hexdigest()


def hash_file_sha256(file_path: str | Path) -> str:
    """Tính SHA-256 cho tệp ảnh chụp minh chứng phiếu chấm (MINHCHUNG.MaBamTep)."""
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def compute_ketqua_integrity(
    so_kh: str,
    ma_hv: str,
    diem_tb: float,
    ma_xl: str,
    phai_kt_lai: str,
    trang_thai_duyet: str,
) -> str:
    """Tính MaKiemTra SHA-256 cho bảng KETQUA (phát hiện sửa ngầm DB - TH2)."""
    payload = f"{INTEGRITY_SALT}|KQ|{so_kh}|{ma_hv}|{diem_tb:.2f}|{ma_xl}|{phai_kt_lai}|{trang_thai_duyet}"
    return hash_sha256(payload)


def compute_phieucham_integrity(
    so_phieu: str,
    so_kh: str,
    ma_hv: str,
    lan_kt: int,
    scores_pairs: list[tuple[str, float]],
    trang_thai: str,
) -> str:
    """Tính MaKiemTra SHA-256 cho bảng PHIEUCHAM + CT_PHIEUCHAM (TH2)."""
    sorted_scores = ";".join(f"{ma_dt}:{diem:.2f}" for ma_dt, diem in sorted(scores_pairs))
    payload = f"{INTEGRITY_SALT}|PC|{so_phieu}|{so_kh}|{ma_hv}|{lan_kt}|{sorted_scores}|{trang_thai}"
    return hash_sha256(payload)


def create_access_token(payload: dict[str, Any], expires_minutes: int = TOKEN_EXPIRE_MINUTES) -> str:
    """Tạo JWT nội bộ cho phiên đăng nhập offline."""
    now = datetime.now(timezone.utc)
    claims = {
        **payload,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=expires_minutes)).timestamp()),
    }
    return jwt.encode(claims, JWT_SECRET, algorithm="HS256")


def decode_access_token(token: str) -> dict[str, Any]:
    """Giải mã và xác thực JWT nội bộ."""
    return jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
