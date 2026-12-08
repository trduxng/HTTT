/**
 * Tuần tự hoá JSON ổn định (sắp xếp khoá theo thứ tự từ điển) để tính SHA-256
 * khớp 100% giữa máy chủ (Node crypto) và bàn chấm PWA (Web Crypto),
 * kèm sinh khoá đồng bộ riêng cho từng bàn chấm (HMAC-SHA256).
 */
import crypto from "node:crypto";

import { KHOA_HMAC } from "../core/config.js";

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
}

/** Khoá đồng bộ riêng của từng bàn chấm (trả qua header X-Khoa-Dong-Bo khi xuất gói). */
export function taoKhoaDongBoBan(maBan: string): string {
  return crypto.createHmac("sha256", KHOA_HMAC).update(`BANCHAM:${maBan.trim()}`).digest("hex").slice(0, 32);
}

export function khopKhoaDongBoBan(maBan: string, khoaGui: string | undefined): boolean {
  if (!khoaGui) return false;
  const expected = Buffer.from(taoKhoaDongBoBan(maBan), "utf8");
  const got = Buffer.from(khoaGui.trim(), "utf8");
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}
