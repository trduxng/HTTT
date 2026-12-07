/**
 * Kết nối SQLite (better-sqlite3, WAL, foreign_keys). Khởi tạo từ schema v12 + migrations theo PRAGMA user_version
 * (không thêm bảng theo dõi migration để giữ đúng 41 bảng).
 */
import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

import { MIGRATIONS_DIR, SCHEMA_PATH, dbPath } from "./config.js";

export type Db = Database.Database;

let conn: Db | null = null;

function pragmas(db: Db): void {
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
}

export function openDb(file = dbPath()): Db {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  pragmas(db);
  return db;
}

/** Kết nối dùng chung của tiến trình. */
export function getDb(): Db {
  if (!conn) {
    conn = openDb();
    migrate(conn);
  }
  return conn;
}

export function closeDb(): void {
  conn?.close();
  conn = null;
}

/** Danh sách migration: tệp NNN_*.sql trong database/migrations, số NNN là phiên bản. */
export function listMigrations(): Array<{ version: number; file: string }> {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d{3}_.+\.sql$/.test(f))
    .map((f) => ({ version: Number(f.slice(0, 3)), file: path.join(MIGRATIONS_DIR, f) }))
    .sort((a, b) => a.version - b.version);
}

/** Chạy các migration có số lớn hơn user_version. Mỗi tệp trong một giao dịch. */
export function migrate(db: Db): number[] {
  const current = db.pragma("user_version", { simple: true }) as number;
  const done: number[] = [];
  for (const m of listMigrations()) {
    if (m.version <= current) continue;
    const sql = fs.readFileSync(m.file, "utf8");
    // foreign_keys không đổi được trong giao dịch: migration nào cần tắt thì tự ghi PRAGMA ở đầu tệp.
    const needsFkOff = /PRAGMA\s+foreign_keys\s*=\s*OFF/i.test(sql);
    if (needsFkOff) db.pragma("foreign_keys = OFF");
    db.transaction(() => {
      db.exec(sql.replace(/PRAGMA\s+foreign_keys\s*=\s*(ON|OFF)\s*;/gi, ""));
      db.pragma(`user_version = ${m.version}`);
    })();
    if (needsFkOff) db.pragma("foreign_keys = ON");
    done.push(m.version);
  }
  return done;
}

/** Tạo CSDL mới từ schema v12 rồi chạy migrations. reset = true thì xoá tệp cũ. */
export function initDb(file = dbPath(), reset = false): Db {
  if (reset) for (const s of ["", "-wal", "-shm"]) fs.rmSync(file + s, { force: true });
  const db = openDb(file);
  const hasTables = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='HOCVIEN'").get() as { n: number };
  if (hasTables.n === 0) db.exec(fs.readFileSync(SCHEMA_PATH, "utf8"));
  migrate(db);
  return db;
}

/** Thay kết nối dùng chung (cho test). */
export function setDb(db: Db | null): void {
  conn = db;
}
