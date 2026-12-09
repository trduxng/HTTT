-- ============================================================================
-- Migration 020: Bộ đề thi kiểm tra Điều lệnh đội ngũ (ĐỀ 01 – ĐỀ 10, HV năm 3).
-- - Mở rộng DONGTAC theo từng Đề (MaDe, TenDe, Phan, CauHoi) và bỏ UNIQUE trên ThuTu
--   để mỗi đề có tối đa 7 mục chấm riêng (tổng điểm tối đa mỗi đề = 10.0).
-- - Thêm cột MaDe vào PHIEUCHAM để gắn đúng đề thi của từng học viên.
-- - Giữ đúng 41 bảng nghiệp vụ (không thêm bảng mới).
-- ============================================================================

PRAGMA foreign_keys = OFF;

CREATE TABLE DONGTAC_moi (
    MaDT          TEXT PRIMARY KEY,
    MaDe          TEXT NOT NULL DEFAULT 'DE01',
    TenDe         TEXT NOT NULL DEFAULT '',
    Phan          TEXT NOT NULL DEFAULT 'Câu 1',
    CauHoi        TEXT NOT NULL DEFAULT '',
    TenDT         TEXT NOT NULL,
    KhauLenh      TEXT NOT NULL,
    YeuCauKyThuat TEXT NOT NULL,
    DiemToiDa     REAL NOT NULL CHECK (DiemToiDa > 0),
    ThuTu         INTEGER NOT NULL CHECK (ThuTu BETWEEN 1 AND 10)
);

INSERT INTO DONGTAC_moi (MaDT, MaDe, TenDe, Phan, CauHoi, TenDT, KhauLenh, YeuCauKyThuat, DiemToiDa, ThuTu)
SELECT MaDT, 'DE01', 'ĐỀ 01', 'Thực hành', TenDT, TenDT, KhauLenh, YeuCauKyThuat, DiemToiDa, ThuTu
  FROM DONGTAC;

DROP TRIGGER IF EXISTS trg_check_ct_phieucham_diem_ins;
DROP TRIGGER IF EXISTS trg_check_ct_phieucham_diem_upd;

DROP TABLE DONGTAC;
ALTER TABLE DONGTAC_moi RENAME TO DONGTAC;

CREATE INDEX idx_dongtac_made ON DONGTAC(MaDe, ThuTu);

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

ALTER TABLE PHIEUCHAM ADD COLUMN MaDe TEXT;

PRAGMA foreign_keys = ON;
