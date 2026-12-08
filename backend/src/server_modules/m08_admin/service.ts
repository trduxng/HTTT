/**
 * M08 Quản trị (MC-0, chỉ hồ sơ QuanTri): tài khoản, nhật ký, quét toàn vẹn (TH2), sao lưu.
 * Phục hồi không làm qua web: `npm run phuc-hoi -- <tệp>` khi máy chủ đã dừng.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { ghiThayDoi, ghiTruyCap, kiemChuoiThayDoi, nowIso, todayIso } from "../../core/audit.js";
import type { NguoiDungPhien } from "../../core/auth.js";
import { dbPath } from "../../core/config.js";
import { bamMatKhau, maKiemTraKetQua, maKiemTraPhieu } from "../../core/crypto.js";
import type { Db } from "../../core/db.js";
import { HO_SO, type HoSo } from "../../core/hoso.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";

/* ------------------------------ Tài khoản ------------------------------ */

/** Thời điểm có phần nghìn giây, cùng dạng m01 ghi DoiMatKhauLuc. */
const nowMs = () => {
  const d = new Date();
  return `${nowIso(d)}.${String(d.getMilliseconds()).padStart(3, "0")}`;
};

const TRANG_THAI_ND = ["Hoạt động", "Khoá", "Ngừng"] as const;

export function dsNguoiDung(db: Db, loc: { q?: string; maVT?: string }) {
  const dk: string[] = ["1"];
  const p: unknown[] = [];
  if (loc.maVT) {
    dk.push("nv.MaVT = ?");
    p.push(loc.maVT);
  }
  if (loc.q) {
    dk.push("(n.TenDangNhap LIKE ? OR COALESCE(cb.HoDem || ' ' || cb.Ten, hv.HoDem || ' ' || hv.Ten, '') LIKE ? OR COALESCE(n.MaCB, n.MaHV, '') LIKE ?)");
    p.push(`%${loc.q}%`, `%${loc.q}%`, `%${loc.q}%`);
  }
  return db
    .prepare(
      `SELECT n.MaND AS maND, n.TenDangNhap AS tenDangNhap, COALESCE(cb.HoDem || ' ' || cb.Ten, hv.HoDem || ' ' || hv.Ten, '') AS hoTen,
              n.MaCB AS maCB, n.MaHV AS maHV, n.TrangThai AS trangThai, n.SoLanSai AS soLanSai, n.KhoaDen AS khoaDen,
              nv.MaVT AS maVT, v.TenVT AS tenVT, nv.HoSo AS hoSo, nv.MaDVPhamVi AS maDVPhamVi, nv.TuNgay AS tuNgay, nv.DenNgay AS denNgay,
              (SELECT MAX(ThoiDiem) FROM NHATKY_TRUYCAP t WHERE t.MaND = n.MaND AND t.HanhDong = 'DANG_NHAP' AND t.KetQua = 'Thành công') AS dangNhapCuoi
         FROM NGUOIDUNG n LEFT JOIN NGUOIDUNG_VAITRO nv ON nv.MaND = n.MaND LEFT JOIN VAITRO v ON v.MaVT = nv.MaVT
         LEFT JOIN CANBO cb ON cb.MaCB = n.MaCB LEFT JOIN HOCVIEN hv ON hv.MaHV = n.MaHV
        WHERE ${dk.join(" AND ")}
        ORDER BY nv.MaVT DESC, n.TenDangNhap`,
    )
    .all(...p);
}

/** Mật khẩu tạm 12 ký tự: chữ hoa, chữ thường, số, ký hiệu; bỏ ký tự dễ nhầm. */
export function matKhauTam(): string {
  const nhom = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "@#%&*?"];
  const all = nhom.join("");
  const c = nhom.map((g) => g[crypto.randomInt(g.length)]!);
  while (c.length < 12) c.push(all[crypto.randomInt(all.length)]!);
  for (let i = c.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [c[i], c[j]] = [c[j]!, c[i]!];
  }
  return c.join("");
}

