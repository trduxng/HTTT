-- ============================================================================
-- CSDL MÁY CHỦ NỘI BỘ TIỂU ĐOÀN — NHÓM 24 (KHỚP 100% BÁO CÁO v12_Final)
-- Hệ quản trị: SQLite 3 (chế độ WAL) + Node.js (better-sqlite3)
-- Quy mô: 1 Tiểu đoàn (450 học viên, 6 đại đội c1–c6), 04 bàn chấm (BANCHAM)
-- Tổng: 41 bảng (25 nghiệp vụ + 8 kiểm soát + 8 ISR & Hỗ trợ ra quyết định)
--       + 4 chỉ mục tối ưu + 7 Trigger bảo vệ toàn vẹn
-- ============================================================================

PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

-- ============================================================================
-- A. 25 BẢNG NGHIỆP VỤ (PHẦN 3 + CẬP NHẬT PHẦN 4 & PHẦN 11)
-- ============================================================================

CREATE TABLE DM_NGANH (
    MaNganh   TEXT PRIMARY KEY,
    TenNganh  TEXT NOT NULL,
    MaLinhVuc TEXT NOT NULL
);

CREATE TABLE DM_CAPBAC (
    MaCapBac   TEXT PRIMARY KEY,
    TenCapBac  TEXT NOT NULL,
    NhomCapBac TEXT NOT NULL
);

CREATE TABLE DONVI (
    MaDV        TEXT PRIMARY KEY,
    TenDV       TEXT NOT NULL,
    CapDV       TEXT NOT NULL CHECK (CapDV IN ('Tiểu đoàn', 'Đại đội', 'Lớp')),
    MaDVCapTren TEXT REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    CHECK (MaDVCapTren IS NULL OR MaDVCapTren <> MaDV)
);

CREATE TABLE HOCVIEN (
    MaHV          TEXT PRIMARY KEY,
    HoDem         TEXT NOT NULL,
    Ten           TEXT NOT NULL,
    NgaySinhMaHoa TEXT NOT NULL,        -- AES-256-GCM (Base64)
    MaGiaDanh     TEXT NOT NULL UNIQUE, -- HMAC-SHA256(MaHV, secret) 16 ký tự
    GioiTinh      TEXT NOT NULL CHECK (GioiTinh IN ('Nam', 'Nữ')),
    MaCapBac      TEXT NOT NULL REFERENCES DM_CAPBAC(MaCapBac) ON DELETE NO ACTION,
    MaNganh       TEXT NOT NULL REFERENCES DM_NGANH(MaNganh) ON DELETE NO ACTION,
    MaDV          TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    KhoaHoc       TEXT NOT NULL
);

CREATE TABLE CANBO (
    MaCB     TEXT PRIMARY KEY,
    HoDem    TEXT NOT NULL,
    Ten      TEXT NOT NULL,
    MaCapBac TEXT NOT NULL REFERENCES DM_CAPBAC(MaCapBac) ON DELETE NO ACTION,
    ChucVu   TEXT NOT NULL,
    MaDV     TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION
);

CREATE TABLE BAIKIEMTRA (
    MaBai        TEXT PRIMARY KEY,
    TenBai       TEXT NOT NULL,
    DiaDiem      TEXT NOT NULL,
    SoBanChuKhao INTEGER NOT NULL CHECK (SoBanChuKhao > 0)
);

CREATE TABLE DONGTAC (
    MaDT          TEXT PRIMARY KEY,
    TenDT         TEXT NOT NULL,
    KhauLenh      TEXT NOT NULL,
    YeuCauKyThuat TEXT NOT NULL,
    DiemToiDa     REAL NOT NULL CHECK (DiemToiDa > 0),
    ThuTu         INTEGER NOT NULL UNIQUE CHECK (ThuTu BETWEEN 1 AND 7)
);

CREATE TABLE LOIDONGTAC (
    MaLoi  TEXT PRIMARY KEY,
    MaDT   TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    TenLoi TEXT NOT NULL,
    MoTa   TEXT NOT NULL
);

CREATE TABLE XEPLOAI (
    MaXL    TEXT PRIMARY KEY,
    TenXL   TEXT NOT NULL,
    DiemTu  REAL NOT NULL,
    DiemDen REAL NOT NULL,
    CHECK (DiemTu < DiemDen)
);

