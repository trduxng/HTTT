/** Tạo CSDL tạm cho từng tệp test. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { initDb, setDb, type Db } from "../core/db.js";

export function taoDbTam(ten: string): { db: Db; file: string; don: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `httt-${ten}-`));
  const file = path.join(dir, "test.db");
  const db = initDb(file, true);
  setDb(db);
  return {
    db,
    file,
    don: () => {
      setDb(null);
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

import request from "supertest";
import type { Express } from "express";

import { datLaiGioiHan } from "../server_modules/m01_auth/router.js";
import { MAT_KHAU_MAU } from "../seed/tai_khoan.js";

const MK: Record<string, string> = {
  troly_qh: MAT_KHAU_MAU.troLy, truongphong_dt: MAT_KHAU_MAU.troLy, quantri: MAT_KHAU_MAU.quanTri, bgd: MAT_KHAU_MAU.bgd,
};
/** Đăng nhập tài khoản mẫu, trả agent giữ cookie. */
export async function dangNhapMau(app: Express, ten: string) {
  datLaiGioiHan();
  const mk = MK[ten] ?? (ten.startsWith("chihuy") ? MAT_KHAU_MAU.chiHuy : ten.startsWith("giamkhao") ? MAT_KHAU_MAU.giamKhao : ten.startsWith("totruong") ? MAT_KHAU_MAU.toTruong : MAT_KHAU_MAU.hocVien);
  const agent = request.agent(app);
  const r = await agent.post("/api/auth/login").send({ tenDangNhap: ten, matKhau: mk });
  if (r.status !== 200) throw new Error(`Đăng nhập ${ten} lỗi ${r.status}`);
  return agent;
}