function kiemHoSo(maVT: string, hoSo: string, maDVPhamVi: string | null) {
  if (!["VT01", "VT02", "VT03"].includes(maVT)) throw duLieuSai("Vai trò không hợp lệ");
  if (!(HO_SO as readonly string[]).includes(hoSo)) throw duLieuSai("Hồ sơ không hợp lệ");
  const hopLe: Record<string, string[]> = { VT01: ["MacDinh"], VT02: ["MacDinh", "ToTruong"], VT03: ["MacDinh", "TroLy", "QuanTri", "BanGiamDoc", "ChiHuy"] };
  if (!hopLe[maVT]!.includes(hoSo)) throw duLieuSai(`Hồ sơ ${hoSo} không dùng cho vai trò ${maVT}`);
  if (hoSo === "ChiHuy" && !maDVPhamVi) throw duLieuSai("Chỉ huy đơn vị phải có phạm vi đơn vị");
}

export async function taoNguoiDung(db: Db, nd: NguoiDungPhien, b: Record<string, unknown>) {
  const ten = typeof b.tenDangNhap === "string" ? b.tenDangNhap.trim() : "";
  if (!/^[A-Za-z0-9_.]{3,40}$/.test(ten)) throw duLieuSai("Tên đăng nhập 3–40 ký tự: chữ không dấu, số, dấu chấm, gạch dưới");
  const maCB = typeof b.maCB === "string" && b.maCB ? b.maCB : null;
  const maHV = typeof b.maHV === "string" && b.maHV ? b.maHV : null;
  if (!maCB === !maHV) throw duLieuSai("Tài khoản gắn đúng một cán bộ hoặc một học viên");
  const maVT = String(b.maVT ?? (maHV ? "VT01" : ""));
  const hoSo = String(b.hoSo ?? "MacDinh");
  const maDV = typeof b.maDVPhamVi === "string" && b.maDVPhamVi ? b.maDVPhamVi : null;
  kiemHoSo(maVT, hoSo, maDV);
  if (maHV && maVT !== "VT01") throw duLieuSai("Tài khoản học viên chỉ có vai trò Học viên");
  const mk = matKhauTam();
  const { matKhauBam, muoi } = await bamMatKhau(mk);
  const so = (db.prepare("SELECT COALESCE(MAX(CAST(SUBSTR(MaND, 3) AS INTEGER)), 0) + 1 n FROM NGUOIDUNG WHERE MaND LIKE 'ND%'").get() as { n: number }).n;
  const maND = `ND${String(so).padStart(4, "0")}`;
  try {
    db.transaction(() => {
      db.prepare("INSERT INTO NGUOIDUNG (MaND, TenDangNhap, MatKhauBam, Muoi, MaCB, MaHV, TrangThai, SoLanSai, DoiMatKhauLuc) VALUES (?,?,?,?,?,?,'Hoạt động',0,?)")
        .run(maND, ten, matKhauBam, muoi, maCB, maHV, nowMs());
      db.prepare("INSERT INTO NGUOIDUNG_VAITRO (MaND, MaVT, MaDVPhamVi, TuNgay, DenNgay, HoSo) VALUES (?,?,?,?,NULL,?)").run(maND, maVT, maDV, todayIso(), hoSo);
      ghiThayDoi(db, "NGUOIDUNG", maND, "*", null, `${ten} · ${maVT}/${hoSo}${maDV ? ` · ${maDV}` : ""}`, nd.maND, "MC-0 Tạo tài khoản");
    })();
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    if (/UNIQUE/.test(m)) throw new ApiError(409, "TRUNG_TEN", "Tên đăng nhập đã có");
    if (/FOREIGN KEY/.test(m)) throw duLieuSai("Cán bộ, học viên hoặc đơn vị không có trong danh mục");
    throw e;
  }
  return { maND, tenDangNhap: ten, matKhauTam: mk };
}

