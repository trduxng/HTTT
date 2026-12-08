/**
 * Hồ sơ người dùng (cột NGUOIDUNG_VAITRO.HoSo, migration 014) và quyền thực tế (mục 5A.2):
 *   quyền của MaVT trong VAITRO_QUYEN  ∩  giới hạn của HoSo (bảng dưới)  ∩  cờ HTTT_PHAM_VI.
 * Phạm vi dữ liệu (MaDVPhamVi, ChiCuaMinh) áp ở applyScope trong core/auth.ts.
 */
import { phamVi } from "./config.js";

export const HO_SO = ["MacDinh", "TroLy", "TruongPhong", "QuanTri", "BanGiamDoc", "ChiHuy", "ToTruong"] as const;
export type HoSo = (typeof HO_SO)[number];

export const TEN_HO_SO: Record<HoSo, string> = {
  MacDinh: "Mặc định",
  TroLy: "Trợ lý Ban Quân huấn",
  TruongPhong: "Trưởng phòng Đào tạo",
  QuanTri: "Quản trị",
  BanGiamDoc: "Ban Giám đốc",
  ChiHuy: "Chỉ huy đơn vị",
  ToTruong: "Tổ trưởng bàn chấm",
};

/** Quyền chỉ thiết kế: có trong seed nhưng ẩn khi HTTT_PHAM_VI=thu-nghiem. */
export const TIEN_TO_GIAI_DOAN_2 = ["PHUCTRA.", "LUYENTAP.", "BAOCAO.", "DSS."];
export const laGiaiDoan2 = (q: string) => TIEN_TO_GIAI_DOAN_2.some((p) => q.startsWith(p));

/*
 * Ma trận phân quyền theo bộ phận (đã duyệt 08/12/2026). Mỗi hồ sơ chỉ thao tác phần việc của mình,
 * các phần khác chỉ xem (quyền *.XEM) hoặc ẩn. Máy chủ chặn API bằng requireQuyen; web ẩn nút theo cùng mã quyền.
 */
const XEM_CHUNG = ["TONGQUAN.XEM", "KEHOACH.XEM", "DANHMUC.XEM"];

const TRO_LY = [
  ...XEM_CHUNG, "KEHOACH.SUA", "DANHSACH.XEM", "DANHSACH.CHOT", "BANCHAM.XEM", "BANCHAM.GIAMSAT",
  "KETQUA.XEM", "KETQUA.TINH", "KETQUA.IN", "MINHCHUNG.XEM",
  "PHUCTRA.XEM", "PHUCTRA.XET", "LUYENTAP.XEM", "BAOCAO.XEM", "DSS.XEM", "DSS.DOICHUNG",
];
const TRUONG_PHONG = [
  ...XEM_CHUNG, "DANHSACH.XEM", "BANCHAM.XEM", "KETQUA.XEM", "KETQUA.DUYET", "KETQUA.IN", "MINHCHUNG.XEM",
  "PHUCTRA.XEM", "LUYENTAP.XEM", "BAOCAO.XEM", "DSS.XEM", "DSS.XULY",
];
const QUAN_TRI = [...XEM_CHUNG, "DANHSACH.XEM", "BANCHAM.XEM", "KETQUA.XEM", "DANHMUC.SUA", "HETHONG.QUANTRI"];
const BAN_GIAM_DOC = [
  ...XEM_CHUNG, "DANHSACH.XEM", "BANCHAM.XEM", "KETQUA.XEM", "KETQUA.IN", "PHUCTRA.XEM", "LUYENTAP.XEM", "BAOCAO.XEM", "DSS.XEM",
];
const CHI_HUY = [...XEM_CHUNG, "DANHSACH.LAP", "KETQUA.XEM", "KETQUA.IN", "LUYENTAP.DANGKY", "LUYENTAP.XEM", "BAOCAO.XEM"];

