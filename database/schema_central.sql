-- ============================================================================
-- CSDL TRUNG TÂM CẤP TIỂU ĐOÀN — NHÓM 24 (BÁO CÁO V8)
-- 41 bảng SQLite 3 (WAL mode) + Ràng buộc toàn vẹn + Chỉ mục + Trigger bảo vệ
-- ============================================================================

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;

-- ============================================================================
-- PHẦN A. 25 BẢNG NGHIỆP VỤ
-- ============================================================================

-- 1. DM_NGANH
CREATE TABLE IF NOT EXISTS DM_NGANH (
    MaNganh    TEXT PRIMARY KEY CHECK(length(MaNganh) <= 6),
    TenNganh   TEXT NOT NULL CHECK(length(TenNganh) <= 100),
    MaLinhVuc  TEXT NOT NULL CHECK(length(MaLinhVuc) <= 2)
);

-- 2. DM_CAPBAC
CREATE TABLE IF NOT EXISTS DM_CAPBAC (
    MaCapBac    TEXT PRIMARY KEY CHECK(length(MaCapBac) <= 4),
    TenCapBac   TEXT NOT NULL CHECK(length(TenCapBac) <= 30),
    NhomCapBac  TEXT NOT NULL CHECK(length(NhomCapBac) <= 20)
);

-- 3. DONVI
CREATE TABLE IF NOT EXISTS DONVI (
    MaDV         TEXT PRIMARY KEY CHECK(length(MaDV) <= 10),
    TenDV        TEXT NOT NULL CHECK(length(TenDV) <= 60),
    CapDV        TEXT NOT NULL CHECK(CapDV IN ('Tiểu đoàn', 'Đại đội', 'Lớp')),
    MaDVCapTren  TEXT REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    CHECK(MaDVCapTren IS NULL OR MaDVCapTren != MaDV)
);

-- 4. HOCVIEN (đã bảo vệ quyền riêng tư: NgaySinhMaHoa AES-256-GCM + MaGiaDanh HMAC-SHA256)
CREATE TABLE IF NOT EXISTS HOCVIEN (
    MaHV           TEXT PRIMARY KEY CHECK(length(MaHV) <= 10),
    HoDem          TEXT NOT NULL CHECK(length(HoDem) <= 40),
    Ten            TEXT NOT NULL CHECK(length(Ten) <= 15),
    NgaySinhMaHoa  TEXT NOT NULL CHECK(length(NgaySinhMaHoa) <= 64),
    MaGiaDanh      TEXT NOT NULL UNIQUE CHECK(length(MaGiaDanh) <= 16),
    GioiTinh       TEXT NOT NULL CHECK(GioiTinh IN ('Nam', 'Nữ')),
    MaCapBac       TEXT NOT NULL REFERENCES DM_CAPBAC(MaCapBac) ON DELETE NO ACTION,
    MaNganh        TEXT NOT NULL REFERENCES DM_NGANH(MaNganh) ON DELETE NO ACTION,
    MaDV           TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    KhoaHoc        TEXT NOT NULL CHECK(length(KhoaHoc) <= 4)
);

-- 5. CANBO
CREATE TABLE IF NOT EXISTS CANBO (
    MaCB      TEXT PRIMARY KEY CHECK(length(MaCB) <= 10),
    HoDem     TEXT NOT NULL CHECK(length(HoDem) <= 40),
    Ten       TEXT NOT NULL CHECK(length(Ten) <= 15),
    MaCapBac  TEXT NOT NULL REFERENCES DM_CAPBAC(MaCapBac) ON DELETE NO ACTION,
    ChucVu    TEXT NOT NULL CHECK(length(ChucVu) <= 50),
    MaDV      TEXT REFERENCES DONVI(MaDV) ON DELETE NO ACTION
);

-- 6. BAIKIEMTRA
CREATE TABLE IF NOT EXISTS BAIKIEMTRA (
    MaBai         TEXT PRIMARY KEY CHECK(length(MaBai) <= 6),
    TenBai        TEXT NOT NULL CHECK(length(TenBai) <= 50),
    DiaDiem       TEXT NOT NULL CHECK(length(DiaDiem) <= 100),
    SoBanChuKhao  INTEGER NOT NULL CHECK(SoBanChuKhao > 0 AND SoBanChuKhao <= 99)
);

