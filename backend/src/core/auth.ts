/**
 * Phiên đăng nhập và kiểm quyền (mục 5A.1, 5A.2 kế hoạch).
 * - Token ký HMAC-SHA256 bằng khoá trong .env, gửi qua cookie httpOnly, SameSite=Strict, Path=/api.
 * - Phiên trượt PHIEN_PHUT phút (mặc định 60), tối đa 8 giờ kể từ lúc đăng nhập.
 * - Mỗi lần gọi API đọc lại NGUOIDUNG và NGUOIDUNG_VAITRO: khoá tài khoản hay đổi hồ sơ có hiệu lực ngay.
 */
import crypto from "node:crypto";

import type { NextFunction, Request, RequestHandler, Response } from "express";

import { ghiTruyCap, todayIso } from "./audit.js";
import { KHOA_PHIEN, PHIEN_TOI_DA_GIO, phienPhut } from "./config.js";
import { kyHmac } from "./crypto.js";
import type { Db } from "./db.js";
import { getDb } from "./db.js";
import { ApiError, chuaDangNhap, hetPhien, khongCoQuyen } from "./errors.js";
import { type HoSo, type MucMenu, dungMenu, locQuyen, trangMacDinh } from "./hoso.js";

export const COOKIE = "httt_phien";

export type TokenPhien = { nd: string; vt: string; dv: string | null; hs: HoSo; iat: number; bd: number; exp: number };

export type NguoiDungPhien = {
  maND: string;
  tenDangNhap: string;
  hoTen: string;
  maVT: string;
  tenVT: string;
  hoSo: HoSo;
  maDVPhamVi: string | null;
  tenDVPhamVi: string | null;
  maHV: string | null;
  maCB: string | null;
  quyen: Set<string>;
  chiCuaMinh: Set<string>;
  /** Danh sách MaDV trong phạm vi (gồm đơn vị con); null = toàn tiểu đoàn. */
  dsDonVi: string[] | null;
  menu: MucMenu[];
  trangMacDinh: string;
};

declare module "express-serve-static-core" {
  interface Request {
    nd?: NguoiDungPhien;
    phien?: TokenPhien;
  }
}

/* ---------------- Token ---------------- */

export function kyToken(p: TokenPhien): string {
  const body = Buffer.from(JSON.stringify(p)).toString("base64url");
  return `${body}.${kyHmac(KHOA_PHIEN, body)}`;
}

/** Trả payload nếu chữ ký đúng (chưa kiểm hạn), ngược lại null. */
export function docToken(token: string | undefined): TokenPhien | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(kyHmac(KHOA_PHIEN, body));
  const got = Buffer.from(sig);
  if (expected.length !== got.length || !crypto.timingSafeEqual(expected, got)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPhien;
  } catch {
    return null;
  }
}

export function docCookie(req: Request, name = COOKIE): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

export function datCookie(res: Response, token: string): void {
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: "strict", path: "/api", maxAge: PHIEN_TOI_DA_GIO * 3600_000 });
}

export function xoaCookie(res: Response): void {
  res.clearCookie(COOKIE, { httpOnly: true, sameSite: "strict", path: "/api" });
}

/** Hạn mới của phiên trượt. */
export const hanMoi = (bd: number, now = Date.now()) => Math.min(now + phienPhut() * 60_000, bd + PHIEN_TOI_DA_GIO * 3600_000);

/** Cấp phiên mới, gắn cookie và tiêu đề X-Het-Han-Luc. */
export function capPhien(res: Response, nd: NguoiDungPhien, bd = Date.now()): TokenPhien {
  const now = Date.now();
  const p: TokenPhien = { nd: nd.maND, vt: nd.maVT, dv: nd.maDVPhamVi, hs: nd.hoSo, iat: now, bd, exp: hanMoi(bd, now) };
  datCookie(res, kyToken(p));
  res.setHeader("X-Het-Han-Luc", new Date(p.exp).toISOString());
  return p;
}

/* ---------------- Nạp người dùng từ CSDL ---------------- */

const UU_TIEN_VT: Record<string, number> = { VT03: 0, VT02: 1, VT01: 2 };

/** Parse thời điểm dạng "YYYY-MM-DD HH:mm:ss[.SSS]" giờ địa phương. */
export const parseThoiDiem = (s: string | null | undefined): number | null => (s ? new Date(s.replace(" ", "T")).getTime() : null);

/** Đơn vị và mọi đơn vị con. */
export function donViCon(db: Db, maDV: string): string[] {
  return (
    db
      .prepare(
        `WITH RECURSIVE t(MaDV) AS (SELECT ? UNION SELECT d.MaDV FROM DONVI d JOIN t ON d.MaDVCapTren = t.MaDV) SELECT MaDV FROM t`,
      )
      .all(maDV) as Array<{ MaDV: string }>
  ).map((r) => r.MaDV);
}