/** "*" = mọi quyền của vai trò. Mảng = chỉ các quyền trong mảng (vẫn phải có trong VAITRO_QUYEN). */
const GIOI_HAN: Record<string, Partial<Record<HoSo, "*" | string[]>>> = {
  VT01: { MacDinh: "*" },
  VT02: {
    MacDinh: ["TONGQUAN.XEM", "KEHOACH.XEM", "DANHMUC.XEM", "PHIEUCHAM.CHAM", "PHUCTRA.CHAMLAI", "LUYENTAP.NHANXET"],
    ToTruong: ["TONGQUAN.XEM", "KEHOACH.XEM", "DANHMUC.XEM", "PHIEUCHAM.CHAM", "PHIEUCHAM.XACNHAN", "PHUCTRA.CHAMLAI", "LUYENTAP.NHANXET"],
  },
  VT03: {
    MacDinh: XEM_CHUNG,
    TroLy: TRO_LY,
    TruongPhong: TRUONG_PHONG,
    QuanTri: QUAN_TRI,
    BanGiamDoc: BAN_GIAM_DOC,
    ChiHuy: CHI_HUY,
  },
};

/** Lọc danh sách quyền của vai trò theo hồ sơ và cờ phạm vi. */
export function locQuyen(maVT: string, hoSo: HoSo, quyenVaiTro: string[]): string[] {
  const gh = GIOI_HAN[maVT]?.[hoSo];
  if (!gh) return [];
  return quyenVaiTro.filter((q) => (gh === "*" || gh.includes(q)) && (phamVi() === "day-du" || !laGiaiDoan2(q)));
}

export type MucMenu = { ma: string; nhan: string; duongDan: string };

const MENU: Array<MucMenu & { can: (q: Set<string>, maVT: string) => boolean; giaiDoan2?: boolean }> = [
  { ma: "tong-quan", nhan: "Tổng quan", duongDan: "/tong-quan", can: (q) => q.has("TONGQUAN.XEM") },
  { ma: "dot-kiem-tra", nhan: "Đợt kiểm tra", duongDan: "/dot-kiem-tra", can: (q, vt) => vt === "VT03" && q.has("KEHOACH.XEM") },
  { ma: "danh-sach", nhan: "Danh sách dự kiểm tra", duongDan: "/danh-sach", can: (q) => q.has("DANHSACH.LAP") || q.has("DANHSACH.XEM") },
  { ma: "giam-sat", nhan: "Giám sát bàn chấm", duongDan: "/giam-sat", can: (q) => q.has("BANCHAM.XEM") },
  { ma: "ket-qua", nhan: "Kết quả", duongDan: "/ket-qua", can: (q, vt) => vt === "VT03" && q.has("KETQUA.XEM") },
  { ma: "phuc-tra", nhan: "Phúc tra", duongDan: "/phuc-tra", can: (q) => q.has("PHUCTRA.XET") || q.has("PHUCTRA.XEM") || q.has("PHUCTRA.CHAMLAI"), giaiDoan2: true },
  { ma: "luyen-tap", nhan: "Luyện tập", duongDan: "/luyen-tap", can: (q) => q.has("LUYENTAP.DANGKY") || q.has("LUYENTAP.NHANXET") || q.has("LUYENTAP.XEM"), giaiDoan2: true },
  { ma: "bao-cao", nhan: "Báo cáo", duongDan: "/bao-cao", can: (q) => q.has("BAOCAO.XEM"), giaiDoan2: true },
  { ma: "bang-dieu-khien", nhan: "Bảng điều khiển", duongDan: "/bang-dieu-khien", can: (q) => q.has("DSS.XEM"), giaiDoan2: true },
  { ma: "quan-tri", nhan: "Quản trị", duongDan: "/quan-tri", can: (q) => q.has("HETHONG.QUANTRI") },
];

/** Thực đơn do máy chủ quyết định (web không tự suy quyền). */
export function dungMenu(maVT: string, quyen: Set<string>): MucMenu[] {
  if (maVT === "VT01") return [{ ma: "ket-qua-cua-toi", nhan: "Kết quả của tôi", duongDan: "/ket-qua-cua-toi" }];
  return MENU.filter((m) => m.can(quyen, maVT) && (!m.giaiDoan2 || phamVi() === "day-du")).map(({ ma, nhan, duongDan }) => ({ ma, nhan, duongDan }));
}

export function trangMacDinh(maVT: string): string {
  return maVT === "VT01" ? "/ket-qua-cua-toi" : "/tong-quan";
}