export function suaNguoiDung(db: Db, nd: NguoiDungPhien, maND: string, b: Record<string, unknown>) {
  const u = db.prepare("SELECT n.TrangThai, nv.MaVT, nv.HoSo, nv.MaDVPhamVi, nv.DenNgay FROM NGUOIDUNG n LEFT JOIN NGUOIDUNG_VAITRO nv ON nv.MaND = n.MaND WHERE n.MaND = ?").get(maND) as
    | { TrangThai: string; MaVT: string; HoSo: HoSo; MaDVPhamVi: string | null; DenNgay: string | null }
    | undefined;
  if (!u) throw khongTimThay("tài khoản");
  const moi = {
    TrangThai: b.trangThai !== undefined ? String(b.trangThai) : u.TrangThai,
    HoSo: b.hoSo !== undefined ? String(b.hoSo) : u.HoSo,
    MaDVPhamVi: b.maDVPhamVi !== undefined ? ((b.maDVPhamVi as string) || null) : u.MaDVPhamVi,
    DenNgay: b.denNgay !== undefined ? ((b.denNgay as string) || null) : u.DenNgay,
  };
  if (!(TRANG_THAI_ND as readonly string[]).includes(moi.TrangThai)) throw duLieuSai("Trạng thái không hợp lệ");
  if (moi.DenNgay && !/^\d{4}-\d{2}-\d{2}$/.test(moi.DenNgay)) throw duLieuSai("Ngày hết hạn phải có dạng năm-tháng-ngày");
  kiemHoSo(u.MaVT, moi.HoSo, moi.MaDVPhamVi);
  if (maND === nd.maND && (moi.TrangThai !== "Hoạt động" || moi.HoSo !== "QuanTri")) {
    throw new ApiError(409, "TU_KHOA_MINH", "Không tự khoá hoặc tự bỏ quyền quản trị của chính mình");
  }
  const doi = (Object.keys(moi) as Array<keyof typeof moi>).filter((k) => moi[k] !== (u as Record<string, unknown>)[k]);
  if (doi.length === 0) return { maND, soTruongDoi: 0 };
  try {
    db.transaction(() => {
      if (doi.includes("TrangThai")) db.prepare("UPDATE NGUOIDUNG SET TrangThai = ? WHERE MaND = ?").run(moi.TrangThai, maND);
      db.prepare("UPDATE NGUOIDUNG_VAITRO SET HoSo = ?, MaDVPhamVi = ?, DenNgay = ? WHERE MaND = ? AND MaVT = ?").run(moi.HoSo, moi.MaDVPhamVi, moi.DenNgay, maND, u.MaVT);
      for (const k of doi) ghiThayDoi(db, k === "TrangThai" ? "NGUOIDUNG" : "NGUOIDUNG_VAITRO", maND, k, (u as Record<string, unknown>)[k], moi[k], nd.maND, "MC-0 Sửa tài khoản");
    })();
  } catch (e) {
    if (/FOREIGN KEY/.test(e instanceof Error ? e.message : "")) throw duLieuSai("Đơn vị phạm vi không có trong danh mục");
    throw e;
  }
  return { maND, soTruongDoi: doi.length };
}

export function moKhoa(db: Db, nd: NguoiDungPhien, maND: string) {
  const u = db.prepare("SELECT TrangThai, SoLanSai, KhoaDen FROM NGUOIDUNG WHERE MaND = ?").get(maND) as { TrangThai: string; SoLanSai: number; KhoaDen: string | null } | undefined;
  if (!u) throw khongTimThay("tài khoản");
  db.transaction(() => {
    db.prepare("UPDATE NGUOIDUNG SET SoLanSai = 0, KhoaDen = NULL, TrangThai = CASE WHEN TrangThai = 'Khoá' THEN 'Hoạt động' ELSE TrangThai END WHERE MaND = ?").run(maND);
    ghiThayDoi(db, "NGUOIDUNG", maND, "KhoaDen", `${u.TrangThai} · sai ${u.SoLanSai} · ${u.KhoaDen ?? "-"}`, "Mở khoá", nd.maND, "MC-0 Mở khoá");
  })();
  return { maND };
}