/** Đọc người dùng + vai trò còn hiệu lực. null nếu không có vai trò nào còn hiệu lực. */
export function napNguoiDung(db: Db, maND: string): NguoiDungPhien | null {
  const u = db
    .prepare(
      `SELECT n.MaND, n.TenDangNhap, n.MaCB, n.MaHV,
              COALESCE(cb.HoDem || ' ' || cb.Ten, hv.HoDem || ' ' || hv.Ten, n.TenDangNhap) AS HoTen
         FROM NGUOIDUNG n
         LEFT JOIN CANBO cb ON cb.MaCB = n.MaCB
         LEFT JOIN HOCVIEN hv ON hv.MaHV = n.MaHV
        WHERE n.MaND = ?`,
    )
    .get(maND) as { MaND: string; TenDangNhap: string; MaCB: string | null; MaHV: string | null; HoTen: string } | undefined;
  if (!u) return null;
  const today = todayIso();
  const roles = db
    .prepare(
      `SELECT nv.MaVT, v.TenVT, nv.HoSo, nv.MaDVPhamVi, d.TenDV
         FROM NGUOIDUNG_VAITRO nv JOIN VAITRO v ON v.MaVT = nv.MaVT LEFT JOIN DONVI d ON d.MaDV = nv.MaDVPhamVi
        WHERE nv.MaND = ? AND nv.TuNgay <= ? AND (nv.DenNgay IS NULL OR nv.DenNgay = '' OR nv.DenNgay >= ?)`,
    )
    .all(maND, today, today) as Array<{ MaVT: string; TenVT: string; HoSo: HoSo; MaDVPhamVi: string | null; TenDV: string | null }>;
  if (roles.length === 0) return null;
  roles.sort((a, b) => (UU_TIEN_VT[a.MaVT] ?? 9) - (UU_TIEN_VT[b.MaVT] ?? 9));
  const r = roles[0]!;
  const vq = db.prepare("SELECT MaQuyen, ChiCuaMinh FROM VAITRO_QUYEN WHERE MaVT = ?").all(r.MaVT) as Array<{ MaQuyen: string; ChiCuaMinh: string }>;
  const quyen = new Set(locQuyen(r.MaVT, r.HoSo, vq.map((x) => x.MaQuyen)));
  const chiCuaMinh = new Set(vq.filter((x) => x.ChiCuaMinh === "C" && quyen.has(x.MaQuyen)).map((x) => x.MaQuyen));
  return {
    maND: u.MaND,
    tenDangNhap: u.TenDangNhap,
    hoTen: u.HoTen,
    maVT: r.MaVT,
    tenVT: r.TenVT,
    hoSo: r.HoSo,
    maDVPhamVi: r.MaDVPhamVi,
    tenDVPhamVi: r.TenDV,
    maHV: u.MaHV,
    maCB: u.MaCB,
    quyen,
    chiCuaMinh,
    dsDonVi: r.MaDVPhamVi ? donViCon(db, r.MaDVPhamVi) : null,
    menu: dungMenu(r.MaVT, quyen),
    trangMacDinh: trangMacDinh(r.MaVT),
  };
}

export const mayTram = (req: Request): string => (req.ip ?? req.socket.remoteAddress ?? "?").replace(/^::ffff:/, "");

/* ---------------- Middleware ---------------- */

/** Đọc cookie, kiểm chữ ký, hạn phiên, trạng thái tài khoản; gia hạn phiên trượt. */
export const requireAuth: RequestHandler = (req, res, next) => {
  const db = getDb();
  const p = docToken(docCookie(req));
  if (!p) return next(chuaDangNhap());
  const now = Date.now();
  if (p.exp <= now) {
    ghiTruyCap(db, p.nd, mayTram(req), "HET_PHIEN", "Thất bại");
    xoaCookie(res);
    return next(hetPhien());
  }
  const acc = db.prepare("SELECT TrangThai, KhoaDen, DoiMatKhauLuc FROM NGUOIDUNG WHERE MaND = ?").get(p.nd) as
    | { TrangThai: string; KhoaDen: string | null; DoiMatKhauLuc: string | null }
    | undefined;
  if (!acc) {
    xoaCookie(res);
    return next(hetPhien());
  }
  const khoaDen = parseThoiDiem(acc.KhoaDen);
  if (acc.TrangThai !== "Hoạt động" || (khoaDen !== null && khoaDen > now)) {
    ghiTruyCap(db, p.nd, mayTram(req), "CAT_PHIEN_KHOA", "Thất bại");
    xoaCookie(res);
    return next(new ApiError(423, "TAI_KHOAN_KHOA", "Tài khoản đã bị khoá. Liên hệ quản trị Phòng Đào tạo"));
  }
  const doiMK = parseThoiDiem(acc.DoiMatKhauLuc);
  if (doiMK !== null && p.iat < doiMK) {
    xoaCookie(res);
    return next(hetPhien());
  }
  const nd = napNguoiDung(db, p.nd);
  if (!nd) {
    xoaCookie(res);
    return next(new ApiError(403, "KHONG_CO_VAI_TRO", "Tài khoản không còn vai trò nào còn hiệu lực"));
  }
  // Phiên trượt: giữ iat (lúc đăng nhập), gia hạn exp.
  const moi: TokenPhien = { ...p, vt: nd.maVT, dv: nd.maDVPhamVi, hs: nd.hoSo, exp: hanMoi(p.bd, now) };
  datCookie(res, kyToken(moi));
  res.setHeader("X-Het-Han-Luc", new Date(moi.exp).toISOString());
  req.nd = nd;
  req.phien = moi;
  next();
};

