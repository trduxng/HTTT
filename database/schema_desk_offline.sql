-- ============================================================================
-- CSDL BÀN CHẤM OFFLINE TẠI SÂN TẬP — NHÓM 24 (BÁO CÁO V8)
-- Lưu cục bộ khi mất kết nối máy chủ Tiểu đoàn + Hàng đợi đồng bộ theo lô
-- ============================================================================

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;

-- Bản sao danh mục cần thiết cho bàn chấm (tải xuống trước buổi kiểm tra)
CREATE TABLE IF NOT EXISTS DONVI (
    MaDV         TEXT PRIMARY KEY,
    TenDV        TEXT NOT NULL,
    CapDV        TEXT NOT NULL,
    MaDVCapTren  TEXT
);

CREATE TABLE IF NOT EXISTS HOCVIEN (
    MaHV       TEXT PRIMARY KEY,
    HoDem      TEXT NOT NULL,
    Ten        TEXT NOT NULL,
    GioiTinh   TEXT NOT NULL,
    MaCapBac   TEXT NOT NULL,
    MaNganh    TEXT NOT NULL,
    MaDV       TEXT NOT NULL,
    KhoaHoc    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS CANBO (
    MaCB      TEXT PRIMARY KEY,
    HoDem     TEXT NOT NULL,
    Ten       TEXT NOT NULL,
    MaCapBac  TEXT NOT NULL,
    ChucVu    TEXT NOT NULL,
    MaDV      TEXT
);

CREATE TABLE IF NOT EXISTS BAIKIEMTRA (
    MaBai         TEXT PRIMARY KEY,
    TenBai        TEXT NOT NULL,
    DiaDiem       TEXT NOT NULL,
    SoBanChuKhao  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS DONGTAC (
    MaDT           TEXT PRIMARY KEY,
    TenDT          TEXT NOT NULL,
    KhauLenh       TEXT NOT NULL,
    YeuCauKyThuat  TEXT NOT NULL,
    DiemToiDa      REAL NOT NULL,
    ThuTu          INTEGER NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS LOIDONGTAC (
    MaLoi   TEXT PRIMARY KEY,
    MaDT    TEXT NOT NULL REFERENCES DONGTAC(MaDT),
    TenLoi  TEXT NOT NULL,
    MoTa    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS KEHOACH (
    SoKH        TEXT PRIMARY KEY,
    NgayLap     TEXT NOT NULL,
    NamHoc      TEXT NOT NULL,
    DotKT       INTEGER NOT NULL,
    TuNgay      TEXT NOT NULL,
    DenNgay     TEXT NOT NULL,
    HanPhucTra  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS DSDUKIEMTRA (
    SoDS      TEXT PRIMARY KEY,
    SoKH      TEXT NOT NULL REFERENCES KEHOACH(SoKH),
    MaDV      TEXT NOT NULL,
    NgayLap   TEXT NOT NULL,
    QuanSo    INTEGER NOT NULL,
    NguoiLap  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS CT_DSDUKIEMTRA (
    SoDS       TEXT NOT NULL REFERENCES DSDUKIEMTRA(SoDS),
    MaHV       TEXT NOT NULL REFERENCES HOCVIEN(MaHV),
    TrangThai  TEXT NOT NULL,
    LyDoVang   TEXT,
    PRIMARY KEY (SoDS, MaHV)
);

CREATE TABLE IF NOT EXISTS BANCHAM (
    MaBan          TEXT PRIMARY KEY,
    MaBai          TEXT NOT NULL REFERENCES BAIKIEMTRA(MaBai),
    TrangThai      TEXT NOT NULL DEFAULT 'Trực tuyến',
    LanDongBoCuoi  TEXT
);

-- Bảng ghi nhận chấm điểm cục bộ tại bàn chấm
CREATE TABLE IF NOT EXISTS PHIEUCHAM (
    SoPhieu          TEXT PRIMARY KEY,
    SoKH             TEXT NOT NULL,
    MaHV             TEXT NOT NULL,
    LanKT            INTEGER NOT NULL CHECK(LanKT IN (1, 2)),
    MaCB             TEXT NOT NULL,
    MaBai            TEXT NOT NULL,
    NgayCham         TEXT NOT NULL,
    TrangThai        TEXT NOT NULL DEFAULT 'Chưa xác nhận' CHECK(TrangThai IN ('Chưa xác nhận', 'Đã xác nhận', 'Xung đột')),
    MaCBXacNhan      TEXT,
    MaBan            TEXT NOT NULL,
    DaDongBo         TEXT NOT NULL DEFAULT 'K' CHECK(DaDongBo IN ('C', 'K')),
    ThoiDiemXacNhan  TEXT,
    MaKiemTra        TEXT
);

CREATE TABLE IF NOT EXISTS CT_PHIEUCHAM (
    SoPhieu  TEXT NOT NULL REFERENCES PHIEUCHAM(SoPhieu),
    MaDT     TEXT NOT NULL REFERENCES DONGTAC(MaDT),
    Diem     REAL NOT NULL CHECK(Diem >= 0 AND Diem <= 10),
    MaLoi    TEXT,
    PRIMARY KEY (SoPhieu, MaDT)
);

CREATE TABLE IF NOT EXISTS MINHCHUNG (
    MaMC         TEXT PRIMARY KEY,
    SoPhieu      TEXT NOT NULL UNIQUE REFERENCES PHIEUCHAM(SoPhieu),
    DuongDan     TEXT NOT NULL,
    ThoiDiemGhi  TEXT NOT NULL,
    MaBamTep     TEXT NOT NULL,
    MaKhoa       TEXT,
    HanLuuTru    TEXT
);

-- Hàng đợi đồng bộ theo lô khi mất kết nối (Báo cáo v8 - Phần 10.II)
CREATE TABLE IF NOT EXISTS HANGDOI_DONGBO (
    MaHD           INTEGER PRIMARY KEY AUTOINCREMENT,
    TenBang        TEXT NOT NULL,
    KhoaBanGhi     TEXT NOT NULL,
    MaBam          TEXT NOT NULL,
    TrangThai      TEXT NOT NULL DEFAULT 'Chờ đồng bộ' CHECK(TrangThai IN ('Chờ đồng bộ', 'Đã đồng bộ', 'Lỗi', 'Xung đột')),
    SoLanThu       INTEGER NOT NULL DEFAULT 0,
    ThoiDiemTao    TEXT NOT NULL,
    ThoiDiemDongBo TEXT,
    GhiChuLoi      TEXT
);

CREATE INDEX IF NOT EXISTS idx_hangdoi_trangthai ON HANGDOI_DONGBO(TrangThai);
CREATE INDEX IF NOT EXISTS idx_desk_phieucham_dadongbo ON PHIEUCHAM(DaDongBo);