-- 7. DONGTAC
CREATE TABLE IF NOT EXISTS DONGTAC (
    MaDT           TEXT PRIMARY KEY CHECK(length(MaDT) <= 4),
    TenDT          TEXT NOT NULL CHECK(length(TenDT) <= 30),
    KhauLenh       TEXT NOT NULL CHECK(length(KhauLenh) <= 30),
    YeuCauKyThuat  TEXT NOT NULL CHECK(length(YeuCauKyThuat) <= 255),
    DiemToiDa      REAL NOT NULL CHECK(DiemToiDa > 0),
    ThuTu          INTEGER NOT NULL UNIQUE CHECK(ThuTu BETWEEN 1 AND 7)
);

-- 8. LOIDONGTAC
CREATE TABLE IF NOT EXISTS LOIDONGTAC (
    MaLoi   TEXT PRIMARY KEY CHECK(length(MaLoi) <= 6),
    MaDT    TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    TenLoi  TEXT NOT NULL CHECK(length(TenLoi) <= 60),
    MoTa    TEXT NOT NULL CHECK(length(MoTa) <= 255)
);

-- 9. XEPLOAI
CREATE TABLE IF NOT EXISTS XEPLOAI (
    MaXL     TEXT PRIMARY KEY CHECK(length(MaXL) <= 2),
    TenXL    TEXT NOT NULL CHECK(length(TenXL) <= 10),
    DiemTu   REAL NOT NULL,
    DiemDen  REAL NOT NULL,
    CHECK(DiemTu < DiemDen)
);

-- 33. BANCHAM (khai báo trước PHIEUCHAM để tham chiếu khoá ngoài)
CREATE TABLE IF NOT EXISTS BANCHAM (
    MaBan          TEXT PRIMARY KEY CHECK(length(MaBan) <= 6),
    MaBai          TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai) ON DELETE NO ACTION,
    TrangThai      TEXT NOT NULL DEFAULT 'Trực tuyến' CHECK(TrangThai IN ('Trực tuyến', 'Mất kết nối', 'Hỏng')),
    LanDongBoCuoi  TEXT
);

-- 10. KEHOACH
CREATE TABLE IF NOT EXISTS KEHOACH (
    SoKH         TEXT PRIMARY KEY CHECK(length(SoKH) <= 8),
    NgayLap      TEXT NOT NULL,
    NamHoc       TEXT NOT NULL CHECK(length(NamHoc) <= 9),
    DotKT        INTEGER NOT NULL CHECK(DotKT >= 1 AND DotKT <= 9),
    TuNgay       TEXT NOT NULL,
    DenNgay      TEXT NOT NULL,
    HanPhucTra   TEXT NOT NULL,
    MaCBLap      TEXT NOT NULL REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT,
    CHECK(TuNgay <= DenNgay AND DenNgay <= HanPhucTra),
    UNIQUE(NamHoc, DotKT)
);

-- 11. LICHKIEMTRA
CREATE TABLE IF NOT EXISTS LICHKIEMTRA (
    SoKH         TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaDV         TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    NgayKT       TEXT NOT NULL,
    Buoi         TEXT NOT NULL CHECK(Buoi IN ('Sáng', 'Chiều')),
    MaBai        TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai) ON DELETE NO ACTION,
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT,
    PRIMARY KEY (SoKH, MaDV)
);

-- 12. DSDUKIEMTRA
CREATE TABLE IF NOT EXISTS DSDUKIEMTRA (
    SoDS         TEXT PRIMARY KEY CHECK(length(SoDS) <= 8),
    SoKH         TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaDV         TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    NgayLap      TEXT NOT NULL,
    QuanSo       INTEGER NOT NULL CHECK(QuanSo > 0),
    NguoiLap     TEXT NOT NULL CHECK(length(NguoiLap) <= 50),
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT,
    UNIQUE(SoKH, MaDV)
);

-- 13. CT_DSDUKIEMTRA
CREATE TABLE IF NOT EXISTS CT_DSDUKIEMTRA (
    SoDS         TEXT NOT NULL REFERENCES DSDUKIEMTRA(SoDS) ON DELETE NO ACTION,
    MaHV         TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    TrangThai    TEXT NOT NULL CHECK(TrangThai IN ('Dự kiểm tra', 'Kiểm tra bù')),
    LyDoVang     TEXT CHECK(LyDoVang IS NULL OR length(LyDoVang) <= 50),
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT,
    PRIMARY KEY (SoDS, MaHV),
    CHECK(TrangThai != 'Kiểm tra bù' OR (LyDoVang IS NOT NULL AND length(trim(LyDoVang)) > 0))
);

