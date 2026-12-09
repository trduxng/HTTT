/** Kiểu dữ liệu dùng chung cho chế độ Bàn chấm (khớp 100% contracts/goi-danh-muc & lo-dong-bo). */

export type GiamKhaoGoi = {
  maCB: string;
  hoTen: string;
  matKhauBam: string;
  muoi: string;
  laToTruong: boolean;
};

export type DeThiGoi = {
  maDe: string;
  tenDe: string;
};

export type DongTacGoi = {
  maDT: string;
  maDe?: string;
  tenDe?: string;
  phan?: string;
  cauHoi?: string;
  yeuCauKyThuat?: string;
  tenDT: string;
  khauLenh: string;
  diemToiDa: number;
  thuTu: number;
};

export type LoiGoi = {
  maLoi: string;
  maDT: string;
  tenLoi: string;
};

export type HocVienGoi = {
  maHV: string;
  hoTenChe: string;
  maDV: string;
  anhThe?: string;
};

export type GoiDanhMuc = {
  phienBan: string;
  soKH: string;
  maBan: string;
  maBai: string;
  giamKhao: GiamKhaoGoi[];
  deThi?: DeThiGoi[];
  dongTac: DongTacGoi[];
  loi: LoiGoi[];
  hocVien: HocVienGoi[];
  taoLuc: string;
  /** Khoá ký HMAC riêng của bàn (migration 018); gói cũ không có thì phải xuất lại gói. */
  khoaKy?: string;
  maBam: string;
};

export type ChiTietLo = {
  maDT: string;
  diem: number;
  maLoi: string | null;
};

export type PhieuLo = {
  soPhieu: string;
  maHV: string;
  lanKT: 1 | 2;
  maCB: string;
  maDe?: string;
  maCBXacNhan: string;
  thoiDiemXacNhan: string;
  maKiemTra: string;
  chiTiet: ChiTietLo[];
  minhChung: {
    tenTep: string;
    maBamTep: string;
    duLieuBase64?: string;
  };
};

export type VangCoLyDoLo = {
  soPhieu: string;
  maHV: string;
  maCB: string;
  lyDoVang: string;
  thoiDiem: string;
};

export type LoDongBo = {
  maLo: string;
  maBan: string;
  soKH: string;
  guiLuc: string;
  phieu: PhieuLo[];
  vangCoLyDo?: VangCoLyDoLo[];
  maBam: string;
  /** HMAC-SHA256(khoaKy, maBam), migration 018. */
  chuKy?: string;
};

export type KetQuaDongBo = {
  nhan: string[];
  xungDot: string[];
  tuChoi: Array<{ soPhieu: string; lyDo: string }>;
  vangDaCapNhat?: string[];
};
