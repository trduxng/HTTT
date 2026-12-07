/**
 * Mật mã dùng chung: PBKDF2-HMAC-SHA256 (200.000 vòng), AES-256-GCM, HMAC giả danh, SHA-256, MaKiemTra.
 */
import crypto from "node:crypto";
import { promisify } from "node:util";

import { KHOA_AES, KHOA_HMAC, MUOI_TOAN_VEN, PBKDF2_VONG } from "./config.js";

const pbkdf2 = promisify(crypto.pbkdf2);

/** MatKhauBam dạng pbkdf2_sha256$<vòng>$<base64>; Muoi là 16 byte hex. */
export async function bamMatKhau(matKhau: string, vong = PBKDF2_VONG): Promise<{ matKhauBam: string; muoi: string }> {
  const muoi = crypto.randomBytes(16).toString("hex");
  const key = await pbkdf2(matKhau, Buffer.from(muoi, "hex"), vong, 32, "sha256");
  return { matKhauBam: `pbkdf2_sha256$${vong}$${key.toString("base64")}`, muoi };
}

export async function kiemMatKhau(matKhau: string, muoi: string, matKhauBam: string): Promise<boolean> {
  const [alg, vongStr, b64] = matKhauBam.split("$");
  const vong = Number(vongStr);
  if (alg !== "pbkdf2_sha256" || !Number.isInteger(vong) || vong < 1 || !b64) return false;
  const expected = Buffer.from(b64, "base64");
  const key = await pbkdf2(matKhau, Buffer.from(muoi, "hex"), vong, expected.length || 32, "sha256");
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}

/** Chạy một lần PBKDF2 giả để thời gian trả lời như nhau khi tài khoản không tồn tại. */
export async function bamGia(matKhau: string): Promise<void> {
  await pbkdf2(matKhau, Buffer.alloc(16), PBKDF2_VONG, 32, "sha256");
}

/** AES-256-GCM, Base64(nonce 12 byte ‖ ciphertext ‖ tag 16 byte). */
export function maHoaAes(plain: string): string {
  const nonce = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", KHOA_AES, nonce);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([nonce, ct, c.getAuthTag()]).toString("base64");
}

export function giaiMaAes(token: string): string {
  const raw = Buffer.from(token, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", KHOA_AES, raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([d.update(raw.subarray(12, raw.length - 16)), d.final()]).toString("utf8");
}

/** MaGiaDanh = HMAC-SHA256(MaHV) cắt 16 ký tự. */
export const maGiaDanh = (maHV: string): string =>
  crypto.createHmac("sha256", KHOA_HMAC).update(maHV).digest("hex").slice(0, 16).toUpperCase();

export const sha256 = (s: string | Buffer): string => crypto.createHash("sha256").update(s).digest("hex");

export const fmt2 = (x: number): string => (Math.round(x * 100) / 100).toFixed(2);

/** MaKiemTra của PHIEUCHAM: SHA-256 các trường điểm (sắp theo MaDT). */
export function maKiemTraPhieu(
  soPhieu: string, soKH: string, maHV: string, lanKT: number, diem: Array<[string, number]>, trangThai: string,
): string {
  const ds = [...diem].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([dt, d]) => `${dt}:${fmt2(d)}`).join(";");
  return sha256(`${MUOI_TOAN_VEN}|PC|${soPhieu}|${soKH}|${maHV}|${lanKT}|${ds}|${trangThai}`);
}

/** MaKiemTra của KETQUA. */
export function maKiemTraKetQua(
  soKH: string, maHV: string, diemTB: number, maXL: string, phaiKTLai: string, trangThaiDuyet: string,
): string {
  return sha256(`${MUOI_TOAN_VEN}|KQ|${soKH}|${maHV}|${fmt2(diemTB)}|${maXL}|${phaiKTLai}|${trangThaiDuyet}`);
}

/** Ký HMAC-SHA256 dữ liệu bất kỳ bằng khoá cho trước (dùng cho token phiên). */
export const kyHmac = (key: Buffer, data: string): string => crypto.createHmac("sha256", key).update(data).digest("base64url");
