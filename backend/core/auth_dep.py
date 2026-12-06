import sqlite3
from dataclasses import dataclass, field
from typing import Callable

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .crypto import decode_access_token
from .db import get_db

_bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class CurrentUser:
    """Thông tin người dùng đã xác thực dùng chung cho mọi mô đun."""

    MaND: str
    TenDangNhap: str
    MaVT: str
    TenVT: str
    MaCB: str | None = None
    MaHV: str | None = None
    MaDVPhamVi: str | None = None
    ChiCuaMinh: str = "K"
    permissions: list[tuple[str, str, str]] = field(default_factory=list)

    def has_permission(self, doi_tuong: str, thao_tac: str) -> bool:
        return any(dt == doi_tuong and tt == thao_tac for dt, tt, _ in self.permissions)

    def is_own_only(self, doi_tuong: str, thao_tac: str | None = None) -> bool:
        for dt, tt, own in self.permissions:
            if dt == doi_tuong and (thao_tac is None or tt == thao_tac):
                if own == "C":
                    return True
        return self.ChiCuaMinh == "C"


def _load_user_from_db(db: sqlite3.Connection, ma_nd: str) -> CurrentUser | None:
    user_row = db.execute(
        """
        SELECT nd.MaND, nd.TenDangNhap, nd.MaCB, nd.MaHV, nd.TrangThai,
               nv.MaVT, vt.TenVT, nv.MaDVPhamVi
        FROM NGUOIDUNG nd
        JOIN NGUOIDUNG_VAITRO nv ON nv.MaND = nd.MaND
        JOIN VAITRO vt ON vt.MaVT = nv.MaVT
        WHERE nd.MaND = ?
        LIMIT 1
        """,
        (ma_nd,),
    ).fetchone()
    if not user_row:
        return None
    if user_row["TrangThai"] != "Hoạt động":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Tài khoản đang ở trạng thái '{user_row['TrangThai']}'",
        )

    perm_rows = db.execute(
        """
        SELECT q.DoiTuong, q.ThaoTac, vq.ChiCuaMinh
        FROM VAITRO_QUYEN vq
        JOIN QUYEN q ON q.MaQuyen = vq.MaQuyen
        WHERE vq.MaVT = ?
        """,
        (user_row["MaVT"],),
    ).fetchall()
    permissions = [(r["DoiTuong"], r["ThaoTac"], r["ChiCuaMinh"]) for r in perm_rows]
    chi_cua_minh = "C" if any(own == "C" for _, _, own in permissions) else "K"

    return CurrentUser(
        MaND=user_row["MaND"],
        TenDangNhap=user_row["TenDangNhap"],
        MaVT=user_row["MaVT"],
        TenVT=user_row["TenVT"],
        MaCB=user_row["MaCB"],
        MaHV=user_row["MaHV"],
        MaDVPhamVi=user_row["MaDVPhamVi"],
        ChiCuaMinh=chi_cua_minh,
        permissions=permissions,
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: sqlite3.Connection = Depends(get_db),
) -> CurrentUser:
    """FastAPI dependency giải mã Bearer JWT và trả về CurrentUser."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Thiếu token xác thực (Bearer token)",
        )
    try:
        payload = decode_access_token(credentials.credentials)
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Phiên đăng nhập đã hết hạn") from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token không hợp lệ") from exc

    ma_nd = payload.get("sub")
    if not ma_nd:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token thiếu định danh người dùng")

    user = _load_user_from_db(db, ma_nd)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Người dùng không tồn tại")
    return user


def require_permission(doi_tuong: str, thao_tac: str) -> Callable[..., CurrentUser]:
    """Dependency kiểm tra quyền trên đối tượng dữ liệu (Bảng 30)."""

    def _checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if not user.has_permission(doi_tuong, thao_tac):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Vai trò '{user.TenVT}' không có quyền '{thao_tac}' trên '{doi_tuong}'",
            )
        return user

    return _checker


def get_scope_unit_ids(db: sqlite3.Connection, user: CurrentUser) -> list[str] | None:
    """
    Trả về danh sách MaDV (gồm đơn vị gốc và toàn bộ đơn vị trực thuộc) trong MaDVPhamVi.
    Trả về None nếu người dùng có phạm vi toàn Tiểu đoàn / Học viện (MaDVPhamVi IS NULL).
    """
    if not user.MaDVPhamVi:
        return None
    rows = db.execute(
        """
        WITH RECURSIVE unit_tree(MaDV) AS (
            SELECT MaDV FROM DONVI WHERE MaDV = ?
            UNION ALL
            SELECT d.MaDV FROM DONVI d
            JOIN unit_tree ut ON d.MaDVCapTren = ut.MaDV
        )
        SELECT MaDV FROM unit_tree
        """,
        (user.MaDVPhamVi,),
    ).fetchall()
    return [r["MaDV"] for r in rows]
