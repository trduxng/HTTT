/**
 * Tiện ích mật mã phía bàn chấm dùng Web Crypto API (chạy 100% ngoại tuyến):
 * - canonicalJson + sha256Hex: kiểm tra maBam gói danh mục và ký maBam lô đồng bộ khớp 100% backend.
 * - verifyPbkdf2: xác thực mật khẩu giám khảo ngoại tuyến (PBKDF2-HMAC-SHA256, 200.000 vòng).
 * - tinhMaKiemTraLocal: tính SHA-256 các trường điểm khi tổ trưởng xác nhận phiếu.
 */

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

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const buf = new ArrayBuffer(len);
  const out = new Uint8Array(buf);
  for (let i = 0; i < len; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export async function sha256Hex(input: string | Uint8Array | ArrayBuffer): Promise<string> {
  let data: BufferSource;
  if (typeof input === "string") {
    data = new TextEncoder().encode(input);
  } else if (input instanceof ArrayBuffer) {
    data = new Uint8Array(input);
  } else {
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    data = copy;
  }
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(new Uint8Array(digest));
}

/** HMAC-SHA256 (khoá dạng hex) trả hex: ký lô đồng bộ và tín hiệu bàn bằng khoá riêng của bàn (migration 018). */
export async function hmacSha256Hex(khoaHex: string, duLieu: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", hexToBytes(khoaHex), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(duLieu));
  return bytesToHex(new Uint8Array(sig));
}

/** Nội dung ký của tín hiệu bàn, khớp noiDungTinHieu ở backend/src/desk_modules/chu_ky.ts. */
export function noiDungTinHieu(b: { maBan: string; trangThai?: string; soLuotChoDongBo?: number; thoiDiem: string }): string {
  return canonicalJson({ maBan: b.maBan, trangThai: b.trangThai ?? null, soLuotChoDongBo: b.soLuotChoDongBo ?? null, thoiDiem: b.thoiDiem });
}

/** Kiểm tra mật khẩu theo định dạng pbkdf2_sha256$<vòng>$<base64> bằng Web Crypto API. */
export async function verifyPbkdf2(password: string, muoiHex: string, matKhauBam: string): Promise<boolean> {
  const parts = matKhauBam.split("$");
  if (parts.length !== 3) return false;
  const [alg, vongStr, b64] = parts;
  const iterations = Number(vongStr);
  if (alg !== "pbkdf2_sha256" || !Number.isInteger(iterations) || iterations < 1 || !b64) {
    return false;
  }
  const expected = base64ToBytes(b64);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: hexToBytes(muoiHex),
      iterations,
    },
    keyMaterial,
    expected.length * 8,
  );
  const actual = new Uint8Array(bits);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual[i]! ^ expected[i]!;
  }
  return diff === 0;
}

const fmt2 = (x: number) => (Math.round(x * 100) / 100).toFixed(2);

/** Tính MaKiemTra cục bộ khi tổ trưởng xác nhận phiếu tại bàn (BC-2). */
export async function tinhMaKiemTraLocal(
  soPhieu: string,
  soKH: string,
  maHV: string,
  lanKT: number,
  diem: Array<[string, number]>,
  trangThai: string,
): Promise<string> {
  const ds = [...diem]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([dt, d]) => `${dt}:${fmt2(d)}`)
    .join(";");
  return sha256Hex(`DESK|PC|${soPhieu}|${soKH}|${maHV}|${lanKT}|${ds}|${trangThai}`);
}
