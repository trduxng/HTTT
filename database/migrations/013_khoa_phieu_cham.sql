-- ============================================================================
-- Migration 013 (PR-01): Khoá phiếu chấm, chỉ mục duy nhất, kiểm tra điểm
--                        và mở rộng trạng thái PHIEUCHAM / BANCHAM.
-- Giữ đúng 41 bảng nghiệp vụ (không thêm bảng mới).
-- ============================================================================

PRAGMA foreign_keys = OFF;

-- ----------------------------------------------------------------------------
-- Điểm (5): Rebuild BANCHAM để thêm trạng thái 'Ngoại tuyến' vào CHECK
-- ----------------------------------------------------------------------------
CREATE TABLE BANCHAM_moi (
    MaBan         TEXT PRIMARY KEY,
    MaBai         TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai) ON DELETE NO ACTION,
    TrangThai     TEXT NOT NULL CHECK (TrangThai IN ('Trực tuyến', 'Ngoại tuyến', 'Mất kết nối', 'Hỏng')),
    LanDongBoCuoi TEXT
);

INSERT INTO BANCHAM_moi (MaBan, MaBai, TrangThai, LanDongBoCuoi)
SELECT MaBan, MaBai, TrangThai, LanDongBoCuoi FROM BANCHAM;

DROP TABLE BANCHAM;
ALTER TABLE BANCHAM_moi RENAME TO BANCHAM;

-- ----------------------------------------------------------------------------
-- Điểm (3): Rebuild PHIEUCHAM để thêm 'Xung đột' vào CHECK, xoá chỉ mục cũ
--           idx_phieucham_sokh_mahv và tạo partial unique index
--           ux_phieucham_kh_hv_lan.
-- ----------------------------------------------------------------------------
CREATE TABLE PHIEUCHAM_moi (
    SoPhieu         TEXT PRIMARY KEY,
    SoKH            TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaHV            TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    LanKT           INTEGER NOT NULL CHECK (LanKT IN (1, 2)),
    MaCB            TEXT NOT NULL REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    MaBai           TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai) ON DELETE NO ACTION,
    NgayCham        TEXT NOT NULL,
    TrangThai       TEXT NOT NULL CHECK (TrangThai IN ('Chưa xác nhận', 'Đã xác nhận', 'Xung đột')),
    MaCBXacNhan     TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    MaBan           TEXT REFERENCES BANCHAM(MaBan) ON DELETE NO ACTION,
    DaDongBo        INTEGER NOT NULL DEFAULT 1 CHECK (DaDongBo IN (0, 1)),
    ThoiDiemXacNhan TEXT,
    MaKiemTra       TEXT,                     -- SHA-256 toàn vẹn các trường điểm
    NguonCham       TEXT NOT NULL DEFAULT 'GK', -- Lớp chờ mở rộng AI (mặc định GK)
    MaPB            TEXT,                     -- Lớp chờ mở rộng AI (để trống)
    NguoiTao        TEXT,
    ThoiDiemTao     TEXT,
    NguoiSua        TEXT,
    ThoiDiemSua     TEXT,
    CHECK (MaCBXacNhan IS NULL OR MaCBXacNhan <> MaCB)
);

INSERT INTO PHIEUCHAM_moi (
    SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai,
    MaCBXacNhan, MaBan, DaDongBo, ThoiDiemXacNhan, MaKiemTra,
    NguonCham, MaPB, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua
)
SELECT
    SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai,
    MaCBXacNhan, MaBan, DaDongBo, ThoiDiemXacNhan, MaKiemTra,
    NguonCham, MaPB, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua
FROM PHIEUCHAM;

DROP INDEX IF EXISTS idx_phieucham_sokh_mahv;
DROP TABLE PHIEUCHAM;
ALTER TABLE PHIEUCHAM_moi RENAME TO PHIEUCHAM;

CREATE UNIQUE INDEX ux_phieucham_kh_hv_lan
    ON PHIEUCHAM(SoKH, MaHV, LanKT)
    WHERE TrangThai <> 'Xung đột';

