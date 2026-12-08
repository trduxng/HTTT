/**
 * Phục hồi CSDL từ một bản sao lưu. Chạy khi máy chủ ĐÃ DỪNG:
 *   npm run phuc-hoi -- httt-20261211-0930.db        (tên tệp trong backend/data/sao-luu)
 *   npm run phuc-hoi -- D:\duong\dan\ban-sao.db
 * Kiểm bản sao (integrity_check, đủ 41 bảng) trước; tệp hiện tại được giữ lại dạng <tên>.truoc-phuc-hoi-<thời điểm>.
 */
import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

import { dbPath } from "../core/config.js";
import { thuMucSaoLuu } from "../server_modules/m08_admin/service.js";

const arg = process.argv[2];
if (!arg) {
  console.error("Cách dùng: npm run phuc-hoi -- <tệp sao lưu>");
  process.exit(1);
}
const nguon = fs.existsSync(arg) ? path.resolve(arg) : path.join(thuMucSaoLuu(), arg);
if (!fs.existsSync(nguon)) {
  console.error(`Không thấy tệp ${nguon}`);
  process.exit(1);
}

const kiem = new Database(nguon, { readonly: true });
const ok = kiem.pragma("integrity_check", { simple: true });
const soBang = (kiem.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").get() as { n: number }).n;
kiem.close();
if (ok !== "ok" || soBang !== 41) {
  console.error(`Bản sao không dùng được: integrity_check = ${ok}, số bảng = ${soBang} (cần 41).`);
  process.exit(1);
}

const dich = dbPath();
// Máy chủ còn chạy thì tệp -wal đang mở: dừng máy chủ trước.
try {
  const thu = new Database(dich);
  // Dồn -wal vào tệp chính để bản giữ lại không mất giao dịch cuối.
  const [cp] = thu.pragma("wal_checkpoint(TRUNCATE)") as Array<{ busy: number }>;
  if (cp && cp.busy) throw new Error("busy");
  thu.pragma("locking_mode = EXCLUSIVE");
  thu.prepare("BEGIN EXCLUSIVE").run();
  thu.prepare("ROLLBACK").run();
  thu.close();
} catch {
  console.error("CSDL đang được dùng. Dừng máy chủ rồi chạy lại.");
  process.exit(1);
}
const luc = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
if (fs.existsSync(dich)) fs.copyFileSync(dich, `${dich}.truoc-phuc-hoi-${luc}`);
for (const duoi of ["-wal", "-shm"]) if (fs.existsSync(dich + duoi)) fs.rmSync(dich + duoi);
fs.copyFileSync(nguon, dich);
console.log(`Đã phục hồi ${path.basename(nguon)} vào ${dich}. Bản cũ giữ ở ${path.basename(dich)}.truoc-phuc-hoi-${luc}.`);
