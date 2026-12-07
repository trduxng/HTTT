/**
 * Tạo lại CSDL mẫu: schema v12 + migrations + dữ liệu giả lập.
 *   npm run seed            (xoá CSDL cũ, tạo mới)
 */
import { dbPath } from "../core/config.js";
import { type Db, initDb } from "../core/db.js";
import { seedDanhMuc } from "./danh_muc.js";

export async function seedAll(db: Db): Promise<void> {
  db.transaction(() => seedDanhMuc(db))();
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
  console.log(`Xong sau ${((Date.now() - t0) / 1000).toFixed(1)} giây: ${demBang(db)} bảng, ${hv} học viên.`);
  db.close();
}