-- 14. PHIEUCHAM (phiếu chấm bàn giấy / nhập tại bàn, KHÔNG có cột AI)
CREATE TABLE IF NOT EXISTS PHIEUCHAM (
    SoPhieu          TEXT PRIMARY KEY CHECK(length(SoPhieu) <= 10),
    SoKH             TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaHV             TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    LanKT            INTEGER NOT NULL CHECK(LanKT IN (1, 2)),
    MaCB             TEXT NOT NULL REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    MaBai            TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai) ON DELETE NO ACTION,
    NgayCham         TEXT NOT NULL,
    TrangThai        TEXT NOT NULL DEFAULT 'Chưa xác nhận' CHECK(TrangThai IN ('Chưa xác nhận', 'Đã xác nhận', 'Xung đột')),
    MaCBXacNhan      TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    MaBan            TEXT REFERENCES BANCHAM(MaBan) ON DELETE NO ACTION,
    DaDongBo         TEXT NOT NULL DEFAULT 'C' CHECK(DaDongBo IN ('C', 'K')),
    ThoiDiemXacNhan  TEXT,
    MaKiemTra        TEXT CHECK(MaKiemTra IS NULL OR length(MaKiemTra) <= 64),
    NguoiTao         TEXT,
    ThoiDiemTao      TEXT,
    NguoiSua         TEXT,
    ThoiDiemSua      TEXT,
    CHECK(MaCBXacNhan IS NULL OR MaCBXacNhan != MaCB)
);

-- 15. CT_PHIEUCHAM (KHÔNG có DiemAI)
CREATE TABLE IF NOT EXISTS CT_PHIEUCHAM (
    SoPhieu      TEXT NOT NULL REFERENCES PHIEUCHAM(SoPhieu) ON DELETE NO ACTION,
    MaDT         TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    Diem         REAL NOT NULL CHECK(Diem >= 0 AND Diem <= 10),
    MaLoi        TEXT REFERENCES LOIDONGTAC(MaLoi) ON DELETE NO ACTION,
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT,
    PRIMARY KEY (SoPhieu, MaDT)
);

-- 16. MINHCHUNG (ảnh chụp phiếu chấm giấy có chữ ký, KHÔNG có ThoiLuong/DaXoaVideo)
CREATE TABLE IF NOT EXISTS MINHCHUNG (
    MaMC         TEXT PRIMARY KEY CHECK(length(MaMC) <= 12),
    SoPhieu      TEXT NOT NULL UNIQUE REFERENCES PHIEUCHAM(SoPhieu) ON DELETE NO ACTION,
    DuongDan     TEXT NOT NULL CHECK(length(DuongDan) <= 255),
    ThoiDiemGhi  TEXT NOT NULL,
    MaBamTep     TEXT NOT NULL CHECK(length(MaBamTep) <= 64),
    MaKhoa       TEXT CHECK(MaKhoa IS NULL OR length(MaKhoa) <= 10),
    HanLuuTru    TEXT,
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT
);

-- 17. KETQUA
CREATE TABLE IF NOT EXISTS KETQUA (
    SoKH           TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaHV           TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    DiemTB         REAL NOT NULL CHECK(DiemTB >= 0 AND DiemTB <= 10),
    MaXL           TEXT NOT NULL REFERENCES XEPLOAI(MaXL) ON DELETE NO ACTION,
    PhaiKTLai      TEXT NOT NULL CHECK(PhaiKTLai IN ('C', 'K')),
    NgayDuyet      TEXT,
    TrangThaiDuyet TEXT NOT NULL DEFAULT 'Chờ duyệt' CHECK(TrangThaiDuyet IN ('Chờ duyệt', 'Đã duyệt')),
    MaCBDuyet      TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    MaKiemTra      TEXT CHECK(MaKiemTra IS NULL OR length(MaKiemTra) <= 64),
    NguoiTao       TEXT,
    ThoiDiemTao    TEXT,
    NguoiSua       TEXT,
    ThoiDiemSua    TEXT,
    PRIMARY KEY (SoKH, MaHV)
);

