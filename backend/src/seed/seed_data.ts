/**
 * Tạo lại CSDL mẫu: schema v12 + migrations + dữ liệu giả lập.
 *   npm run seed            (xoá CSDL cũ, tạo mới)
 */
import { dbPath } from "../core/config.js";
import { type Db, initDb } from "../core/db.js";
import { seedDanhMuc } from "./danh_muc.js";
import { seedPhieuMau } from "./phieu_mau.js";
import { seedTaiKhoan } from "./tai_khoan.js";

export type TuyChonSeed = { vong?: number; hocVien?: boolean; phieuMau?: boolean };

export async function seedAll(db: Db, opts: TuyChonSeed = {}): Promise<void> {
  db.transaction(() => seedDanhMuc(db))();
  await seedTaiKhoan(db, opts);
  if (opts.phieuMau !== false) db.transaction(() => seedPhieuMau(db))();
}

export function demBang(db: Db): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get() as { n: number }).n;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop()!);
if (isMain) {
  const file = dbPath();
  console.log(`Tạo CSDL mẫu tại ${file} (xoá bản cũ nếu có)...`);
  const t0 = Date.now();
  const db = initDb(file, true);
  await seedAll(db);
  const hv = (db.prepare("SELECT COUNT(*) AS n FROM HOCVIEN").get() as { n: number }).n;
  const nd = (db.prepare("SELECT COUNT(*) AS n FROM NGUOIDUNG").get() as { n: number }).n;
  console.log(`Xong sau ${((Date.now() - t0) / 1000).toFixed(1)} giây: ${demBang(db)} bảng, ${hv} học viên, ${nd} tài khoản.`);
  console.log("Tài khoản mẫu: troly_qh / TroLy@2026, truongphong_dt / TruongPhong@2026, quantri / QuanTri@2026, bgd / BanGiamDoc@2026, chihuy_c3 / ChiHuy@2026, giamkhao01 / GiamKhao@2026, totruong01 / ToTruong@2026, HV0001 / HocVien@2026");
  db.close();
}
