-- 014: Hồ sơ người dùng (phương án A đã chốt 07/12/2026, mục 5A.2 kế hoạch). Lương viết, Dũng duyệt.
-- Giữ 3 vai trò VT01–VT03 như báo cáo; tách quyền trong VT03 bằng cột HoSo + MaDVPhamVi. Vẫn đủ 41 bảng.
ALTER TABLE NGUOIDUNG_VAITRO ADD COLUMN HoSo TEXT NOT NULL DEFAULT 'MacDinh'
  CHECK (HoSo IN ('MacDinh', 'TroLy', 'QuanTri', 'BanGiamDoc', 'ChiHuy', 'ToTruong'));

-- Thời điểm đổi mật khẩu gần nhất: phiên tạo trước thời điểm này bị cắt.
ALTER TABLE NGUOIDUNG ADD COLUMN DoiMatKhauLuc TEXT;