-- 18. DONPHUCTRA
CREATE TABLE IF NOT EXISTS DONPHUCTRA (
    SoDon         TEXT PRIMARY KEY CHECK(length(SoDon) <= 8),
    SoKH          TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaHV          TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    NgayNop       TEXT NOT NULL,
    XacNhanDonVi  TEXT CHECK(XacNhanDonVi IS NULL OR length(XacNhanDonVi) <= 50),
    TrangThai     TEXT NOT NULL CHECK(TrangThai IN ('Không xem xét', 'Chờ phúc tra', 'Đã xử lý')),
    LyDoKhongXet  TEXT CHECK(LyDoKhongXet IS NULL OR length(LyDoKhongXet) <= 100),
    NguoiTao      TEXT,
    ThoiDiemTao   TEXT,
    NguoiSua      TEXT,
    ThoiDiemSua   TEXT
);

-- 19. CT_DONPHUCTRA
CREATE TABLE IF NOT EXISTS CT_DONPHUCTRA (
    SoDon        TEXT NOT NULL REFERENCES DONPHUCTRA(SoDon) ON DELETE NO ACTION,
    MaDT         TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    LyDoDeNghi   TEXT NOT NULL CHECK(length(LyDoDeNghi) <= 200),
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT,
    PRIMARY KEY (SoDon, MaDT)
);

-- 20. PHIEUTRALOI
CREATE TABLE IF NOT EXISTS PHIEUTRALOI (
    SoPTL        TEXT PRIMARY KEY CHECK(length(SoPTL) <= 8),
    SoDon        TEXT NOT NULL UNIQUE REFERENCES DONPHUCTRA(SoDon) ON DELETE NO ACTION,
    NgayLap      TEXT NOT NULL,
    MaCBPhucTra  TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    KetLuan      TEXT NOT NULL CHECK(KetLuan IN ('Không xem xét', 'Giữ nguyên', 'Điều chỉnh')),
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT
);

-- 21. CT_PHIEUTRALOI
CREATE TABLE IF NOT EXISTS CT_PHIEUTRALOI (
    SoPTL        TEXT NOT NULL REFERENCES PHIEUTRALOI(SoPTL) ON DELETE NO ACTION,
    MaDT         TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    DiemCu       REAL NOT NULL CHECK(DiemCu >= 0 AND DiemCu <= 10),
    DiemMoi      REAL NOT NULL CHECK(DiemMoi >= 0 AND DiemMoi <= 10),
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT,
    PRIMARY KEY (SoPTL, MaDT)
);

-- 22. PHIEUDANGKY
CREATE TABLE IF NOT EXISTS PHIEUDANGKY (
    SoPDK         TEXT PRIMARY KEY CHECK(length(SoPDK) <= 8),
    MaDV          TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    NgayLap       TEXT NOT NULL,
    NgayTap       TEXT NOT NULL,
    Buoi          TEXT NOT NULL CHECK(Buoi IN ('Sáng', 'Chiều')),
    MaBai         TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai) ON DELETE NO ACTION,
    MaCBHuongDan  TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    NguoiTao      TEXT,
    ThoiDiemTao   TEXT,
    NguoiSua      TEXT,
    ThoiDiemSua   TEXT,
    CHECK(NgayLap <= NgayTap)
);

-- 23. CT_PHIEUDANGKY
CREATE TABLE IF NOT EXISTS CT_PHIEUDANGKY (
    SoPDK        TEXT NOT NULL REFERENCES PHIEUDANGKY(SoPDK) ON DELETE NO ACTION,
    MaHV         TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    GhiChu       TEXT CHECK(GhiChu IS NULL OR length(GhiChu) <= 50),
    NguoiTao     TEXT,
    ThoiDiemTao  TEXT,
    NguoiSua     TEXT,
    ThoiDiemSua  TEXT,
    PRIMARY KEY (SoPDK, MaHV)
);

-- 24. PHIEUNHANXET
CREATE TABLE IF NOT EXISTS PHIEUNHANXET (
    SoPNX          TEXT PRIMARY KEY CHECK(length(SoPNX) <= 8),
    SoPDK          TEXT NOT NULL REFERENCES PHIEUDANGKY(SoPDK) ON DELETE NO ACTION,
    MaHV           TEXT NOT NULL REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    MaCB           TEXT NOT NULL REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    NgayLap        TEXT NOT NULL,
    KetQuaSauBuoi  TEXT NOT NULL CHECK(KetQuaSauBuoi IN ('Đạt yêu cầu', 'Cần luyện tập tiếp')),
    NguoiTao       TEXT,
    ThoiDiemTao    TEXT,
    NguoiSua       TEXT,
    ThoiDiemSua    TEXT
);

