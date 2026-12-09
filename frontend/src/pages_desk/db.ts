/**
 * CSDL ngoại tuyến tại bàn chấm bằng Dexie.js (IndexedDB):
 * - GOI_DANHMUC: gói danh mục đã nạp (đợt, bàn, giám khảo, 7 động tác, 28 lỗi, học viên).
 * - PHIEUCHAM: phiếu chấm cục bộ, DaDongBo mặc định 0 (đúng CONTEXT.md mục 2).
 * - CT_PHIEUCHAM: 7 dòng điểm động tác của mỗi phiếu.
 * - MINHCHUNG: ảnh phiếu chấm giấy đã nén JPEG + SHA-256 MaBamTep.
 * - HANGDOI_DONGBO: nhật ký các lô đồng bộ (chờ gửi / đã gửi / lỗi).
 * - KHOA_DANGNHAP: đếm số lần sai mật khẩu ngoại tuyến (5 lần khoá 15 phút theo mục 5A.1).
 */
import Dexie, { type EntityTable, type Table } from "dexie";

import type { GoiDanhMuc, KetQuaDongBo } from "./types";

export type GoiDanhMucRecord = GoiDanhMuc & {
  napLuc: string;
};

export type PhieuChamRecord = {
  SoPhieu: string;
  SoKH: string;
  MaHV: string;
  LanKT: 1 | 2;
  MaCB: string;
  MaBai: string;
  MaDe?: string | null;
  NgayCham: string;
  TrangThai: "Chưa xác nhận" | "Đã xác nhận" | "Xung đột" | "Vắng có lý do";
  MaCBXacNhan: string | null;
  MaBan: string;
  /** Mặc định 0 ở bàn chấm để phiếu mới tự vào hàng đợi đồng bộ. */
  DaDongBo: 0 | 1;
  ThoiDiemXacNhan: string | null;
  MaKiemTra: string | null;
  GhiChuTraLai: string | null;
  LyDoVang: string | null;
  CapNhatLuc: string;
};

export type CtPhieuChamRecord = {
  SoPhieu: string;
  MaDT: string;
  Diem: number;
  MaLoi: string | null;
};

export type MinhChungRecord = {
  MaMC: string;
  SoPhieu: string;
  TenTep: string;
  DataUrl: string;
  Base64: string;
  ThoiDiemGhi: string;
  MaBamTep: string;
};

export type HangDoiDongBoRecord = {
  MaLo: string;
  MaBan: string;
  SoKH: string;
  GuiLuc: string;
  TrangThai: "Chờ gửi" | "Đã gửi" | "Lỗi";
  SoPhieuList: string[];
  KetQua?: KetQuaDongBo;
  Loi?: string;
};

export type KhoaDangNhapRecord = {
  maCB: string;
  soLanSai: number;
  khoaDen: number | null;
};

export class BanChamDb extends Dexie {
  GOI_DANHMUC!: EntityTable<GoiDanhMucRecord, "maBan">;
  PHIEUCHAM!: EntityTable<PhieuChamRecord, "SoPhieu">;
  CT_PHIEUCHAM!: Table<CtPhieuChamRecord, [string, string]>;
  MINHCHUNG!: EntityTable<MinhChungRecord, "MaMC">;
  HANGDOI_DONGBO!: EntityTable<HangDoiDongBoRecord, "MaLo">;
  KHOA_DANGNHAP!: EntityTable<KhoaDangNhapRecord, "maCB">;

  constructor() {
    super("httt_ban_cham");
    this.version(1).stores({
      GOI_DANHMUC: "maBan, soKH, napLuc",
      PHIEUCHAM: "SoPhieu, [SoKH+MaHV+LanKT], SoKH, MaHV, MaBan, TrangThai, DaDongBo",
      CT_PHIEUCHAM: "[SoPhieu+MaDT], SoPhieu, MaDT",
      MINHCHUNG: "MaMC, &SoPhieu, MaBamTep",
      HANGDOI_DONGBO: "MaLo, MaBan, SoKH, TrangThai, GuiLuc",
      KHOA_DANGNHAP: "maCB",
    });
  }
}

export const deskDb = new BanChamDb();

/** Tạo bản ghi phiếu chấm mặc định với DaDongBo = 0. */
export function taoPhieuMacDinh(
  init: Omit<PhieuChamRecord, "DaDongBo" | "CapNhatLuc"> & { DaDongBo?: 0 | 1 },
): PhieuChamRecord {
  return {
    ...init,
    DaDongBo: init.DaDongBo ?? 0,
    CapNhatLuc: new Date().toISOString(),
  };
}
