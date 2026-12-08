/**
 * VAITRO, QUYEN, VAITRO_QUYEN và tài khoản mẫu cho cả 6 hồ sơ (mục 5A.2, 5A.3).
 * Mật khẩu mẫu chỉ dùng cho dữ liệu giả lập; đổi ngay khi triển khai thật.
 */
import { PBKDF2_VONG } from "../core/config.js";
import { bamMatKhau } from "../core/crypto.js";
import type { Db } from "../core/db.js";
import type { HoSo } from "../core/hoso.js";
import { DAI_DOI, MA_TIEU_DOAN } from "./danh_muc.js";

export const VAI_TRO = [
  ["VT01", "Học viên"],
  ["VT02", "Khoa Quân sự chung"],
  ["VT03", "Phòng Đào tạo"],
] as const;

/** [MaQuyen, DoiTuong, ThaoTac, gán cho VT01 ('C' = chỉ của mình), VT02, VT03] */
export const QUYEN: Array<[string, string, string, "" | "C" | null, boolean, boolean]> = [
  ["TONGQUAN.XEM", "Tổng quan", "Xem", null, true, true],
  ["KEHOACH.XEM", "Kế hoạch", "Xem", null, true, true],
  ["KEHOACH.SUA", "Kế hoạch", "Thêm, sửa", null, false, true],
  ["DANHSACH.LAP", "DSDUKIEMTRA", "Thêm, sửa", null, false, true],
  ["DANHSACH.XEM", "DSDUKIEMTRA", "Xem", null, false, true],
  ["DANHSACH.CHOT", "DSDUKIEMTRA", "Đối chiếu, chốt, xuất gói", null, false, true],
  ["BANCHAM.XEM", "BANCHAM, NHATKY_BAN", "Xem", null, false, true],
  ["BANCHAM.GIAMSAT", "BANCHAM, NHATKY_BAN", "Xử lý xung đột", null, false, true],
  ["PHIEUCHAM.CHAM", "PHIEUCHAM", "Thêm (tại bàn)", null, true, false],
  ["PHIEUCHAM.XACNHAN", "PHIEUCHAM", "Xác nhận (tại bàn)", null, true, false],
  ["KETQUA.XEM", "KETQUA", "Xem", "C", false, true],
  ["KETQUA.TINH", "KETQUA", "Tính điểm, xếp loại", null, false, true],
  ["KETQUA.DUYET", "KETQUA", "Duyệt, khoá", null, false, true],
  ["KETQUA.IN", "KETQUA", "In MB03", null, false, true],
  ["MINHCHUNG.XEM", "MINHCHUNG", "Xem ảnh", null, false, true],
  ["DANHMUC.XEM", "Danh mục", "Xem", null, true, true],
  ["DANHMUC.SUA", "Danh mục", "Thêm, sửa", null, false, true],
  ["HETHONG.QUANTRI", "NGUOIDUNG, nhật ký, sao lưu", "Mọi thao tác", null, false, true],
  // Chỉ thiết kế (ẩn khi HTTT_PHAM_VI=thu-nghiem, lọc trong core/hoso.ts)
  ["PHUCTRA.NOP", "DONPHUCTRA", "Nộp đơn", "C", false, false],
  ["PHUCTRA.XEM", "DONPHUCTRA, PHIEUTRALOI", "Xem", null, false, true],
  ["PHUCTRA.XET", "DONPHUCTRA, PHIEUTRALOI", "Xét đơn, lập MB05", null, false, true],
  ["PHUCTRA.CHAMLAI", "PHIEUCHAM", "Chấm lại", null, true, false],
  ["LUYENTAP.DANGKY", "PHIEUDANGKY", "Đăng ký MB06", null, false, true],
  ["LUYENTAP.NHANXET", "PHIEUNHANXET", "Nhận xét MB07", null, true, false],
  ["LUYENTAP.XEM", "PHIEUNHANXET", "Xem", "C", false, true],
  ["BAOCAO.XEM", "Báo cáo MB08, MB09", "Xem, in", null, false, true],
  ["DSS.XEM", "CANHBAO, PHANTICH_TONGHOP", "Xem", null, false, true],
  ["DSS.XULY", "CANHBAO", "Ghi quyết định xử lý", null, false, true],
  ["DSS.DOICHUNG", "PHANTICH_TONGHOP", "Lấy mẫu chấm đối chứng", null, false, true],
];

export type TaiKhoanMau = { tenDangNhap: string; matKhau: string; maCB?: string; maHV?: string; maVT: string; hoSo: HoSo; maDVPhamVi: string | null };

export const MAT_KHAU_MAU = {
  troLy: "TroLy@2026",
  truongPhong: "TruongPhong@2026",
  quanTri: "QuanTri@2026",
  bgd: "BanGiamDoc@2026",
  chiHuy: "ChiHuy@2026",
  giamKhao: "GiamKhao@2026",
  toTruong: "ToTruong@2026",
  hocVien: "HocVien@2026",
};