/** Đặt lại mật khẩu: sinh mật khẩu tạm (hiện một lần), cắt mọi phiên cũ của tài khoản. */
export async function datLaiMatKhau(db: Db, nd: NguoiDungPhien, maND: string) {
  if (!db.prepare("SELECT 1 FROM NGUOIDUNG WHERE MaND = ?").get(maND)) throw khongTimThay("tài khoản");
  const mk = matKhauTam();
  const { matKhauBam, muoi } = await bamMatKhau(mk);
  db.transaction(() => {
    db.prepare("UPDATE NGUOIDUNG SET MatKhauBam = ?, Muoi = ?, SoLanSai = 0, KhoaDen = NULL, DoiMatKhauLuc = ? WHERE MaND = ?").run(matKhauBam, muoi, nowMs(), maND);
    ghiThayDoi(db, "NGUOIDUNG", maND, "MatKhauBam", "(ẩn)", "(đặt lại)", nd.maND, "MC-0 Đặt lại mật khẩu");
  })();
  return { maND, matKhauTam: mk };
}

/* ------------------------------ Nhật ký ------------------------------ */

export function nhatKyTruyCap(db: Db, loc: { tu?: string; den?: string; maND?: string; ketQua?: string; trang?: number; coTrang?: number }) {
  const dk: string[] = ["1"];
  const p: unknown[] = [];
  if (loc.tu) { dk.push("t.ThoiDiem >= ?"); p.push(loc.tu); }
  if (loc.den) { dk.push("t.ThoiDiem <= ?"); p.push(`${loc.den} 23:59:59`); }
  if (loc.maND) { dk.push("(t.MaND = ? OR n.TenDangNhap = ?)"); p.push(loc.maND, loc.maND); }
  if (loc.ketQua) { dk.push("t.KetQua = ?"); p.push(loc.ketQua); }
  const coTrang = Math.min(200, Math.max(10, loc.coTrang ?? 50));
  const trang = Math.max(1, loc.trang ?? 1);
  const where = dk.join(" AND ");
  const tong = (db.prepare(`SELECT COUNT(*) n FROM NHATKY_TRUYCAP t LEFT JOIN NGUOIDUNG n ON n.MaND = t.MaND WHERE ${where}`).get(...p) as { n: number }).n;
  const dong = db
    .prepare(
      `SELECT t.MaNK AS maNK, t.ThoiDiem AS thoiDiem, t.MaND AS maND, n.TenDangNhap AS tenDangNhap, t.MayTram AS mayTram, t.HanhDong AS hanhDong, t.KetQua AS ketQua
         FROM NHATKY_TRUYCAP t LEFT JOIN NGUOIDUNG n ON n.MaND = t.MaND WHERE ${where} ORDER BY t.MaNK DESC LIMIT ? OFFSET ?`,
    )
    .all(...p, coTrang, (trang - 1) * coTrang);
  return { tong, trang, coTrang, dong };
}

export function nhatKyThayDoi(db: Db, gioiHan = 200) {
  const kiem = kiemChuoiThayDoi(db);
  const dong = db
    .prepare(
      `SELECT k.MaTD AS maTD, k.ThoiDiem AS thoiDiem, k.TenBang AS tenBang, k.KhoaBanGhi AS khoa, k.TenTruong AS truong,
              k.GiaTriCu AS cu, k.GiaTriMoi AS moi, n.TenDangNhap AS nguoi, k.CanCu AS canCu
         FROM NHATKY_THAYDOI k LEFT JOIN NGUOIDUNG n ON n.MaND = k.MaND ORDER BY k.MaTD DESC LIMIT ?`,
    )
    .all(gioiHan);
  return { kiemChuoi: kiem, dong };
}

/* ------------------------------ Toàn vẹn (TH2) ------------------------------ */

