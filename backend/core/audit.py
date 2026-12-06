import sqlite3
from datetime import datetime
from typing import Any

from .crypto import hash_sha256

GENESIS_HASH = "0" * 64


def _now_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def log_access(
    db: sqlite3.Connection,
    ma_nd: str | None,
    may_tram: str | None,
    hanh_dong: str,
    ket_qua: str,
    commit: bool = True,
) -> None:
    """Ghi một bản ghi vào NHATKY_TRUYCAP (append-only)."""
    db.execute(
        """
        INSERT INTO NHATKY_TRUYCAP (MaND, ThoiDiem, MayTram, HanhDong, KetQua)
        VALUES (?, ?, ?, ?, ?)
        """,
        (ma_nd, _now_iso(), may_tram, hanh_dong[:30], ket_qua),
    )
    if commit:
        db.commit()


def _compute_chain_hash(
    prev_hash: str,
    ten_bang: str,
    khoa: str,
    truong: str,
    cu: str | None,
    moi: str | None,
    ma_nd: str,
    thoi_diem: str,
    can_cu: str | None,
) -> str:
    payload = "|".join(
        [
            prev_hash,
            ten_bang,
            khoa,
            truong,
            "" if cu is None else str(cu),
            "" if moi is None else str(moi),
            ma_nd,
            thoi_diem,
            "" if can_cu is None else str(can_cu),
        ]
    )
    return hash_sha256(payload)


def log_change(
    db: sqlite3.Connection,
    ten_bang: str,
    khoa: str,
    truong: str,
    cu: Any,
    moi: Any,
    ma_nd: str,
    can_cu: str | None = None,
    commit: bool = False,
) -> str:
    """Ghi NHATKY_THAYDOI có băm nối chuỗi MaBamChuoi với bản ghi liền trước."""
    row = db.execute(
        "SELECT MaBamChuoi FROM NHATKY_THAYDOI ORDER BY MaTD DESC LIMIT 1"
    ).fetchone()
    prev_hash = row["MaBamChuoi"] if row else GENESIS_HASH

    thoi_diem = _now_iso()
    cu_str = None if cu is None else str(cu)[:255]
    moi_str = None if moi is None else str(moi)[:255]
    can_cu_str = None if can_cu is None else str(can_cu)[:20]

    chain_hash = _compute_chain_hash(
        prev_hash, ten_bang, str(khoa), truong, cu_str, moi_str, ma_nd, thoi_diem, can_cu_str
    )
    db.execute(
        """
        INSERT INTO NHATKY_THAYDOI
            (TenBang, KhoaBanGhi, TenTruong, GiaTriCu, GiaTriMoi, MaND, ThoiDiem, CanCu, MaBamChuoi)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (ten_bang[:30], str(khoa)[:40], truong[:30], cu_str, moi_str, ma_nd, thoi_diem, can_cu_str, chain_hash),
    )
    if commit:
        db.commit()
    return chain_hash


def verify_audit_chain(db: sqlite3.Connection) -> dict[str, Any]:
    """Kiểm tra toàn vẹn chuỗi băm NHATKY_THAYDOI từ đầu đến cuối."""
    rows = db.execute(
        """
        SELECT MaTD, TenBang, KhoaBanGhi, TenTruong, GiaTriCu, GiaTriMoi, MaND, ThoiDiem, CanCu, MaBamChuoi
        FROM NHATKY_THAYDOI
        ORDER BY MaTD ASC
        """
    ).fetchall()

    prev_hash = GENESIS_HASH
    broken: list[dict[str, Any]] = []
    for r in rows:
        expected = _compute_chain_hash(
            prev_hash,
            r["TenBang"],
            r["KhoaBanGhi"],
            r["TenTruong"],
            r["GiaTriCu"],
            r["GiaTriMoi"],
            r["MaND"],
            r["ThoiDiem"],
            r["CanCu"],
        )
        if r["MaBamChuoi"] != expected:
            broken.append(
                {
                    "MaTD": r["MaTD"],
                    "TenBang": r["TenBang"],
                    "KhoaBanGhi": r["KhoaBanGhi"],
                    "expected": expected,
                    "actual": r["MaBamChuoi"],
                }
            )
        prev_hash = r["MaBamChuoi"]

    return {
        "valid": len(broken) == 0,
        "total_records": len(rows),
        "broken_records": broken,
    }
