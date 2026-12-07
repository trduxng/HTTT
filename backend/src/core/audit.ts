/**
 * Nhật ký: NHATKY_TRUYCAP và NHATKY_THAYDOI (băm nối chuỗi MaBamChuoi).
 */
import { sha256 } from "./crypto.js";
import type { Db } from "./db.js";

export const GENESIS = "0".repeat(64);

const p2 = (n: number) => String(n).padStart(2, "0");
/** Giờ địa phương dạng YYYY-MM-DD HH:mm:ss (cùng dạng các cột TEXT thời điểm). */
export const nowIso = (d = new Date()): string =>
  `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
export const todayIso = (d = new Date()): string => nowIso(d).slice(0, 10);

export type HanhDong = "DANG_NHAP" | "DANG_XUAT" | "KHOA_TAM" | "HET_PHIEN" | "DOI_MAT_KHAU" | "TU_CHOI_QUYEN" | string;

export function ghiTruyCap(db: Db, maND: string | null, mayTram: string, hanhDong: HanhDong, ketQua: "Thành công" | "Thất bại"): void {
  db.prepare("INSERT INTO NHATKY_TRUYCAP (MaND, ThoiDiem, MayTram, HanhDong, KetQua) VALUES (?, ?, ?, ?, ?)").run(
    maND, nowIso(), mayTram || "?", hanhDong, ketQua,
  );
}

export const bamChuoi = (
  truoc: string, bang: string, khoa: string, truong: string, cu: string | null, moi: string | null, maND: string, ts: string, canCu: string | null,
) => sha256([truoc, bang, khoa, truong, cu ?? "", moi ?? "", maND, ts, canCu ?? ""].join("|"));

/** Ghi một dòng NHATKY_THAYDOI nối chuỗi với dòng trước. Nên gọi trong giao dịch. */
export function ghiThayDoi(
  db: Db, tenBang: string, khoa: string, truong: string, cu: unknown, moi: unknown, maND: string, canCu: string | null = null,
): string {
  const last = db.prepare("SELECT MaBamChuoi FROM NHATKY_THAYDOI ORDER BY MaTD DESC LIMIT 1").get() as { MaBamChuoi: string } | undefined;
  const ts = nowIso();
  const c = cu == null ? null : String(cu);
  const m = moi == null ? null : String(moi);
  const h = bamChuoi(last?.MaBamChuoi ?? GENESIS, tenBang, khoa, truong, c, m, maND, ts, canCu);
  db.prepare(
    "INSERT INTO NHATKY_THAYDOI (TenBang, KhoaBanGhi, TenTruong, GiaTriCu, GiaTriMoi, MaND, ThoiDiem, CanCu, MaBamChuoi) VALUES (?,?,?,?,?,?,?,?,?)",
  ).run(tenBang, khoa, truong, c, m, maND, ts, canCu, h);
  return h;
}

/** Kiểm tra chuỗi băm NHATKY_THAYDOI. */
export function kiemChuoiThayDoi(db: Db): { hopLe: boolean; tong: number; dongLoi: number[] } {
  const list = db.prepare("SELECT * FROM NHATKY_THAYDOI ORDER BY MaTD").all() as Array<{
    MaTD: number; TenBang: string; KhoaBanGhi: string; TenTruong: string; GiaTriCu: string | null; GiaTriMoi: string | null;
    MaND: string; ThoiDiem: string; CanCu: string | null; MaBamChuoi: string;
  }>;
  let prev = GENESIS;
  const dongLoi: number[] = [];
  for (const r of list) {
    if (bamChuoi(prev, r.TenBang, r.KhoaBanGhi, r.TenTruong, r.GiaTriCu, r.GiaTriMoi, r.MaND, r.ThoiDiem, r.CanCu) !== r.MaBamChuoi) dongLoi.push(r.MaTD);
    prev = r.MaBamChuoi;
  }
  return { hopLe: dongLoi.length === 0, tong: list.length, dongLoi };
}