-- 25. CT_PHIEUNHANXET
CREATE TABLE IF NOT EXISTS CT_PHIEUNHANXET (
    SoPNX          TEXT NOT NULL REFERENCES PHIEUNHANXET(SoPNX) ON DELETE NO ACTION,
    MaLoi          TEXT NOT NULL REFERENCES LOIDONGTAC(MaLoi) ON DELETE NO ACTION,
    MucDo          TEXT NOT NULL CHECK(MucDo IN ('Nhẹ', 'Trung bình', 'Nặng')),
    HuongKhacPhuc  TEXT CHECK(HuongKhacPhuc IS NULL OR length(HuongKhacPhuc) <= 200),
    MoTaThem       TEXT CHECK(MoTaThem IS NULL OR length(MoTaThem) <= 200),
    NguoiTao       TEXT,
    ThoiDiemTao    TEXT,
    NguoiSua       TEXT,
    ThoiDiemSua    TEXT,
    PRIMARY KEY (SoPNX, MaLoi)
);

-- ============================================================================
-- PHẦN B. 8 BẢNG KIỂM SOÁT (26–32 + bảng 33 BANCHAM ở trên)
-- ============================================================================

-- 26. NGUOIDUNG
CREATE TABLE IF NOT EXISTS NGUOIDUNG (
    MaND         TEXT PRIMARY KEY CHECK(length(MaND) <= 10),
    TenDangNhap  TEXT NOT NULL UNIQUE CHECK(length(TenDangNhap) <= 30),
    MatKhauBam   TEXT NOT NULL CHECK(length(MatKhauBam) <= 64),
    Muoi         TEXT NOT NULL CHECK(length(Muoi) <= 32),
    MaCB         TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    MaHV         TEXT REFERENCES HOCVIEN(MaHV) ON DELETE NO ACTION,
    TrangThai    TEXT NOT NULL DEFAULT 'Hoạt động' CHECK(TrangThai IN ('Hoạt động', 'Khoá', 'Ngừng')),
    SoLanSai     INTEGER NOT NULL DEFAULT 0 CHECK(SoLanSai >= 0),
    KhoaDen      TEXT
);

-- 27. VAITRO
CREATE TABLE IF NOT EXISTS VAITRO (
    MaVT   TEXT PRIMARY KEY CHECK(length(MaVT) <= 4),
    TenVT  TEXT NOT NULL CHECK(length(TenVT) <= 40)
);

-- 28. QUYEN
CREATE TABLE IF NOT EXISTS QUYEN (
    MaQuyen   TEXT PRIMARY KEY CHECK(length(MaQuyen) <= 6),
    DoiTuong  TEXT NOT NULL CHECK(length(DoiTuong) <= 30),
    ThaoTac   TEXT NOT NULL CHECK(ThaoTac IN ('C', 'R', 'U', 'D', 'Run'))
);

-- 29. VAITRO_QUYEN
CREATE TABLE IF NOT EXISTS VAITRO_QUYEN (
    MaVT        TEXT NOT NULL REFERENCES VAITRO(MaVT) ON DELETE NO ACTION,
    MaQuyen     TEXT NOT NULL REFERENCES QUYEN(MaQuyen) ON DELETE NO ACTION,
    ChiCuaMinh  TEXT NOT NULL DEFAULT 'K' CHECK(ChiCuaMinh IN ('C', 'K')),
    PRIMARY KEY (MaVT, MaQuyen)
);

-- 30. NGUOIDUNG_VAITRO
CREATE TABLE IF NOT EXISTS NGUOIDUNG_VAITRO (
    MaND        TEXT NOT NULL REFERENCES NGUOIDUNG(MaND) ON DELETE NO ACTION,
    MaVT        TEXT NOT NULL REFERENCES VAITRO(MaVT) ON DELETE NO ACTION,
    MaDVPhamVi  TEXT REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    TuNgay      TEXT,
    DenNgay     TEXT,
    PRIMARY KEY (MaND, MaVT)
);