/** Thiếu quyền thì 403 và ghi NHATKY_TRUYCAP (Thất bại). */
export function requireQuyen(...maQuyen: string[]): RequestHandler {
  return (req, _res, next) => {
    const nd = req.nd;
    if (!nd) return next(chuaDangNhap());
    if (maQuyen.every((q) => nd.quyen.has(q))) return next();
    ghiTruyCap(getDb(), nd.maND, mayTram(req), `TU_CHOI ${maQuyen.join(",")}`.slice(0, 60), "Thất bại");
    next(khongCoQuyen());
  };
}

/** Có ít nhất một trong các quyền (dùng cho màn hình vừa có người thao tác vừa có người chỉ xem). */
export function requireMotTrong(...maQuyen: string[]): RequestHandler {
  return (req, _res, next) => {
    const nd = req.nd;
    if (!nd) return next(chuaDangNhap());
    if (maQuyen.some((q) => nd.quyen.has(q))) return next();
    ghiTruyCap(getDb(), nd.maND, mayTram(req), `TU_CHOI ${maQuyen.join("|")}`.slice(0, 60), "Thất bại");
    next(khongCoQuyen());
  };
}

/**
 * Điều kiện phạm vi cho mọi truy vấn danh sách (không route nào tự viết điều kiện lọc riêng).
 *   - Quyền gắn ChiCuaMinh = 'C' (học viên): chỉ dòng có MaHV của chính mình.
 *   - Có MaDVPhamVi: chỉ đơn vị đó và đơn vị con.
 *   - Còn lại: toàn tiểu đoàn.
 */
export function applyScope(
  nd: NguoiDungPhien,
  cot: { maDV?: string; maHV?: string },
  quyen?: string,
): { where: string; params: string[] } {
  const chiMinh = nd.maVT === "VT01" || (quyen !== undefined && nd.chiCuaMinh.has(quyen));
  if (chiMinh) {
    if (!cot.maHV || !nd.maHV) return { where: "0", params: [] };
    return { where: `${cot.maHV} = ?`, params: [nd.maHV] };
  }
  if (nd.dsDonVi) {
    if (!cot.maDV) return { where: "0", params: [] };
    return { where: `${cot.maDV} IN (${nd.dsDonVi.map(() => "?").join(",")})`, params: [...nd.dsDonVi] };
  }
  return { where: "1", params: [] };
}

/** Chống giả mạo yêu cầu: yêu cầu ghi có Origin khác máy chủ thì từ chối. */
export const kiemOrigin: RequestHandler = (req: Request, _res: Response, next: NextFunction) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    if (new URL(origin).host === req.headers.host) return next();
  } catch {
    /* rơi xuống từ chối */
  }
  next(new ApiError(403, "SAI_NGUON_GOC", "Yêu cầu không đến từ giao diện của hệ thống"));
};

/** Dạng trả về của GET /api/auth/me. */
export function meJson(nd: NguoiDungPhien, p: TokenPhien) {
  return {
    maND: nd.maND,
    tenDangNhap: nd.tenDangNhap,
    hoTen: nd.hoTen,
    maVT: nd.maVT,
    tenVT: nd.tenVT,
    hoSo: nd.hoSo,
    maDVPhamVi: nd.maDVPhamVi,
    tenDVPhamVi: nd.tenDVPhamVi,
    maHV: nd.maHV,
    maCB: nd.maCB,
    quyen: [...nd.quyen].sort(),
    menu: nd.menu,
    trangMacDinh: nd.trangMacDinh,
    hetHanLuc: new Date(p.exp).toISOString(),
  };
}
