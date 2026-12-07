/**
 * Cấu hình dùng chung. Khoá bí mật nằm trong backend/.env (không commit), không nằm trong CSDL.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";

export const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const REPO_DIR = path.resolve(BACKEND_DIR, "..");
export const SCHEMA_PATH = path.join(REPO_DIR, "database", "schema_v12_sqlite.sql");
export const MIGRATIONS_DIR = path.join(REPO_DIR, "database", "migrations");
export const WEB_DIST_DIR = path.join(REPO_DIR, "frontend", "dist");
const ENV_FILE = path.join(BACKEND_DIR, ".env");

dotenv.config({ path: ENV_FILE, quiet: true });

const KEY_NAMES = ["HTTT_KHOA_PHIEN", "HTTT_KHOA_AES", "HTTT_KHOA_HMAC", "HTTT_MUOI_TOAN_VEN"] as const;

/** Lần chạy đầu: sinh khoá ngẫu nhiên và ghi vào backend/.env (đã có trong .gitignore). */
function ensureKeys(): void {
  const missing = KEY_NAMES.filter((k) => !process.env[k]);
  if (missing.length === 0) return;
  const lines: string[] = [];
  for (const k of missing) {
    const v = crypto.randomBytes(32).toString("hex");
    process.env[k] = v;
    lines.push(`${k}=${v}`);
  }
  if (process.env.VITEST) return; // test không ghi tệp
  const prefix = fs.existsSync(ENV_FILE) ? "\n" : "# Sinh tự động. Không commit tệp này.\n";
  fs.appendFileSync(ENV_FILE, prefix + lines.join("\n") + "\n", { mode: 0o600 });
}
ensureKeys();

const hex = (k: (typeof KEY_NAMES)[number]) => Buffer.from(process.env[k]!, "hex");

export const KHOA_PHIEN = hex("HTTT_KHOA_PHIEN");
export const KHOA_AES = hex("HTTT_KHOA_AES");
export const KHOA_HMAC = hex("HTTT_KHOA_HMAC");
export const MUOI_TOAN_VEN = process.env.HTTT_MUOI_TOAN_VEN!;

export const dbPath = (): string => process.env.HTTT_DB_PATH ?? path.join(BACKEND_DIR, "data", "httt.db");
export const cong = (): number => Number(process.env.CONG ?? 3000);

export type PhamVi = "thu-nghiem" | "day-du";
export const phamVi = (): PhamVi => (process.env.HTTT_PHAM_VI === "day-du" ? "day-du" : "thu-nghiem");

/** Phút sống của phiên trượt (đọc mỗi lần để test đổi được). */
export const phienPhut = (): number => Number(process.env.PHIEN_PHUT ?? 60);
export const PHIEN_TOI_DA_GIO = 8;

export const PBKDF2_VONG = 200_000;
export const SO_LAN_SAI_TOI_DA = 5;
export const KHOA_TAM_PHUT = 15;