-- 31. NHATKY_TRUYCAP
CREATE TABLE IF NOT EXISTS NHATKY_TRUYCAP (
    MaNK      INTEGER PRIMARY KEY AUTOINCREMENT,
    MaND      TEXT REFERENCES NGUOIDUNG(MaND) ON DELETE NO ACTION,
    ThoiDiem  TEXT NOT NULL,
    MayTram   TEXT CHECK(MayTram IS NULL OR length(MayTram) <= 30),
    HanhDong  TEXT NOT NULL CHECK(length(HanhDong) <= 30),
    KetQua    TEXT NOT NULL CHECK(KetQua IN ('Thành công', 'Thất bại'))
);

-- 32. NHATKY_THAYDOI (băm nối chuỗi SHA-256)
CREATE TABLE IF NOT EXISTS NHATKY_THAYDOI (
    MaTD        INTEGER PRIMARY KEY AUTOINCREMENT,
    TenBang     TEXT NOT NULL CHECK(length(TenBang) <= 30),
    KhoaBanGhi  TEXT NOT NULL CHECK(length(KhoaBanGhi) <= 40),
    TenTruong   TEXT NOT NULL CHECK(length(TenTruong) <= 30),
    GiaTriCu    TEXT CHECK(GiaTriCu IS NULL OR length(GiaTriCu) <= 255),
    GiaTriMoi   TEXT CHECK(GiaTriMoi IS NULL OR length(GiaTriMoi) <= 255),
    MaND        TEXT NOT NULL REFERENCES NGUOIDUNG(MaND) ON DELETE NO ACTION,
    ThoiDiem    TEXT NOT NULL,
    CanCu       TEXT CHECK(CanCu IS NULL OR length(CanCu) <= 20),
    MaBamChuoi  TEXT NOT NULL CHECK(length(MaBamChuoi) <= 64)
);

-- ============================================================================
-- PHẦN C. 8 BẢNG ISR & HỖ TRỢ RA QUYẾT ĐỊNH (34–41)
-- ============================================================================

-- 34. PHANTICH_TONGHOP (ISR - I: Tình báo)
CREATE TABLE IF NOT EXISTS PHANTICH_TONGHOP (
    MaPT          TEXT PRIMARY KEY CHECK(length(MaPT) <= 12),
    Ky            TEXT NOT NULL CHECK(length(Ky) <= 20),
    MaDV          TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    MaDT          TEXT REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    SoLuot        INTEGER NOT NULL CHECK(SoLuot >= 0),
    TyLeDat       REAL NOT NULL CHECK(TyLeDat >= 0 AND TyLeDat <= 100),
    SoLoi         INTEGER NOT NULL CHECK(SoLoi >= 0),
    ThoiDiemTinh  TEXT NOT NULL
);

-- 35. NHATKY_BAN (ISR - S: Giám sát bàn chấm)
CREATE TABLE IF NOT EXISTS NHATKY_BAN (
    MaBan            TEXT NOT NULL REFERENCES BANCHAM(MaBan) ON DELETE NO ACTION,
    ThoiDiem         TEXT NOT NULL,
    TrangThai        TEXT NOT NULL CHECK(TrangThai IN ('Trực tuyến', 'Mất kết nối', 'Hỏng')),
    SoLuotChoDongBo  INTEGER NOT NULL DEFAULT 0 CHECK(SoLuotChoDongBo >= 0),
    PRIMARY KEY (MaBan, ThoiDiem)
);

-- 36. DOICHUNG (ISR - R: Trinh sát chấm đối chứng)
CREATE TABLE IF NOT EXISTS DOICHUNG (
    MaDC          TEXT PRIMARY KEY CHECK(length(MaDC) <= 10),
    SoPhieu       TEXT NOT NULL REFERENCES PHIEUCHAM(SoPhieu) ON DELETE NO ACTION,
    MaCBDoiChung  TEXT NOT NULL REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    LyDoChon      TEXT NOT NULL CHECK(length(LyDoChon) <= 100),
    NgayDoiChung  TEXT NOT NULL
);

-- 37. CT_DOICHUNG (so sánh DiemLan1 với DiemGK)
CREATE TABLE IF NOT EXISTS CT_DOICHUNG (
    MaDC      TEXT NOT NULL REFERENCES DOICHUNG(MaDC) ON DELETE NO ACTION,
    MaDT      TEXT NOT NULL REFERENCES DONGTAC(MaDT) ON DELETE NO ACTION,
    DiemLan1  REAL NOT NULL CHECK(DiemLan1 >= 0 AND DiemLan1 <= 10),
    DiemGK    REAL NOT NULL CHECK(DiemGK >= 0 AND DiemGK <= 10),
    PRIMARY KEY (MaDC, MaDT)
);

