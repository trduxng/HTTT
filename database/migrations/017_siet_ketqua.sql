-- 017 (Lương, PR-07): siết trigger KETQUA và NHATKY_TRUYCAP (ghi chú mục 7 của kế hoạch).
-- 1. Sửa kết quả đã duyệt chỉ khi có phiếu trả lời phúc tra "Điều chỉnh" VÀ đơn đã "Đã xử lý" (v12 chỉ kiểm phiếu trả lời).
-- 2. NHATKY_TRUYCAP chặn cả UPDATE (v12 mới chặn DELETE).

DROP TRIGGER IF EXISTS trg_block_update_ketqua_daduyet;
CREATE TRIGGER trg_block_update_ketqua_daduyet
BEFORE UPDATE ON KETQUA
WHEN OLD.TrangThaiDuyet = 'Đã duyệt'
  AND NOT EXISTS (
      SELECT 1 FROM PHIEUTRALOI ptl
      JOIN DONPHUCTRA dpt ON ptl.SoDon = dpt.SoDon
      WHERE dpt.SoKH = NEW.SoKH AND dpt.MaHV = NEW.MaHV
        AND ptl.KetLuan = 'Điều chỉnh' AND dpt.TrangThai = 'Đã xử lý'
  )
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT (TH1): Không được sửa kết quả đã duyệt nếu không qua phiếu trả lời phúc tra!');
END;

CREATE TRIGGER IF NOT EXISTS trg_immutable_nhatky_truycap_upd
BEFORE UPDATE ON NHATKY_TRUYCAP
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Nhật ký truy cập không được sửa!');
END;
