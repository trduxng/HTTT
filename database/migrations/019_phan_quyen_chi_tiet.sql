-- 019: Phân quyền chi tiết theo bộ phận (ma trận đã duyệt 08/12/2026).
--  - Thêm hồ sơ 'TruongPhong' (Trưởng phòng Đào tạo): duyệt, khoá kết quả; xử lý cảnh báo DSS.
--  - Thêm quyền xem tách khỏi quyền thao tác: DANHSACH.XEM, BANCHAM.XEM, PHUCTRA.XEM;
--    quyền thao tác mới: KETQUA.DUYET, DSS.XULY, DSS.DOICHUNG.
-- SQLite không sửa được CHECK nên dựng lại NGUOIDUNG_VAITRO (không bảng nào tham chiếu tới nó). Vẫn 41 bảng.
PRAGMA foreign_keys = OFF;

CREATE TABLE NGUOIDUNG_VAITRO_moi (
    MaND       TEXT NOT NULL REFERENCES NGUOIDUNG(MaND) ON DELETE NO ACTION,
    MaVT       TEXT NOT NULL REFERENCES VAITRO(MaVT) ON DELETE NO ACTION,
    MaDVPhamVi TEXT REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    TuNgay     TEXT NOT NULL,
    DenNgay    TEXT,
    HoSo       TEXT NOT NULL DEFAULT 'MacDinh'
      CHECK (HoSo IN ('MacDinh', 'TroLy', 'TruongPhong', 'QuanTri', 'BanGiamDoc', 'ChiHuy', 'ToTruong')),
    PRIMARY KEY (MaND, MaVT)
);
INSERT INTO NGUOIDUNG_VAITRO_moi (MaND, MaVT, MaDVPhamVi, TuNgay, DenNgay, HoSo)
  SELECT MaND, MaVT, MaDVPhamVi, TuNgay, DenNgay, HoSo FROM NGUOIDUNG_VAITRO;
DROP TABLE NGUOIDUNG_VAITRO;
ALTER TABLE NGUOIDUNG_VAITRO_moi RENAME TO NGUOIDUNG_VAITRO;

-- CSDL đã có dữ liệu: bổ sung quyền mới (CSDL mới tạo thì seed tự nạp, bảng QUYEN còn trống nên bỏ qua).
INSERT INTO QUYEN (MaQuyen, DoiTuong, ThaoTac)
  SELECT v.column1, v.column2, v.column3 FROM (VALUES
    ('DANHSACH.XEM', 'DSDUKIEMTRA', 'Xem'),
    ('BANCHAM.XEM', 'BANCHAM, NHATKY_BAN', 'Xem'),
    ('KETQUA.DUYET', 'KETQUA', 'Duyệt, khoá'),
    ('PHUCTRA.XEM', 'DONPHUCTRA, PHIEUTRALOI', 'Xem'),
    ('DSS.XULY', 'CANHBAO', 'Ghi quyết định xử lý'),
    ('DSS.DOICHUNG', 'PHANTICH_TONGHOP', 'Lấy mẫu chấm đối chứng')) v
  WHERE EXISTS (SELECT 1 FROM QUYEN) AND v.column1 NOT IN (SELECT MaQuyen FROM QUYEN);
INSERT INTO VAITRO_QUYEN (MaVT, MaQuyen, ChiCuaMinh)
  SELECT 'VT03', q.MaQuyen, '' FROM QUYEN q
  WHERE q.MaQuyen IN ('DANHSACH.XEM', 'BANCHAM.XEM', 'KETQUA.DUYET', 'PHUCTRA.XEM', 'DSS.XULY', 'DSS.DOICHUNG')
    AND NOT EXISTS (SELECT 1 FROM VAITRO_QUYEN x WHERE x.MaVT = 'VT03' AND x.MaQuyen = q.MaQuyen);
UPDATE QUYEN SET ThaoTac = 'Tính điểm, xếp loại' WHERE MaQuyen = 'KETQUA.TINH';
UPDATE QUYEN SET ThaoTac = 'Xử lý xung đột' WHERE MaQuyen = 'BANCHAM.GIAMSAT';

-- Tài khoản mẫu trưởng phòng chuyển sang hồ sơ mới.
UPDATE NGUOIDUNG_VAITRO SET HoSo = 'TruongPhong'
  WHERE MaVT = 'VT03' AND MaND IN (SELECT MaND FROM NGUOIDUNG WHERE TenDangNhap = 'truongphong_dt');

PRAGMA foreign_keys = ON;