-- 38. CHITIEU_HUANLUYEN
CREATE TABLE IF NOT EXISTS CHITIEU_HUANLUYEN (
    SoKH           TEXT NOT NULL REFERENCES KEHOACH(SoKH) ON DELETE NO ACTION,
    MaDV           TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    TyLeDatKH      REAL NOT NULL CHECK(TyLeDatKH >= 0 AND TyLeDatKH <= 100),
    TyLeKhaGioiKH  REAL NOT NULL CHECK(TyLeKhaGioiKH >= 0 AND TyLeKhaGioiKH <= 100),
    PRIMARY KEY (SoKH, MaDV)
);

-- 39. KEHOACH_LUYENTAP
CREATE TABLE IF NOT EXISTS KEHOACH_LUYENTAP (
    MaKHLT    TEXT PRIMARY KEY CHECK(length(MaKHLT) <= 10),
    MaDV      TEXT NOT NULL REFERENCES DONVI(MaDV) ON DELETE NO ACTION,
    Thang     TEXT NOT NULL CHECK(length(Thang) <= 7),
    SoBuoiKH  INTEGER NOT NULL CHECK(SoBuoiKH >= 0),
    SoLuotKH  INTEGER NOT NULL CHECK(SoLuotKH >= 0)
);

-- 40. QUYTAC_CANHBAO
CREATE TABLE IF NOT EXISTS QUYTAC_CANHBAO (
    MaQT       TEXT PRIMARY KEY CHECK(length(MaQT) <= 8),
    TenQT      TEXT NOT NULL CHECK(length(TenQT) <= 100),
    ChiSo      TEXT NOT NULL CHECK(length(ChiSo) <= 40),
    Nguong     REAL NOT NULL,
    MucDo      TEXT NOT NULL CHECK(MucDo IN ('Đỏ', 'Vàng', 'Thông tin')),
    NguoiNhan  TEXT NOT NULL CHECK(length(NguoiNhan) <= 50)
);

-- 41. CANHBAO
CREATE TABLE IF NOT EXISTS CANHBAO (
    MaCanhBao  TEXT PRIMARY KEY CHECK(length(MaCanhBao) <= 12),
    MaQT       TEXT NOT NULL REFERENCES QUYTAC_CANHBAO(MaQT) ON DELETE NO ACTION,
    DoiTuong   TEXT NOT NULL CHECK(length(DoiTuong) <= 40),
    GiaTri     REAL NOT NULL,
    ThoiDiem   TEXT NOT NULL,
    TrangThai  TEXT NOT NULL DEFAULT 'Chưa xử lý' CHECK(TrangThai IN ('Chưa xử lý', 'Đã xử lý', 'Bỏ qua')),
    MaCBXuLy   TEXT REFERENCES CANBO(MaCB) ON DELETE NO ACTION,
    QuyetDinh  TEXT CHECK(QuyetDinh IS NULL OR length(QuyetDinh) <= 255)
);

-- ============================================================================
-- CHỈ MỤC TỐI ƯU TRUY VẤN (Báo cáo v8 - Phần 10.II)
-- ============================================================================

CREATE UNIQUE INDEX IF NOT EXISTS uq_phieucham_lan1
    ON PHIEUCHAM(SoKH, MaHV) WHERE LanKT = 1;

CREATE INDEX IF NOT EXISTS idx_phieucham_sokh_mahv
    ON PHIEUCHAM(SoKH, MaHV);

CREATE INDEX IF NOT EXISTS idx_ketqua_mahv
    ON KETQUA(MaHV);

CREATE INDEX IF NOT EXISTS idx_ct_dsdukiemtra_mahv
    ON CT_DSDUKIEMTRA(MaHV);

CREATE INDEX IF NOT EXISTS idx_donphuctra_sokh_trangthai
    ON DONPHUCTRA(SoKH, TrangThai);

CREATE INDEX IF NOT EXISTS idx_hocvien_madv
    ON HOCVIEN(MaDV);

CREATE INDEX IF NOT EXISTS idx_nhatky_truycap_mand_td
    ON NHATKY_TRUYCAP(MaND, ThoiDiem);

