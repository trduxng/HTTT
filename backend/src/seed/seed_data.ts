/**
 * Tạo lại CSDL mẫu: schema v12 + migrations + dữ liệu giả lập.
 *   npm run seed            (xoá CSDL cũ, tạo mới)
 */
import { dbPath } from "../core/config.js";
import { type Db, initDb } from "../core/db.js";
import { seedDanhMuc } from "./danh_muc.js";
import { seedDuLieuGD2 } from "./du_lieu_gd2.js";
import { seedPhieuMau } from "./phieu_mau.js";
import { seedTaiKhoan } from "./tai_khoan.js";

export type TuyChonSeed = { vong?: number; hocVien?: boolean; phieuMau?: boolean; moRong?: boolean };

export async function seedAll(db: Db, opts: TuyChonSeed = {}): Promise<void> {
  db.transaction(() => seedDanhMuc(db))();
  await seedTaiKhoan(db, opts);
  if (opts.phieuMau !== false) db.transaction(() => seedPhieuMau(db))();
  if (opts.moRong) seedDuLieuGD2(db);
}

export function demBang(db: Db): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get() as { n: number }).n;
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop()!);
if (isMain) {
  const file = dbPath();
  console.log(`Tạo CSDL mẫu tại ${file} (xoá bản cũ nếu có)...`);
  const t0 = Date.now();
  let db: Db;
  try {
    db = initDb(file, true);
  } catch (e) {
    const ma = (e as NodeJS.ErrnoException).code;
    if (ma === "EBUSY" || ma === "EPERM") {
      console.error(`\nKHÔNG xoá được ${file}: tệp đang bị chương trình khác mở (${ma}).`);
      console.error("Hãy bấm Ctrl+C để tắt `npm run dev` ở backend (và mọi cửa sổ đang mở CSDL), rồi chạy lại `npm run seed`.");
      console.error("CSDL cũ vẫn giữ nguyên, chưa có tài khoản mẫu mới.\n");
      process.exit(1);
    }
    throw e;
  }
  await seedAll(db, { moRong: true });
  const hv = (db.prepare("SELECT COUNT(*) AS n FROM HOCVIEN").get() as { n: number }).n;
  const nd = (db.prepare("SELECT COUNT(*) AS n FROM NGUOIDUNG").get() as { n: number }).n;
  const kh = (db.prepare("SELECT COUNT(*) AS n FROM KEHOACH").get() as { n: number }).n;
  console.log(`Xong sau ${((Date.now() - t0) / 1000).toFixed(1)} giây: ${demBang(db)} bảng, ${kh} đợt kiểm tra, ${hv} học viên, ${nd} tài khoản.`);
  console.log("Tài khoản mẫu (mật khẩu: 12345678): troly, truongphong, quantri, bgd, chihuy_c1…c6, giamkhao01…08, totruong01…04, HV0001…HV0450");
  db.close();
}