CREATE TABLE KEHOACH (
    SoKH        TEXT PRIMARY KEY,
    NgayLap     TEXT NOT NULL,
    NamHoc      TEXT NOT NULL,
    DotKT       INTEGER NOT NULL,
    TuNgay      TEXT NOT NULL,
    DenNgay     TEXT NOT NULL,
    HanPhucTra  TEXT NOT NULL,
    MaCBLap     TEXT NOT NULL REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    NguoiTao    TEXT,
    ThoiDiemTao TEXT,
    NguoiSua    TEXT,
    ThoiDiemSua TEXT,
    UNIQUE (NamHoc, DotKT),
    CHECK (TuNgay <= DenNgay AND DenNgay <= HanPhucTra)
);

CREATE TABLE LICHKIEMTRA (
    SoKH   TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaDV   TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    NgayKT TEXT NOT NULL,
    Buoi   TEXT NOT NULL CHECK (Buoi IN ('Sáng', 'Chiều')),
    MaBai  TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai) ON DELETE NO ACTION,
    PRIMARY KEY (SoKH, MaDV)
);

CREATE TABLE DSDUKIEMTRA (
    SoDS     TEXT PRIMARY KEY,
    SoKH     TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaDV     TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    NgayLap  TEXT NOT NULL,
    QuanSo   INTEGER NOT NULL CHECK (QuanSo > 0),
    NguoiLap TEXT NOT NULL,
    UNIQUE (SoKH, MaDV)
);

CREATE TABLE CT_DSDUKIEMTRA (
    SoDS      TEXT NOT NULL REFERENCES DSDUKIEMTRA(SoDS) ON DELETE NO ACTION,
    MaHV      TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    TrangThai TEXT NOT NULL CHECK (TrangThai IN ('Dự kiểm tra', 'Kiểm tra bù')),
    LyDoVang  TEXT,
    PRIMARY KEY (SoDS, MaHV),
    CHECK (TrangThai <> 'Kiểm tra bù' OR (LyDoVang IS NOT NULL AND LENGTH(TRIM(LyDoVang)) > 0))
);

CREATE TABLE BANCHAM (
    MaBan         TEXT PRIMARY KEY,
    MaBai         TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai) ON DELETE NO ACTION,
    TrangThai     TEXT NOT NULL CHECK (TrangThai IN ('Trực tuyến', 'Mất kết nối', 'Hỏng')),
    LanDongBoCuoi TEXT
);

CREATE TABLE PHIEUCHAM (
    SoPhieu         TEXT PRIMARY KEY,
    SoKH            TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaHV            TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    LanKT           INTEGER NOT NULL CHECK (LanKT IN (1, 2)),
    MaCB            TEXT NOT NULL REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    MaBai           TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai) ON DELETE NO ACTION,
    NgayCham        TEXT NOT NULL,
    TrangThai       TEXT NOT NULL CHECK (TrangThai IN ('Chưa xác nhận', 'Đã xác nhận')),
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

CREATE TABLE CT_PHIEUCHAM (
    SoPhieu TEXT NOT NULL REFERENCES PHIEUCHAM(SoPhieu) ON DELETE NO ACTION,
    MaDT    TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    Diem    REAL NOT NULL CHECK (Diem >= 0),
    DiemAI  REAL, -- Lớp chờ mở rộng AI (để trống, chỉ dùng khi tích hợp AI)
    MaLoi   TEXT REFERENCES LOIDONGTAC(MaLoi) ON DELETE NO ACTION,
    PRIMARY KEY (SoPhieu, MaDT)
);

CREATE TABLE MINHCHUNG (
    MaMC        TEXT PRIMARY KEY,
    SoPhieu     TEXT NOT NULL UNIQUE REFERENCES PHIEUCHAM(SoPhieu) ON DELETE NO ACTION,
    DuongDan    TEXT NOT NULL, -- Ảnh chụp phiếu chấm giấy có chữ ký
    ThoiDiemGhi TEXT NOT NULL,
    MaBamTep    TEXT NOT NULL, -- SHA-256 tệp ảnh (TH3)
    MaKhoa      TEXT NOT NULL,
    HanLuuTru   TEXT NOT NULL
);

CREATE TABLE KETQUA (
    SoKH           TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaHV           TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    DiemTB         REAL NOT NULL,
    MaXL           TEXT NOT NULL REFERENCES XEPLOAI(MaXL) ON DELETE NO ACTION,
    PhaiKTLai      TEXT NOT NULL CHECK (PhaiKTLai IN ('C', 'K')),
    NgayDuyet      TEXT,
    TrangThaiDuyet TEXT NOT NULL DEFAULT 'Chờ duyệt' CHECK (TrangThaiDuyet IN ('Chờ duyệt', 'Đã duyệt')),
    MaCBDuyet      TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    MaKiemTra      TEXT, -- SHA-256 toàn vẹn
    PRIMARY KEY (SoKH, MaHV)
);