-- ----------------------------------------------------------------------------
-- Điểm (1): Trigger bảo vệ PHIEUCHAM đã xác nhận
--   - Chỉ cho phép đúng một thay đổi: DaDongBo 0 -> 1 (+ NguoiSua, ThoiDiemSua)
--   - Khoá toàn bộ 16 cột lõi còn lại
--   - Tạo lại trigger chặn DELETE trên PHIEUCHAM đã xác nhận (bị xoá khi DROP TABLE)
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_block_update_phieucham_xacnhan;
CREATE TRIGGER trg_block_update_phieucham_xacnhan
BEFORE UPDATE ON PHIEUCHAM
WHEN OLD.TrangThai = 'Đã xác nhận'
 AND NOT (
      OLD.DaDongBo = 0 AND NEW.DaDongBo = 1
  AND NEW.SoPhieu IS OLD.SoPhieu         AND NEW.SoKH IS OLD.SoKH
  AND NEW.MaHV IS OLD.MaHV               AND NEW.LanKT IS OLD.LanKT
  AND NEW.MaCB IS OLD.MaCB               AND NEW.MaBai IS OLD.MaBai
  AND NEW.NgayCham IS OLD.NgayCham       AND NEW.TrangThai IS OLD.TrangThai
  AND NEW.MaCBXacNhan IS OLD.MaCBXacNhan AND NEW.MaBan IS OLD.MaBan
  AND NEW.ThoiDiemXacNhan IS OLD.ThoiDiemXacNhan
  AND NEW.MaKiemTra IS OLD.MaKiemTra
  AND NEW.NguonCham IS OLD.NguonCham     AND NEW.MaPB IS OLD.MaPB
  AND NEW.NguoiTao IS OLD.NguoiTao       AND NEW.ThoiDiemTao IS OLD.ThoiDiemTao
 )
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được sửa phiếu chấm đã được tổ trưởng xác nhận!');
END;

DROP TRIGGER IF EXISTS trg_block_delete_phieucham_xacnhan;
CREATE TRIGGER trg_block_delete_phieucham_xacnhan
BEFORE DELETE ON PHIEUCHAM
WHEN OLD.TrangThai = 'Đã xác nhận'
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được xóa phiếu chấm đã xác nhận!');
END;

-- ----------------------------------------------------------------------------
-- Điểm (2): 3 trigger BEFORE UPDATE/INSERT/DELETE trên CT_PHIEUCHAM
--           chặn thao tác khi phiếu cha đã xác nhận
-- ----------------------------------------------------------------------------
CREATE TRIGGER trg_block_upd_ct_phieucham_xacnhan
BEFORE UPDATE ON CT_PHIEUCHAM
WHEN EXISTS (SELECT 1 FROM PHIEUCHAM WHERE SoPhieu = OLD.SoPhieu AND TrangThai = 'Đã xác nhận')
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được sửa điểm của phiếu đã xác nhận!');
END;

CREATE TRIGGER trg_block_ins_ct_phieucham_xacnhan
BEFORE INSERT ON CT_PHIEUCHAM
WHEN EXISTS (SELECT 1 FROM PHIEUCHAM WHERE SoPhieu = NEW.SoPhieu AND TrangThai = 'Đã xác nhận')
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được thêm điểm vào phiếu đã xác nhận!');
END;

CREATE TRIGGER trg_block_del_ct_phieucham_xacnhan
BEFORE DELETE ON CT_PHIEUCHAM
WHEN EXISTS (SELECT 1 FROM PHIEUCHAM WHERE SoPhieu = OLD.SoPhieu AND TrangThai = 'Đã xác nhận')
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được xoá điểm của phiếu đã xác nhận!');
END;

-- ----------------------------------------------------------------------------
-- Điểm (4): 2 trigger BEFORE INSERT và BEFORE UPDATE OF Diem trên CT_PHIEUCHAM
--           chặn điểm vượt quá DONGTAC.DiemToiDa
-- ----------------------------------------------------------------------------
CREATE TRIGGER trg_check_ct_phieucham_diem_ins
BEFORE INSERT ON CT_PHIEUCHAM
WHEN NEW.Diem > (SELECT DiemToiDa FROM DONGTAC WHERE MaDT = NEW.MaDT)
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Điểm vượt quá điểm tối đa của động tác!');
END;

CREATE TRIGGER trg_check_ct_phieucham_diem_upd
BEFORE UPDATE OF Diem ON CT_PHIEUCHAM
WHEN NEW.Diem > (SELECT DiemToiDa FROM DONGTAC WHERE MaDT = NEW.MaDT)
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Điểm vượt quá điểm tối đa của động tác!');
END;

PRAGMA foreign_keys = ON;
PRAGMA foreign_key_check;
