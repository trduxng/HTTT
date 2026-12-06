"""
Khởi tạo CSDL Trung tâm (41 bảng SQLite WAL) và CSDL Bàn chấm Offline,
đồng thời nạp dữ liệu giả lập chuẩn Báo cáo v8:
- 1 Tiểu đoàn (D1), 3 Đại đội (c1, c2, c3), 9 Lớp, 450 học viên giả lập
- 7 động tác, 28 lỗi kỹ thuật, 4 mức xếp loại, 2 bãi kiểm tra, 4 bàn chấm
- 7 vai trò RBAC + tài khoản mẫu (mật khẩu mặc định: MatKhau@2026)
- Dữ liệu mẫu kế hoạch, chỉ tiêu, danh sách, phiếu chấm, kết quả (có MaKiemTra)
"""

from __future__ import annotations

import hashlib
import random
import sqlite3
import sys
from datetime import datetime
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.core.audit import log_access, log_change  # noqa: E402
from backend.core.config import (  # noqa: E402
    DB_PATH,
    DESK_DB_PATH,
    EVIDENCE_DIR,
    SCHEMA_CENTRAL_PATH,
    SCHEMA_DESK_PATH,
)
from backend.core.crypto import (  # noqa: E402
    compute_ketqua_integrity,
    compute_phieucham_integrity,
    encrypt_aes,
    hash_password,
    make_pseudonym,
)
from backend.core.db import get_connection, init_db  # noqa: E402

HO_POOL = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ"]
DEM_NAM = ["Văn", "Minh", "Đức", "Quang", "Tuấn", "Hữu", "Công", "Việt", "Xuân", "Mạnh"]
DEM_NU = ["Thị", "Ngọc", "Thu", "Phương", "Thanh", "Minh"]
TEN_NAM = ["An", "Bình", "Cường", "Dũng", "Đạt", "Hải", "Hùng", "Khánh", "Long", "Nam", "Phong", "Quân", "Sơn", "Thành", "Toàn", "Lương", "Trung", "Tú"]
TEN_NU = ["Cúc", "Dung", "Hà", "Hoa", "Lan", "Linh", "Mai", "Ngân", "Trang", "Yến"]


def _reset_db_files(path: Path) -> None:
    for suffix in ("", "-wal", "-shm"):
        target = Path(f"{path}{suffix}")
        if target.exists():
            target.unlink()


def _create_sample_evidence_image(so_phieu: str) -> tuple[str, str]:
    """Tạo tệp ảnh SVG/PNG giả lập phiếu chấm giấy có chữ ký và trả về (duong_dan, sha256)."""
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    rel_path = f"storage/minhchung/{so_phieu}.svg"
    abs_path = ROOT_DIR / rel_path
    svg_content = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320">'
        f'<rect width="100%" height="100%" fill="#f8fafc" stroke="#1e293b" stroke-width="2"/>'
        f'<text x="24" y="40" font-family="sans-serif" font-size="18" font-weight="bold">MINH CHUNG PHIEU CHAM GIAY: {so_phieu}</text>'
        f'<text x="24" y="80" font-family="sans-serif" font-size="14">Trang thai: Da xac nhan chu ky giam khao &amp; to truong (Du lieu gia lap)</text>'
        f'<line x1="24" y1="220" x2="200" y2="220" stroke="#64748b"/>'
        f'<text x="24" y="245" font-family="sans-serif" font-size="12">Chu ky Giam khao</text>'
        f'<line x1="260" y1="220" x2="440" y2="220" stroke="#64748b"/>'
        f'<text x="260" y="245" font-family="sans-serif" font-size="12">Chu ky To truong</text>'
        f'</svg>'
    )
    abs_path.write_text(svg_content, encoding="utf-8")
    sha = hashlib.sha256(abs_path.read_bytes()).hexdigest()
    return rel_path, sha