CREATE TABLE DONPHUCTRA (
    SoDon        TEXT PRIMARY KEY,
    SoKH         TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaHV         TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    NgayNop      TEXT NOT NULL,
    XacNhanDonVi TEXT NOT NULL,
    TrangThai    TEXT NOT NULL CHECK (TrangThai IN ('Không xem xét', 'Chờ phúc tra', 'Đã xử lý')),
    LyDoKhongXet TEXT,
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT
);

CREATE TABLE CT_DONPHUCTRA (
    SoDon      TEXT NOT NULL REFERENCES DONPHUCTRA(SoDon) ON DELETE NO ACTION,
    MaDT       TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    LyDoDeNghi TEXT NOT NULL,
    PRIMARY KEY (SoDon, MaDT)
);

CREATE TABLE PHIEUTRALOI (
    SoPTL       TEXT PRIMARY KEY,
    SoDon       TEXT NOT NULL UNIQUE REFERENCES DONPHUCTRA(SoDon) ON DELETE NO ACTION,
    NgayLap     TEXT NOT NULL,
    MaCBPhucTra TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    KetLuan     TEXT NOT NULL CHECK (KetLuan IN ('Không xem xét', 'Giữ nguyên', 'Điều chỉnh')),
    NguoiTao    TEXT,
    ThoiDiemTao TEXT,
    NguoiSua    TEXT,
    ThoiDiemSua TEXT
);

CREATE TABLE CT_PHIEUTRALOI (
    SoPTL   TEXT NOT NULL REFERENCES PHIEUTRALOI(SoPTL) ON DELETE NO ACTION,
    MaDT    TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    DiemCu  REAL NOT NULL CHECK (DiemCu >= 0),
    DiemMoi REAL NOT NULL CHECK (DiemMoi >= 0),
    PRIMARY KEY (SoPTL, MaDT)
);

CREATE TABLE PHIEUDANGKY (
    SoPDK        TEXT PRIMARY KEY,
    MaDV         TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    NgayLap      TEXT NOT NULL,
    NgayTap      TEXT NOT NULL,
    Buoi         TEXT NOT NULL CHECK (Buoi IN ('Sáng', 'Chiều')),
    MaBai        TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai) ON DELETE NO ACTION,
    MaCBHuongDan TEXT NOT NULL REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    CHECK (NgayLap <= NgayTap)
);

CREATE TABLE CT_PHIEUDANGKY (
    SoPDK  TEXT NOT NULL REFERENCES PHIEUDANGKY(SoPDK) ON DELETE NO ACTION,
    MaHV   TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    GhiChu TEXT,
    PRIMARY KEY (SoPDK, MaHV)
);

CREATE TABLE PHIEUNHANXET (
    SoPNX         TEXT PRIMARY KEY,
    SoPDK         TEXT NOT NULL REFERENCES PHIEUDANGKY(SoPDK) ON DELETE NO ACTION,
    MaHV          TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    MaCB          TEXT NOT NULL REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    NgayLap       TEXT NOT NULL,
    KetQuaSauBuoi TEXT NOT NULL CHECK (KetQuaSauBuoi IN ('Đạt yêu cầu', 'Cần luyện tập tiếp'))
);

CREATE TABLE CT_PHIEUNHANXET (
    SoPNX         TEXT NOT NULL REFERENCES PHIEUNHANXET(SoPNX) ON DELETE NO ACTION,
    MaLoi         TEXT NOT NULL REFERENCES LOIDONGTAC(MaLoi) ON DELETE NO ACTION,
    MucDo         TEXT NOT NULL CHECK (MucDo IN ('Nhẹ', 'Trung bình', 'Nặng')),
    HuongKhacPhuc TEXT NOT NULL,
    MoTaThem      TEXT,
    PRIMARY KEY (SoPNX, MaLoi)
);

-- ============================================================================
-- B. 7 BẢNG KIỂM SOÁT CÒN LẠI (BANCHAM đã khai báo ở trên -> đủ 8 bảng kiểm soát)
-- ============================================================================