export function danhSachTaiKhoanCanBo(): TaiKhoanMau[] {
  const ds: TaiKhoanMau[] = [
    { tenDangNhap: "troly_qh", matKhau: MAT_KHAU_MAU.troLy, maCB: "CB001", maVT: "VT03", hoSo: "TroLy", maDVPhamVi: null },
    { tenDangNhap: "truongphong_dt", matKhau: MAT_KHAU_MAU.truongPhong, maCB: "CB002", maVT: "VT03", hoSo: "TruongPhong", maDVPhamVi: null },
    { tenDangNhap: "quantri", matKhau: MAT_KHAU_MAU.quanTri, maCB: "CB003", maVT: "VT03", hoSo: "QuanTri", maDVPhamVi: null },
    { tenDangNhap: "bgd", matKhau: MAT_KHAU_MAU.bgd, maCB: "CB004", maVT: "VT03", hoSo: "BanGiamDoc", maDVPhamVi: null },
    { tenDangNhap: "chihuy_d1", matKhau: MAT_KHAU_MAU.chiHuy, maCB: "CB005", maVT: "VT03", hoSo: "ChiHuy", maDVPhamVi: MA_TIEU_DOAN },
  ];
  DAI_DOI.forEach((c, i) => ds.push({ tenDangNhap: `chihuy_${c}`, matKhau: MAT_KHAU_MAU.chiHuy, maCB: `CB01${i + 1}`, maVT: "VT03", hoSo: "ChiHuy", maDVPhamVi: c }));
  for (let i = 1; i <= 8; i++) {
    const s = String(i).padStart(2, "0");
    ds.push({ tenDangNhap: `giamkhao${s}`, matKhau: MAT_KHAU_MAU.giamKhao, maCB: `CB1${s}`, maVT: "VT02", hoSo: "MacDinh", maDVPhamVi: null });
  }
  for (let i = 1; i <= 4; i++) {
    const s = String(i).padStart(2, "0");
    ds.push({ tenDangNhap: `totruong${s}`, matKhau: MAT_KHAU_MAU.toTruong, maCB: `CB2${s}`, maVT: "VT02", hoSo: "ToTruong", maDVPhamVi: null });
  }
  return ds;
}

/** Ghi vai trò, quyền và tài khoản. vong: số vòng PBKDF2 (test dùng ít vòng cho nhanh; định dạng băm ghi kèm số vòng). */
export async function seedTaiKhoan(db: Db, opts: { vong?: number; hocVien?: boolean } = {}): Promise<number> {
  const vong = opts.vong ?? PBKDF2_VONG;
  const tuNgay = "2026-01-01";
  db.transaction(() => {
    const vt = db.prepare("INSERT INTO VAITRO VALUES (?,?)");
    VAI_TRO.forEach((r) => vt.run(...r));
    const q = db.prepare("INSERT INTO QUYEN VALUES (?,?,?)");
    const vq = db.prepare("INSERT INTO VAITRO_QUYEN (MaVT, MaQuyen, ChiCuaMinh) VALUES (?,?,?)");
    for (const [ma, dt, tt, vt1, vt2, vt3] of QUYEN) {
      q.run(ma, dt, tt);
      if (vt1 !== null) vq.run("VT01", ma, vt1);
      if (vt2) vq.run("VT02", ma, "");
      if (vt3) vq.run("VT03", ma, "");
    }
  })();

  const ds = danhSachTaiKhoanCanBo();
  if (opts.hocVien !== false) {
    const hv = db.prepare("SELECT MaHV, MaDV FROM HOCVIEN ORDER BY MaHV").all() as Array<{ MaHV: string; MaDV: string }>;
    for (const h of hv) ds.push({ tenDangNhap: h.MaHV, matKhau: MAT_KHAU_MAU.hocVien, maHV: h.MaHV, maVT: "VT01", hoSo: "MacDinh", maDVPhamVi: h.MaDV });
  }
  // Băm song song trên threadpool của libuv.
  const bam = await Promise.all(ds.map((t) => bamMatKhau(t.matKhau, vong)));
  db.transaction(() => {
    const nd = db.prepare("INSERT INTO NGUOIDUNG (MaND, TenDangNhap, MatKhauBam, Muoi, MaCB, MaHV, TrangThai, SoLanSai) VALUES (?,?,?,?,?,?,'Hoạt động',0)");
    const nv = db.prepare("INSERT INTO NGUOIDUNG_VAITRO (MaND, MaVT, MaDVPhamVi, TuNgay, DenNgay, HoSo) VALUES (?,?,?,?,NULL,?)");
    ds.forEach((t, i) => {
      const maND = `ND${String(i + 1).padStart(4, "0")}`;
      nd.run(maND, t.tenDangNhap, bam[i]!.matKhauBam, bam[i]!.muoi, t.maCB ?? null, t.maHV ?? null);
      nv.run(maND, t.maVT, t.maDVPhamVi, tuNgay, t.hoSo);
    });
  })();
  return ds.length;
}