def seed_central() -> None:
    _reset_db_files(DB_PATH)
    init_db(DB_PATH, SCHEMA_CENTRAL_PATH)

    rng = random.Random(202624)
    now_str = "2026-11-01 08:00:00"

    with get_connection(DB_PATH) as conn:
        # 1. DM_NGANH (Thông tư 74/2026/TT-BGDĐT)
        nganh_rows = [
            ("860101", "Chỉ huy tham mưu lục quân", "86"),
            ("860201", "Kỹ thuật quân sự", "86"),
            ("480201", "Công nghệ thông tin", "48"),
            ("520207", "Kỹ thuật điện tử - viễn thông", "52"),
        ]
        conn.executemany("INSERT INTO DM_NGANH VALUES (?, ?, ?)", nganh_rows)

        # 2. DM_CAPBAC
        capbac_rows = [
            ("HV01", "Binh nhì (Học viên)", "Học viên"),
            ("HV02", "Binh nhất (Học viên)", "Học viên"),
            ("HS01", "Hạ sĩ (Học viên)", "Học viên"),
            ("SQ01", "Trung úy", "Sĩ quan"),
            ("SQ02", "Thượng úy", "Sĩ quan"),
            ("SQ03", "Đại úy", "Sĩ quan"),
            ("SQ04", "Thiếu tá", "Sĩ quan"),
            ("SQ05", "Trung tá", "Sĩ quan"),
            ("SQ06", "Thượng tá", "Sĩ quan"),
        ]
        conn.executemany("INSERT INTO DM_CAPBAC VALUES (?, ?, ?)", capbac_rows)

        # 3. DONVI: 1 Tiểu đoàn (D1) -> 3 Đại đội (c1, c2, c3) -> 9 Lớp
        donvi_rows = [
            ("D1", "Tiểu đoàn 1", "Tiểu đoàn", None),
            ("c1", "Đại đội 1", "Đại đội", "D1"),
            ("c2", "Đại đội 2", "Đại đội", "D1"),
            ("c3", "Đại đội 3", "Đại đội", "D1"),
        ]
        lop_ids: list[tuple[str, str]] = []
        for idx, cid in enumerate(("c1", "c2", "c3"), start=1):
            for l_idx in range(1, 4):
                lid = f"{cid}_L{l_idx}"
                donvi_rows.append((lid, f"Lớp CNTT{idx}.{l_idx} ({cid.upper()})", "Lớp", cid))
                lop_ids.append((lid, cid))
        conn.executemany("INSERT INTO DONVI VALUES (?, ?, ?, ?)", donvi_rows)

        # 4. HOCVIEN: 450 học viên giả lập (50 HV/lớp × 9 lớp = 450 HV, 150 HV/Đại đội)
        hocvien_rows = []
        hv_meta: list[tuple[str, str]] = []  # (MaHV, company_id)
        ma_nganh_list = ["480201", "520207", "860201", "860101"]
        for i in range(1, 451):
            ma_hv = f"HV24{i:03d}"
            is_female = (i % 15 == 0)
            ho = HO_POOL[(i - 1) % len(HO_POOL)]
            if is_female:
                gioi_tinh = "Nữ"
                ho_dem = f"{ho} {DEM_NU[i % len(DEM_NU)]}"
                ten = TEN_NU[i % len(TEN_NU)]
            else:
                gioi_tinh = "Nam"
                ho_dem = f"{ho} {DEM_NAM[i % len(DEM_NAM)]}"
                ten = TEN_NAM[i % len(TEN_NAM)]

            year = 2004 + (i % 2)
            month = ((i * 3) % 12) + 1
            day = ((i * 5) % 28) + 1
            dob_iso = f"{year}-{month:02d}-{day:02d}"
            ngay_sinh_ma_hoa = encrypt_aes(dob_iso)
            ma_gia_danh = make_pseudonym(ma_hv)

            lop_id, comp_id = lop_ids[(i - 1) // 50]
            cap_bac = ["HV01", "HV02", "HS01"][i % 3]
            nganh = ma_nganh_list[i % len(ma_nganh_list)]
            hocvien_rows.append(
                (ma_hv, ho_dem, ten, ngay_sinh_ma_hoa, ma_gia_danh, gioi_tinh, cap_bac, nganh, lop_id, "K59")
            )
            hv_meta.append((ma_hv, comp_id))

        conn.executemany(
            "INSERT INTO HOCVIEN VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            hocvien_rows,
        )

        # 5. CANBO (12 cán bộ giả lập)
        canbo_rows = [
            ("CB001", "Nguyễn Quang", "Minh", "SQ06", "Trưởng phòng Đào tạo", None),
            ("CB002", "Trần Quốc", "Huy", "SQ04", "Trợ lý Ban Quân huấn", None),
            ("CB003", "Lê Đình", "Tuấn", "SQ06", "Chủ nhiệm Khoa QSC", None),
            ("CB004", "Phạm Văn", "Hải", "SQ05", "Tổ trưởng tổ giám khảo", None),
            ("CB005", "Hoàng Đức", "Thắng", "SQ03", "Giám khảo", None),
            ("CB006", "Vũ Mạnh", "Cường", "SQ03", "Giám khảo", None),
            ("CB007", "Đặng Công", "Sơn", "SQ02", "Giám khảo", None),
            ("CB008", "Bùi Xuân", "Long", "SQ02", "Cán bộ hướng dẫn luyện tập", None),
            ("CB009", "Ngô Thành", "Trung", "SQ06", "Phó Giám đốc Học viện", None),
            ("CB010", "Đỗ Văn", "Kiên", "SQ04", "Tiểu đoàn trưởng D1", "D1"),
            ("CB011", "Phan Hữu", "Tài", "SQ03", "Đại đội trưởng c1", "c1"),
            ("CB012", "Võ Minh", "Quân", "SQ03", "Đại đội trưởng c2", "c2"),
        ]
        conn.executemany("INSERT INTO CANBO VALUES (?, ?, ?, ?, ?, ?)", canbo_rows)

        # 6. BAIKIEMTRA
        baiktra_rows = [
            ("BAI01", "Sân điều lệnh trung tâm A1", "Khu A - Học viện KTQS", 4),
            ("BAI02", "Sân tập điều lệnh A2", "Khu A - Học viện KTQS", 2),
        ]
        conn.executemany("INSERT INTO BAIKIEMTRA VALUES (?, ?, ?, ?)", baiktra_rows)

        # 33. BANCHAM (4 bàn chấm tại sân tập)
        bancham_rows = [
            ("BAN01", "BAI01", "Trực tuyến", "2026-11-02 11:30:00"),
            ("BAN02", "BAI01", "Trực tuyến", "2026-11-02 11:32:00"),
            ("BAN03", "BAI01", "Trực tuyến", "2026-11-02 11:35:00"),
            ("BAN04", "BAI01", "Mất kết nối", "2026-11-02 10:15:00"),
        ]
        conn.executemany("INSERT INTO BANCHAM VALUES (?, ?, ?, ?)", bancham_rows)

        # 7. DONGTAC (7 động tác điều lệnh từng người tại chỗ không súng)
        dongtac_rows = [
            ("DT01", "Động tác Nghiêm", "Nghiêm!", "Thân thẳng, hai tay khép sát quần, mắt nhìn thẳng", 10.0, 1),
            ("DT02", "Động tác Nghỉ", "Nghỉ!", "Chân trái chùng tự nhiên, hai tay thẳng sát thân", 10.0, 2),
            ("DT03", "Quay tại chỗ", "Bên phải (trái) — QUAY!", "Quay đúng góc 90/180 độ trên gót và mũi bàn chân", 10.0, 3),
            ("DT04", "Chào, thôi chào", "Chào! / Thôi!", "Ngón tay giữa chạm vành mũ bên phải, cánh tay thẳng", 10.0, 4),
            ("DT05", "Đi đều, đứng lại", "Đi đều — BƯỚC!", "Bước dài 75cm, tốc độ 106 bước/phút, đánh tay đúng biên độ", 10.0, 5),
            ("DT06", "Đổi chân trong khi đi", "Đổi chân!", "Đổi nhịp bước khéo léo theo đúng khẩu lệnh", 10.0, 6),
            ("DT07", "Đi nghiêm nhìn bên phải chào", "Nhìn bên phải — CHÀO!", "Chân thẳng gối, mặt quay 45 độ nhìn người được chào", 10.0, 7),
        ]
        conn.executemany("INSERT INTO DONGTAC VALUES (?, ?, ?, ?, ?, ?)", dongtac_rows)

        # 8. LOIDONGTAC (28 lỗi = 4 lỗi/động tác, mỗi động tác có 1 'Lỗi khác')
        loi_rows = []
        loi_templates = [
            ("Lệch trục thân / nghiêng đầu", "Giữ thân người thẳng đứng, cằm thu nhẹ"),
            ("Tay không sát thân / đánh tay sai biên độ", "Khép chặt ngón tay, giữ đúng cự ly đánh tay"),
            ("Nhịp hoặc góc chân chưa chuẩn", "Điều chỉnh gót chân chạm nhau đúng góc quy định"),
            ("Lỗi khác", "Ghi nhận mô tả cụ thể do cán bộ hướng dẫn đánh giá"),
        ]
        loi_idx = 1
        for dt_id, _, _, _, _, _ in dongtac_rows:
            for ten_loi, mo_ta in loi_templates:
                loi_rows.append((f"LOI{loi_idx:03d}", dt_id, ten_loi, mo_ta))
                loi_idx += 1
        conn.executemany("INSERT INTO LOIDONGTAC VALUES (?, ?, ?, ?)", loi_rows)

        # 9. XEPLOAI
        xeploai_rows = [
            ("G", "Giỏi", 8.5, 10.01),
            ("K", "Khá", 7.0, 8.5),
            ("D", "Đạt", 5.0, 7.0),
            ("KD", "Không đạt", 0.0, 5.0),
        ]
        conn.executemany("INSERT INTO XEPLOAI VALUES (?, ?, ?, ?)", xeploai_rows)

        # 27. VAITRO (7 vai trò theo Bảng 30)
        vaitro_rows = [
            ("VT01", "Học viên"),
            ("VT02", "Tiểu đoàn"),
            ("VT03", "Giám khảo"),
            ("VT04", "Cán bộ hướng dẫn"),
            ("VT05", "Trợ lý Ban Quân huấn"),
            ("VT06", "Ban Giám đốc"),
            ("VT07", "Quản trị hệ thống"),
        ]
        conn.executemany("INSERT INTO VAITRO VALUES (?, ?)", vaitro_rows)

        # 28. QUYEN (theo nhóm dữ liệu Bảng 30)
        doi_tuong_list = [
            "DANHMUC",     # K01-K05, BANCHAM
            "KEHOACH",     # KEHOACH, LICHKIEMTRA, DSDUKIEMTRA, CHITIEU
            "PHIEUCHAM",   # PHIEUCHAM, CT_PHIEUCHAM, MINHCHUNG
            "KETQUA",      # KETQUA
            "PHUCTRA",     # DONPHUCTRA, PHIEUTRALOI
            "LUYENTAP",    # PHIEUDANGKY, PHIEUNHANXET
            "BAOCAO",      # MB08, MB09, DSS, ISR
            "QUANTRI",     # NGUOIDUNG, NHATKY, BACKUP, INTEGRITY
        ]
        quyen_rows = []
        quyen_map: dict[tuple[str, str], str] = {}
        q_num = 1
        for obj in doi_tuong_list:
            for op in ("C", "R", "U", "D", "Run"):
                q_id = f"Q{q_num:04d}"
                quyen_rows.append((q_id, obj, op))
                quyen_map[(obj, op)] = q_id
                q_num += 1
        conn.executemany("INSERT INTO QUYEN VALUES (?, ?, ?)", quyen_rows)

        # 29. VAITRO_QUYEN (khớp Bảng 30)
        role_matrix: list[tuple[str, str, str, str]] = [
            # Học viên (VT01)
            ("VT01", "DANHMUC", "R", "K"),
            ("VT01", "PHIEUCHAM", "R", "C"),
            ("VT01", "KETQUA", "R", "C"),
            ("VT01", "PHUCTRA", "C", "C"),
            ("VT01", "PHUCTRA", "R", "C"),
            ("VT01", "LUYENTAP", "R", "C"),
            # Tiểu đoàn / Đại đội (VT02)
            ("VT02", "DANHMUC", "R", "K"),
            ("VT02", "KEHOACH", "C", "K"),
            ("VT02", "KEHOACH", "R", "K"),
            ("VT02", "KETQUA", "R", "K"),
            ("VT02", "PHUCTRA", "R", "K"),
            ("VT02", "LUYENTAP", "C", "K"),
            ("VT02", "LUYENTAP", "R", "K"),
            # Giám khảo (VT03)
            ("VT03", "DANHMUC", "R", "K"),
            ("VT03", "KEHOACH", "R", "K"),
            ("VT03", "PHIEUCHAM", "C", "K"),
            ("VT03", "PHIEUCHAM", "R", "K"),
            ("VT03", "PHIEUCHAM", "U", "K"),
            ("VT03", "PHIEUCHAM", "Run", "K"),
            ("VT03", "KETQUA", "R", "K"),
            ("VT03", "PHUCTRA", "C", "K"),
            ("VT03", "PHUCTRA", "R", "K"),
            # Cán bộ hướng dẫn (VT04)
            ("VT04", "DANHMUC", "R", "K"),
            ("VT04", "PHIEUCHAM", "R", "K"),
            ("VT04", "KETQUA", "R", "K"),
            ("VT04", "LUYENTAP", "C", "K"),
            ("VT04", "LUYENTAP", "R", "K"),
            ("VT04", "LUYENTAP", "U", "K"),
            # Trợ lý Ban Quân huấn (VT05)
            ("VT05", "DANHMUC", "C", "K"),
            ("VT05", "DANHMUC", "R", "K"),
            ("VT05", "DANHMUC", "U", "K"),
            ("VT05", "KEHOACH", "C", "K"),
            ("VT05", "KEHOACH", "R", "K"),
            ("VT05", "KEHOACH", "U", "K"),
            ("VT05", "PHIEUCHAM", "R", "K"),
            ("VT05", "KETQUA", "C", "K"),
            ("VT05", "KETQUA", "R", "K"),
            ("VT05", "KETQUA", "U", "K"),
            ("VT05", "KETQUA", "Run", "K"),
            ("VT05", "PHUCTRA", "C", "K"),
            ("VT05", "PHUCTRA", "R", "K"),
            ("VT05", "PHUCTRA", "U", "K"),
            ("VT05", "LUYENTAP", "R", "K"),
            ("VT05", "BAOCAO", "C", "K"),
            ("VT05", "BAOCAO", "R", "K"),
            ("VT05", "BAOCAO", "Run", "K"),
            # Ban Giám đốc (VT06)
            ("VT06", "DANHMUC", "R", "K"),
            ("VT06", "KEHOACH", "R", "K"),
            ("VT06", "PHIEUCHAM", "R", "K"),
            ("VT06", "KETQUA", "R", "K"),
            ("VT06", "PHUCTRA", "R", "K"),
            ("VT06", "LUYENTAP", "R", "K"),
            ("VT06", "BAOCAO", "R", "K"),
            ("VT06", "BAOCAO", "Run", "K"),
            # Quản trị hệ thống (VT07 - không sửa dữ liệu nghiệp vụ, Bảng 30)
            ("VT07", "DANHMUC", "C", "K"),
            ("VT07", "DANHMUC", "R", "K"),
            ("VT07", "DANHMUC", "U", "K"),
            ("VT07", "DANHMUC", "D", "K"),
            ("VT07", "QUANTRI", "C", "K"),
            ("VT07", "QUANTRI", "R", "K"),
            ("VT07", "QUANTRI", "U", "K"),
            ("VT07", "QUANTRI", "D", "K"),
            ("VT07", "QUANTRI", "Run", "K"),
        ]
        vq_rows = [(vt, quyen_map[(obj, op)], own) for vt, obj, op, own in role_matrix]
        conn.executemany("INSERT INTO VAITRO_QUYEN VALUES (?, ?, ?)", vq_rows)

        # 26 & 30. NGUOIDUNG + NGUOIDUNG_VAITRO (đủ mọi vai trò, mật khẩu chung MatKhau@2026)
        accounts = [
            ("ND001", "quantri", None, None, "VT07", None),
            ("ND002", "troly_qh", "CB002", None, "VT05", None),
            ("ND003", "truongphong_dt", "CB001", None, "VT05", None),
            ("ND004", "bangiamdoc", "CB009", None, "VT06", None),
            ("ND005", "totruong_gk", "CB004", None, "VT03", None),
            ("ND006", "giamkhao1", "CB005", None, "VT03", None),
            ("ND007", "giamkhao2", "CB006", None, "VT03", None),
            ("ND008", "huongdan1", "CB008", None, "VT04", None),
            ("ND009", "tieudoan_d1", "CB010", None, "VT02", "D1"),
            ("ND010", "daidoi_c1", "CB011", None, "VT02", "c1"),
            ("ND011", "daidoi_c2", "CB012", None, "VT02", "c2"),
            ("ND012", "hv24001", None, "HV24001", "VT01", "c1_L1"),
            ("ND013", "hv24002", None, "HV24002", "VT01", "c1_L1"),
            ("ND014", "hv24003", None, "HV24003", "VT01", "c1_L1"),
        ]
        for ma_nd, username, ma_cb, ma_hv, ma_vt, scope_dv in accounts:
            pw_hash, salt_hex = hash_password("MatKhau@2026")
            conn.execute(
                "INSERT INTO NGUOIDUNG VALUES (?, ?, ?, ?, ?, ?, 'Hoạt động', 0, NULL)",
                (ma_nd, username, pw_hash, salt_hex, ma_cb, ma_hv),
            )
            conn.execute(
                "INSERT INTO NGUOIDUNG_VAITRO VALUES (?, ?, ?, '2026-09-01', '2027-08-31')",
                (ma_nd, ma_vt, scope_dv),
            )

        # 10 & 11. KEHOACH + LICHKIEMTRA
        conn.execute(
            """
            INSERT INTO KEHOACH VALUES
            ('KH2601', '2026-10-20', '2026-2027', 1, '2026-11-02', '2026-11-05', '2026-12-20',
             'CB002', 'ND002', ?, NULL, NULL)
            """,
            (now_str,),
        )
        lich_rows = [
            ("KH2601", "c1", "2026-11-02", "Sáng", "BAI01", "ND002", now_str, None, None),
            ("KH2601", "c2", "2026-11-03", "Sáng", "BAI01", "ND002", now_str, None, None),
            ("KH2601", "c3", "2026-11-04", "Sáng", "BAI01", "ND002", now_str, None, None),
        ]
        conn.executemany("INSERT INTO LICHKIEMTRA VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", lich_rows)

        # 38. CHITIEU_HUANLUYEN (khớp Hình bổ sung 3 trong Báo cáo v8)
        conn.executemany(
            "INSERT INTO CHITIEU_HUANLUYEN VALUES (?, ?, ?, ?)",
            [
                ("KH2601", "c1", 95.0, 60.0),
                ("KH2601", "c2", 95.0, 60.0),
                ("KH2601", "c3", 92.0, 55.0),
            ],
        )

        # 39. KEHOACH_LUYENTAP
        conn.executemany(
            "INSERT INTO KEHOACH_LUYENTAP VALUES (?, ?, ?, ?, ?)",
            [
                ("KHLT2611C1", "c1", "2026-11", 8, 320),
                ("KHLT2611C2", "c2", "2026-11", 8, 320),
                ("KHLT2611C3", "c3", "2026-11", 8, 320),
                ("KHLT2612C1", "c1", "2026-12", 8, 320),
            ],
        )

        # 40. QUYTAC_CANHBAO (QD1..QD5)
        conn.executemany(
            "INSERT INTO QUYTAC_CANHBAO VALUES (?, ?, ?, ?, ?, ?)",
            [
                ("QT01", "Đơn vị lệch chỉ tiêu tỷ lệ đạt > 10 điểm %", "Delta_TyLeDat", -10.0, "Đỏ", "Ban Giám đốc"),
                ("QT02", "Tiến độ luyện tập tháng dưới 80%", "TyLeBuoiTap", 80.0, "Vàng", "Chủ nhiệm Khoa QSC"),
                ("QT03", "Giám khảo có tỷ lệ điều chỉnh phúc tra > 20%", "TyLeDieuChinhGK", 20.0, "Vàng", "Chủ nhiệm Khoa QSC"),
                ("QT04", "Lỗi kỹ thuật tăng > 30% so với tháng trước", "TangTruongLoi", 30.0, "Thông tin", "Khoa QSC"),
            ],
        )

        # 12 & 13. DSDUKIEMTRA + CT_DSDUKIEMTRA cho 3 Đại đội (đủ 450 HV)
        ds_headers = [
            ("DS2601C1", "KH2601", "c1", "2026-10-28", 150, "Phan Hữu Tài", "ND010", now_str, None, None),
            ("DS2601C2", "KH2601", "c2", "2026-10-28", 150, "Võ Minh Quân", "ND011", now_str, None, None),
            ("DS2601C3", "KH2601", "c3", "2026-10-28", 150, "Đỗ Văn Kiên", "ND009", now_str, None, None),
        ]
        conn.executemany("INSERT INTO DSDUKIEMTRA VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", ds_headers)

        ds_map = {"c1": "DS2601C1", "c2": "DS2601C2", "c3": "DS2601C3"}
        ct_ds_rows = []
        for idx, (ma_hv, comp_id) in enumerate(hv_meta, start=1):
            if idx % 45 == 0:
                ct_ds_rows.append((ds_map[comp_id], ma_hv, "Kiểm tra bù", "Thực tập tại đơn vị", "ND010", now_str, None, None))
            else:
                ct_ds_rows.append((ds_map[comp_id], ma_hv, "Dự kiểm tra", None, "ND010", now_str, None, None))
        conn.executemany("INSERT INTO CT_DSDUKIEMTRA VALUES (?, ?, ?, ?, ?, ?, ?, ?)", ct_ds_rows)

        # 14, 15, 16, 17. Mẫu 30 phiếu chấm đã xác nhận + minh chứng + kết quả đã duyệt
        # (10 HV mỗi đại đội c1, c2, c3 với tỷ lệ đạt mô phỏng độ lệch QD1)
        sample_cadets = (
            [("HV24001", "c1", 4.5), ("HV24002", "c1", 8.8), ("HV24003", "c1", 6.2)]
            + [(f"HV24{i:03d}", "c1", 4.2 if i <= 5 else 7.6) for i in range(4, 11)]
            + [(f"HV24{i:03d}", "c2", 4.6 if i == 151 else 8.1) for i in range(151, 161)]
            + [(f"HV24{i:03d}", "c3", 8.4) for i in range(301, 311)]
        )
        for p_idx, (ma_hv, comp_id, target_avg) in enumerate(sample_cadets, start=1):
            so_phieu = f"B01_{p_idx:05d}"
            ma_ban = f"BAN0{((p_idx - 1) % 3) + 1}"
            ma_cb = "CB005" if p_idx % 2 == 1 else "CB006"
            ngay_cham = "2026-11-02" if comp_id == "c1" else ("2026-11-03" if comp_id == "c2" else "2026-11-04")

            scores_pairs: list[tuple[str, float]] = []
            for dt_idx in range(1, 8):
                ma_dt = f"DT0{dt_idx}"
                diem = round(max(0.0, min(10.0, target_avg + rng.uniform(-0.4, 0.4))), 2)
                scores_pairs.append((ma_dt, diem))

            pc_integrity = compute_phieucham_integrity(so_phieu, "KH2601", ma_hv, 1, scores_pairs, "Đã xác nhận")
            conn.execute(
                """
                INSERT INTO PHIEUCHAM
                (SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai, MaCBXacNhan, MaBan, DaDongBo, ThoiDiemXacNhan, MaKiemTra, NguoiTao, ThoiDiemTao)
                VALUES (?, 'KH2601', ?, 1, ?, 'BAI01', ?, 'Đã xác nhận', 'CB004', ?, 'C', ?, ?, 'ND006', ?)
                """,
                (so_phieu, ma_hv, ma_cb, ngay_cham, ma_ban, f"{ngay_cham} 11:30:00", pc_integrity, f"{ngay_cham} 09:00:00"),
            )

            for dt_idx, (ma_dt, diem) in enumerate(scores_pairs, start=1):
                ma_loi = f"LOI{(dt_idx - 1) * 4 + 1:03d}" if diem < 6.5 else None
                conn.execute(
                    """
                    INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi, NguoiTao, ThoiDiemTao)
                    VALUES (?, ?, ?, ?, 'ND006', ?)
                    """,
                    (so_phieu, ma_dt, diem, ma_loi, f"{ngay_cham} 09:00:00"),
                )

            rel_path, sha_file = _create_sample_evidence_image(so_phieu)
            conn.execute(
                """
                INSERT INTO MINHCHUNG (MaMC, SoPhieu, DuongDan, ThoiDiemGhi, MaBamTep, MaKhoa, HanLuuTru, NguoiTao, ThoiDiemTao)
                VALUES (?, ?, ?, ?, ?, 'KEY_LOCAL', '2027-03-20', 'ND006', ?)
                """,
                (f"MC{p_idx:06d}", so_phieu, rel_path, f"{ngay_cham} 09:05:00", sha_file, f"{ngay_cham} 09:05:00"),
            )

            diem_tb = round(sum(d for _, d in scores_pairs) / len(scores_pairs), 2)
            if diem_tb >= 8.5:
                ma_xl, phai_kt_lai = "G", "K"
            elif diem_tb >= 7.0:
                ma_xl, phai_kt_lai = "K", "K"
            elif diem_tb >= 5.0:
                ma_xl, phai_kt_lai = "D", "K"
            else:
                ma_xl, phai_kt_lai = "KD", "C"

            kq_integrity = compute_ketqua_integrity("KH2601", ma_hv, diem_tb, ma_xl, phai_kt_lai, "Đã duyệt")
            conn.execute(
                """
                INSERT INTO KETQUA
                (SoKH, MaHV, DiemTB, MaXL, PhaiKTLai, NgayDuyet, TrangThaiDuyet, MaCBDuyet, MaKiemTra, NguoiTao, ThoiDiemTao)
                VALUES ('KH2601', ?, ?, ?, ?, '2026-11-06', 'Đã duyệt', 'CB001', ?, 'ND002', '2026-11-06 16:00:00')
                """,
                (ma_hv, diem_tb, ma_xl, phai_kt_lai, kq_integrity),
            )

        # 18 & 19. Mẫu 1 đơn phúc tra hợp lệ (HV24001)
        conn.execute(
            """
            INSERT INTO DONPHUCTRA
            (SoDon, SoKH, MaHV, NgayNop, XacNhanDonVi, TrangThai, LyDoKhongXet, NguoiTao, ThoiDiemTao)
            VALUES ('DP260001', 'KH2601', 'HV24001', '2026-11-08', 'Phan Hữu Tài - ĐT c1', 'Chờ phúc tra', NULL, 'ND012', '2026-11-08 10:00:00')
            """
        )
        conn.execute(
            """
            INSERT INTO CT_DONPHUCTRA (SoDon, MaDT, LyDoDeNghi, NguoiTao, ThoiDiemTao)
            VALUES ('DP260001', 'DT03', 'Đề nghị xem xét lại góc quay tại chỗ', 'ND012', '2026-11-08 10:00:00')
            """
        )

        # 22–25. Mẫu 1 buổi luyện tập & phiếu nhận xét (HV24001)
        conn.execute(
            """
            INSERT INTO PHIEUDANGKY
            (SoPDK, MaDV, NgayLap, NgayTap, Buoi, MaBai, MaCBHuongDan, NguoiTao, ThoiDiemTao)
            VALUES ('DK260001', 'c1', '2026-11-09', '2026-11-10', 'Chiều', 'BAI02', 'CB008', 'ND010', '2026-11-09 14:00:00')
            """
        )
        conn.execute(
            """
            INSERT INTO CT_PHIEUDANGKY (SoPDK, MaHV, GhiChu, NguoiTao, ThoiDiemTao)
            VALUES ('DK260001', 'HV24001', 'Ưu tiên luyện động tác quay & chào', 'ND010', '2026-11-09 14:00:00')
            """
        )
        conn.execute(
            """
            INSERT INTO PHIEUNHANXET
            (SoPNX, SoPDK, MaHV, MaCB, NgayLap, KetQuaSauBuoi, NguoiTao, ThoiDiemTao)
            VALUES ('NX260001', 'DK260001', 'HV24001', 'CB008', '2026-11-10', 'Cần luyện tập tiếp', 'ND008', '2026-11-10 17:00:00')
            """
        )
        conn.execute(
            """
            INSERT INTO CT_PHIEUNHANXET
            (SoPNX, MaLoi, MucDo, HuongKhacPhuc, MoTaThem, NguoiTao, ThoiDiemTao)
            VALUES ('NX260001', 'LOI009', 'Trung bình', 'Tập xoay gót trên vạch thẳng 15 phút mỗi tối', NULL, 'ND008', '2026-11-10 17:00:00')
            """
        )

        # 35. NHATKY_BAN
        conn.execute(
            "INSERT INTO NHATKY_BAN VALUES ('BAN01', '2026-11-02 11:30:00', 'Trực tuyến', 0)"
        )
        conn.execute(
            "INSERT INTO NHATKY_BAN VALUES ('BAN04', '2026-11-02 10:20:00', 'Mất kết nối', 2)"
        )

        # 31 & 32. Nhật ký khởi tạo
        log_access(conn, "ND001", "SERVER-D1", "Khởi tạo dữ liệu mẫu", "Thành công", commit=False)
        log_change(conn, "KETQUA", "KH2601|HV24001", "TrangThaiDuyet", "Chờ duyệt", "Đã duyệt", "ND002", "MB03_INIT", commit=False)
        conn.commit()


def seed_desk_offline() -> None:
    """Đồng bộ danh mục xuống CSDL bàn chấm offline để TV3 test được ngay."""
    _reset_db_files(DESK_DB_PATH)
    init_db(DESK_DB_PATH, SCHEMA_DESK_PATH)

    with get_connection(DB_PATH) as src, get_connection(DESK_DB_PATH) as dst:
        tables_to_copy = [
            ("DONVI", "SELECT MaDV, TenDV, CapDV, MaDVCapTren FROM DONVI"),
            ("HOCVIEN", "SELECT MaHV, HoDem, Ten, GioiTinh, MaCapBac, MaNganh, MaDV, KhoaHoc FROM HOCVIEN"),
            ("CANBO", "SELECT MaCB, HoDem, Ten, MaCapBac, ChucVu, MaDV FROM CANBO"),
            ("BAIKIEMTRA", "SELECT MaBai, TenBai, DiaDiem, SoBanChuKhao FROM BAIKIEMTRA"),
            ("DONGTAC", "SELECT MaDT, TenDT, KhauLenh, YeuCauKyThuat, DiemToiDa, ThuTu FROM DONGTAC"),
            ("LOIDONGTAC", "SELECT MaLoi, MaDT, TenLoi, MoTa FROM LOIDONGTAC"),
            ("KEHOACH", "SELECT SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra FROM KEHOACH"),
            ("DSDUKIEMTRA", "SELECT SoDS, SoKH, MaDV, NgayLap, QuanSo, NguoiLap FROM DSDUKIEMTRA"),
            ("CT_DSDUKIEMTRA", "SELECT SoDS, MaHV, TrangThai, LyDoVang FROM CT_DSDUKIEMTRA"),
            ("BANCHAM", "SELECT MaBan, MaBai, TrangThai, LanDongBoCuoi FROM BANCHAM"),
        ]
        for tbl, query in tables_to_copy:
            rows = src.execute(query).fetchall()
            if not rows:
                continue
            cols = len(rows[0])
            placeholders = ", ".join("?" for _ in range(cols))
            dst.executemany(f"INSERT INTO {tbl} VALUES ({placeholders})", [tuple(r) for r in rows])
        dst.commit()


if __name__ == "__main__":
    seed_central()
    seed_desk_offline()
    print(f"[OK] Đã tạo CSDL trung tâm (41 bảng): {DB_PATH}")
    print(f"[OK] Đã tạo CSDL bàn chấm offline: {DESK_DB_PATH}")