CREATE TABLE NGUOIDUNG (
    MaND        TEXT PRIMARY KEY,
    TenDangNhap TEXT NOT NULL UNIQUE,
    MatKhauBam  TEXT NOT NULL, -- PBKDF2-SHA256
    Muoi        TEXT NOT NULL,
    MaCB        TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    MaHV        TEXT REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    TrangThai   TEXT NOT NULL CHECK (TrangThai IN ('Hoạt động', 'Khoá', 'Ngừng')),
    SoLanSai    INTEGER NOT NULL DEFAULT 0,
    KhoaDen     TEXT
);

CREATE TABLE VAITRO (
    MaVT  TEXT PRIMARY KEY, -- VT01: Học viên, VT02: Khoa QSC, VT03: Phòng Đào tạo
    TenVT TEXT NOT NULL
);

CREATE TABLE QUYEN (
    MaQuyen  TEXT PRIMARY KEY,
    DoiTuong TEXT NOT NULL,
    ThaoTac  TEXT NOT NULL
);

CREATE TABLE VAITRO_QUYEN (
    MaVT       TEXT NOT NULL REFERENCES VAITRO(MaVT) ON DELETE NO ACTION,
    MaQuyen    TEXT NOT NULL REFERENCES QUYEN(MaQuyen) ON DELETE NO ACTION,
    ChiCuaMinh TEXT NOT NULL DEFAULT '' CHECK (ChiCuaMinh IN ('', 'C')),
    PRIMARY KEY (MaVT, MaQuyen)
);

CREATE TABLE NGUOIDUNG_VAITRO (
    MaND       TEXT NOT NULL REFERENCES NGUOIDUNG(MaND) ON DELETE NO ACTION,
    MaVT       TEXT NOT NULL REFERENCES VAITRO(MaVT) ON DELETE NO ACTION,
    MaDVPhamVi TEXT REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    TuNgay     TEXT NOT NULL,
    DenNgay    TEXT,
    PRIMARY KEY (MaND, MaVT)
);

CREATE TABLE NHATKY_TRUYCAP (
    MaNK     INTEGER PRIMARY KEY AUTOINCREMENT,
    MaND     TEXT REFERENCES NGUOIDUNG(MaND) ON DELETE NO ACTION,
    ThoiDiem TEXT NOT NULL,
    MayTram  TEXT NOT NULL,
    HanhDong TEXT NOT NULL,
    KetQua   TEXT NOT NULL CHECK (KetQua IN ('Thành công', 'Thất bại'))
);

CREATE TABLE NHATKY_THAYDOI (
    MaTD       INTEGER PRIMARY KEY AUTOINCREMENT,
    TenBang    TEXT NOT NULL,
    KhoaBanGhi TEXT NOT NULL,
    TenTruong  TEXT NOT NULL,
    GiaTriCu   TEXT,
    GiaTriMoi  TEXT,
    MaND       TEXT NOT NULL REFERENCES NGUOIDUNG(MaND) ON DELETE NO ACTION,
    ThoiDiem   TEXT NOT NULL,
    CanCu      TEXT,
    MaBamChuoi TEXT NOT NULL
);

-- ============================================================================
-- C. 8 BẢNG ISR & HỖ TRỢ RA QUYẾT ĐỊNH (PHẦN 6 & PHẦN 7)
-- ============================================================================

CREATE TABLE PHANTICH_TONGHOP (
    MaPT         TEXT PRIMARY KEY,
    Ky           TEXT NOT NULL,
    MaDV         TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    MaDT         TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    SoLuot       INTEGER NOT NULL,
    TyLeDat      REAL NOT NULL,
    SoLoi        INTEGER NOT NULL,
    ThoiDiemTinh TEXT NOT NULL
);

CREATE TABLE NHATKY_BAN (
    MaBan           TEXT NOT NULL REFERENCES BANCHAM(MaBan) ON DELETE NO ACTION,
    ThoiDiem        TEXT NOT NULL,
    TrangThai       TEXT NOT NULL,
    SoLuotChoDongBo INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (MaBan, ThoiDiem)
);

CREATE TABLE DOICHUNG (
    MaDC         TEXT PRIMARY KEY,
    SoPhieu      TEXT NOT NULL REFERENCES PHIEUCHAM(SoPhieu) ON DELETE NO ACTION,
    MaCBDoiChung TEXT NOT NULL REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    LyDoChon     TEXT NOT NULL,
    NgayDoiChung TEXT NOT NULL
);