CREATE INDEX IF NOT EXISTS idx_canhbao_trangthai
    ON CANHBAO(TrangThai, ThoiDiem);

-- ============================================================================
-- 7 TRIGGER BẢO VỆ TOÀN VẸN & BẤT BIẾN (Báo cáo v8 - Phần 4 & Phần 9)
-- ============================================================================

-- Trigger 1: Chặn sửa trực tiếp KETQUA đã duyệt (chỉ cho phép khi có PHIEUTRALOI 'Điều chỉnh')
CREATE TRIGGER IF NOT EXISTS trg_ketqua_no_direct_update_approved
BEFORE UPDATE ON KETQUA
FOR EACH ROW
WHEN OLD.TrangThaiDuyet = 'Đã duyệt'
 AND NOT EXISTS (
     SELECT 1
     FROM PHIEUTRALOI p
     JOIN DONPHUCTRA d ON p.SoDon = d.SoDon
     WHERE d.SoKH = NEW.SoKH
       AND d.MaHV = NEW.MaHV
       AND p.KetLuan = 'Điều chỉnh'
       AND d.TrangThai = 'Đã xử lý'
       AND NEW.NguoiSua IS NOT NULL
       AND COALESCE(NEW.ThoiDiemSua, '') != COALESCE(OLD.ThoiDiemSua, '')
 )
BEGIN
    SELECT RAISE(ABORT, 'TH1_BLOCK: Khong duoc sua truc tiep KETQUA da duyet; moi thay doi phai qua PHIEUTRALOI');
END;

-- Trigger 2: Chặn xóa KETQUA đã duyệt
CREATE TRIGGER IF NOT EXISTS trg_ketqua_no_delete_approved
BEFORE DELETE ON KETQUA
FOR EACH ROW
WHEN OLD.TrangThaiDuyet = 'Đã duyệt'
BEGIN
    SELECT RAISE(ABORT, 'TH1_BLOCK: Khong duoc xoa KETQUA da duyet');
END;

-- Trigger 3: Chặn sửa PHIEUCHAM đã xác nhận
CREATE TRIGGER IF NOT EXISTS trg_phieucham_no_update_confirmed
BEFORE UPDATE ON PHIEUCHAM
FOR EACH ROW
WHEN OLD.TrangThai = 'Đã xác nhận'
BEGIN
    SELECT RAISE(ABORT, 'TH1_BLOCK: Khong duoc sua PHIEUCHAM da xac nhan');
END;

-- Trigger 4: Chặn xóa PHIEUCHAM đã xác nhận
CREATE TRIGGER IF NOT EXISTS trg_phieucham_no_delete_confirmed
BEFORE DELETE ON PHIEUCHAM
FOR EACH ROW
WHEN OLD.TrangThai = 'Đã xác nhận'
BEGIN
    SELECT RAISE(ABORT, 'TH1_BLOCK: Khong duoc xoa PHIEUCHAM da xac nhan');
END;

-- Trigger 5: Chặn sửa CT_PHIEUCHAM khi phiếu cha đã xác nhận
CREATE TRIGGER IF NOT EXISTS trg_ct_phieucham_no_update_confirmed
BEFORE UPDATE ON CT_PHIEUCHAM
FOR EACH ROW
WHEN EXISTS (
    SELECT 1 FROM PHIEUCHAM p
    WHERE p.SoPhieu = OLD.SoPhieu AND p.TrangThai = 'Đã xác nhận'
)
BEGIN
    SELECT RAISE(ABORT, 'TH1_BLOCK: Khong duoc sua CT_PHIEUCHAM khi PHIEUCHAM da xac nhan');
END;

-- Trigger 6: Khóa bất biến NHATKY_THAYDOI (chặn UPDATE)
CREATE TRIGGER IF NOT EXISTS trg_nhatky_thaydoi_no_update
BEFORE UPDATE ON NHATKY_THAYDOI
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'AUDIT_IMMUTABLE: Khong duoc sua NHATKY_THAYDOI');
END;

-- Trigger 7: Khóa bất biến NHATKY_THAYDOI (chặn DELETE)
CREATE TRIGGER IF NOT EXISTS trg_nhatky_thaydoi_no_delete
BEFORE DELETE ON NHATKY_THAYDOI
FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'AUDIT_IMMUTABLE: Khong duoc xoa NHATKY_THAYDOI');
END;
