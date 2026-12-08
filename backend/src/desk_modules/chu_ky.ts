/**
 * Chữ ký bàn chấm (migration 018): HMAC-SHA256 bằng khoá riêng BANCHAM.KhoaKy.
 * - Gói danh mục mang khoaKy xuống bàn chấm.
 * - Lô đồng bộ ký maBam; tín hiệu bàn ký nội dung kèm thoiDiem (chống phát lại quá 5 phút).
 */
import crypto from "node:crypto";

import { canonicalJson } from "./canonical.js";
import type { Db } from "../core/db.js";
import { ApiError } from "../core/errors.js";

export const LECH_GIO_TOI_DA_MS = 5 * 60_000;

/** Lấy khoá ký của bàn; tao = true thì sinh khoá mới nếu bàn chưa có. */
export function layKhoaKy(db: Db, maBan: string, tao = false): string | null {
  const r = db.prepare("SELECT KhoaKy FROM BANCHAM WHERE MaBan = ?").get(maBan) as { KhoaKy: string | null } | undefined;
  if (!r) return null;
  if (r.KhoaKy || !tao) return r.KhoaKy;
  const k = crypto.randomBytes(32).toString("hex");
  db.prepare("UPDATE BANCHAM SET KhoaKy = ? WHERE MaBan = ? AND KhoaKy IS NULL").run(k, maBan);
  return (db.prepare("SELECT KhoaKy FROM BANCHAM WHERE MaBan = ?").get(maBan) as { KhoaKy: string }).KhoaKy;
}

export const kyHex = (khoaHex: string, duLieu: string): string =>
  crypto.createHmac("sha256", Buffer.from(khoaHex, "hex")).update(duLieu, "utf8").digest("hex");

/** Kiểm chữ ký; sai hoặc thiếu thì 401. */
export function kiemChuKy(db: Db, maBan: string, duLieu: string, chuKy: unknown): void {
  const khoa = layKhoaKy(db, maBan);
  if (!khoa) throw new ApiError(401, "BAN_CHUA_CO_KHOA", `Bàn ${maBan} chưa được nạp gói danh mục có khoá ký. Xuất lại gói cho bàn này`);
  if (typeof chuKy !== "string" || !/^[0-9a-f]{64}$/i.test(chuKy)) throw new ApiError(401, "SAI_CHU_KY", "Thiếu chữ ký của bàn chấm");
  const a = Buffer.from(kyHex(khoa, duLieu), "hex");
  const b = Buffer.from(chuKy.toLowerCase(), "hex");
  if (!crypto.timingSafeEqual(a, b)) throw new ApiError(401, "SAI_CHU_KY", "Chữ ký của bàn chấm không hợp lệ");
}

/** Nội dung ký của tín hiệu bàn. */
export const noiDungTinHieu = (b: { maBan: string; trangThai?: string; soLuotChoDongBo?: number; thoiDiem: string }) =>
  canonicalJson({ maBan: b.maBan, trangThai: b.trangThai ?? null, soLuotChoDongBo: b.soLuotChoDongBo ?? null, thoiDiem: b.thoiDiem });