CREATE TABLE CT_DOICHUNG (
    MaDC     TEXT NOT NULL REFERENCES DOICHUNG(MaDC) ON DELETE NO ACTION,
    MaDT     TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    DiemLan1 REAL NOT NULL,
    DiemGK   REAL NOT NULL,
    PRIMARY KEY (MaDC, MaDT)
);

CREATE TABLE CHITIEU_HUANLUYEN (
    SoKH          TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaDV          TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    TyLeDatKH     REAL NOT NULL,
    TyLeKhaGioiKH REAL NOT NULL,
    PRIMARY KEY (SoKH, MaDV)
);

CREATE TABLE KEHOACH_LUYENTAP (
    MaKHLT   TEXT PRIMARY KEY,
    MaDV     TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    Thang    TEXT NOT NULL,
    SoBuoiKH INTEGER NOT NULL,
    SoLuotKH INTEGER NOT NULL
);

CREATE TABLE QUYTAC_CANHBAO (
    MaQT      TEXT PRIMARY KEY,
    TenQT     TEXT NOT NULL,
    ChiSo     TEXT NOT NULL,
    Nguong    REAL NOT NULL,
    MucDo     TEXT NOT NULL CHECK (MucDo IN ('Đỏ', 'Vàng', 'Thông tin')),
    NguoiNhan TEXT NOT NULL
);

CREATE TABLE CANHBAO (
    MaCanhBao TEXT PRIMARY KEY,
    MaQT      TEXT NOT NULL REFERENCES QUYTAC_CANHBAO(MaQT) ON DELETE NO ACTION,
    DoiTuong  TEXT NOT NULL,
    GiaTri    REAL NOT NULL,
    ThoiDiem  TEXT NOT NULL,
    TrangThai TEXT NOT NULL CHECK (TrangThai IN ('Mới', 'Đã xử lý')),
    MaCBXuLy  TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    QuyetDinh TEXT
);

-- ============================================================================
-- D. CHỈ MỤC TỐI ƯU & 7 TRIGGER BẢO VỆ TOÀN VẸN
-- ============================================================================

CREATE INDEX idx_phieucham_sokh_mahv ON PHIEUCHAM(SoKH, MaHV);
CREATE INDEX idx_ct_dsdukiemtra_mahv ON CT_DSDUKIEMTRA(MaHV);
CREATE INDEX idx_donphuctra_sokh_trangthai ON DONPHUCTRA(SoKH, TrangThai);
CREATE INDEX idx_hocvien_madv ON HOCVIEN(MaDV);

CREATE TRIGGER trg_block_update_ketqua_daduyet
BEFORE UPDATE ON KETQUA
WHEN OLD.TrangThaiDuyet = 'Đã duyệt'
  AND NOT EXISTS (
      SELECT 1 FROM PHIEUTRALOI ptl
      JOIN DONPHUCTRA dpt ON ptl.SoDon = dpt.SoDon
      WHERE dpt.SoKH = NEW.SoKH AND dpt.MaHV = NEW.MaHV AND ptl.KetLuan = 'Điều chỉnh'
  )
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT (TH1): Không được sửa kết quả đã duyệt nếu không qua phiếu trả lời phúc tra!');
END;

CREATE TRIGGER trg_block_delete_ketqua_daduyet
BEFORE DELETE ON KETQUA
WHEN OLD.TrangThaiDuyet = 'Đã duyệt'
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được xóa kết quả đã duyệt!');
END;

CREATE TRIGGER trg_block_update_phieucham_xacnhan
BEFORE UPDATE ON PHIEUCHAM
WHEN OLD.TrangThai = 'Đã xác nhận' AND NEW.DaDongBo = OLD.DaDongBo
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được sửa phiếu chấm đã được tổ trưởng xác nhận!');
END;

CREATE TRIGGER trg_block_delete_phieucham_xacnhan
BEFORE DELETE ON PHIEUCHAM
WHEN OLD.TrangThai = 'Đã xác nhận'
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được xóa phiếu chấm đã xác nhận!');
END;

CREATE TRIGGER trg_immutable_nhatky_thaydoi_upd
BEFORE UPDATE ON NHATKY_THAYDOI
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Nhật ký thay đổi là bất biến, cấm sửa!');
END;

CREATE TRIGGER trg_immutable_nhatky_thaydoi_del
BEFORE DELETE ON NHATKY_THAYDOI
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Nhật ký thay đổi là bất biến, cấm xóa!');
END;

CREATE TRIGGER trg_immutable_nhatky_truycap_del
BEFORE DELETE ON NHATKY_TRUYCAP
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Nhật ký truy cập là bất biến, cấm xóa!');
END;