export function quetToanVen(db: Db, nd: NguoiDungPhien, may: string) {
  const phieu = db.prepare("SELECT SoPhieu, SoKH, MaHV, LanKT, TrangThai, MaKiemTra FROM PHIEUCHAM WHERE MaKiemTra IS NOT NULL").all() as Array<{
    SoPhieu: string; SoKH: string; MaHV: string; LanKT: number; TrangThai: string; MaKiemTra: string;
  }>;
  const ct = db.prepare("SELECT MaDT, Diem FROM CT_PHIEUCHAM WHERE SoPhieu = ?");
  const phieuLech = phieu
    .filter((p) => {
      const diem = (ct.all(p.SoPhieu) as Array<{ MaDT: string; Diem: number }>).map((x) => [x.MaDT, x.Diem] as [string, number]);
      return maKiemTraPhieu(p.SoPhieu, p.SoKH, p.MaHV, p.LanKT, diem, p.TrangThai) !== p.MaKiemTra;
    })
    .map((p) => ({ soPhieu: p.SoPhieu, soKH: p.SoKH, maHV: p.MaHV, lanKT: p.LanKT }));
  const kq = db.prepare("SELECT SoKH, MaHV, DiemTB, MaXL, PhaiKTLai, TrangThaiDuyet, MaKiemTra FROM KETQUA WHERE MaKiemTra IS NOT NULL").all() as Array<{
    SoKH: string; MaHV: string; DiemTB: number; MaXL: string; PhaiKTLai: string; TrangThaiDuyet: string; MaKiemTra: string;
  }>;
  const ketQuaLech = kq
    .filter((k) => maKiemTraKetQua(k.SoKH, k.MaHV, k.DiemTB, k.MaXL, k.PhaiKTLai, k.TrangThaiDuyet) !== k.MaKiemTra)
    .map((k) => ({ soKH: k.SoKH, maHV: k.MaHV, diemTB: k.DiemTB }));
  const chuoi = kiemChuoiThayDoi(db);
  const hopLe = phieuLech.length === 0 && ketQuaLech.length === 0 && chuoi.hopLe;
  ghiTruyCap(db, nd.maND, may, "QUET_TOAN_VEN", hopLe ? "Thành công" : "Thất bại");
  return {
    quetLuc: nowIso(),
    hopLe,
    soPhieuQuet: phieu.length,
    soKetQuaQuet: kq.length,
    phieuLech,
    ketQuaLech,
    chuoiThayDoi: chuoi,
  };
}

/* ------------------------------ Sao lưu ------------------------------ */

/** Thư mục sao lưu nằm cạnh tệp CSDL (mặc định backend/data/sao-luu, đã nằm trong .gitignore). */
export const thuMucSaoLuu = (tepCsdl: string = dbPath()) => path.join(path.dirname(tepCsdl), "sao-luu");

const tenTep = (d = new Date()) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `httt-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.db`;
};

export async function saoLuu(db: Db, nd: NguoiDungPhien, may: string) {
  const dir = thuMucSaoLuu(db.name);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, tenTep());
  try {
    await db.backup(file);
  } catch (e) {
    ghiTruyCap(db, nd.maND, may, "SAO_LUU", "Thất bại");
    throw new ApiError(500, "SAO_LUU_LOI", `Sao lưu không thành công: ${e instanceof Error ? e.message : e}`);
  }
  ghiTruyCap(db, nd.maND, may, "SAO_LUU", "Thành công");
  const st = fs.statSync(file);
  return { tep: path.basename(file), kichThuoc: st.size, luc: nowIso(st.mtime) };
}

export function dsSaoLuu(db: Db) {
  const dir = thuMucSaoLuu(db.name);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^httt-\d{8}-\d{4,6}\.db$/.test(f))
    .map((f) => {
      const st = fs.statSync(path.join(dir, f));
      return { tep: f, kichThuoc: st.size, luc: nowIso(st.mtime) };
    })
    .sort((a, b) => b.luc.localeCompare(a.luc));
}

/** Cho khối Hệ thống ở Tổng quan. */
export function lanCuoi(db: Db) {
  const quet = db.prepare("SELECT MAX(ThoiDiem) t FROM NHATKY_TRUYCAP WHERE HanhDong = 'QUET_TOAN_VEN'").get() as { t: string | null };
  return { saoLuuCuoi: dsSaoLuu(db)[0]?.luc ?? null, quetToanVenCuoi: quet.t };
}
