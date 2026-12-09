import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { seedAll, demBang } from "../seed/seed_data.js";
import { giaiMaAes } from "../core/crypto.js";
import { taoDbTam } from "./helpers.js";

const t = taoDbTam("khung");
beforeAll(async () => {
  await seedAll(t.db, { vong: 1000 });
});
afterAll(() => t.don());

describe("Khung dự án (6.0)", () => {
  it("schema v12 đủ 41 bảng, WAL và khoá ngoại bật", () => {
    expect(demBang(t.db)).toBe(41);
    expect(t.db.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(t.db.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  it("seed 450 học viên trong 6 đại đội c1–c6, 4 bàn chấm, đợt KH2601", () => {
    const n = (sql: string) => (t.db.prepare(sql).get() as { n: number }).n;
    expect(n("SELECT COUNT(*) n FROM HOCVIEN")).toBe(450);
    const daiDoi = t.db.prepare("SELECT d.MaDVCapTren c, COUNT(*) n FROM HOCVIEN h JOIN DONVI d ON d.MaDV = h.MaDV GROUP BY 1 ORDER BY 1").all();
    expect(daiDoi.map((r) => (r as { c: string }).c)).toEqual(["c1", "c2", "c3", "c4", "c5", "c6"]);
    expect(n("SELECT COUNT(*) n FROM DONGTAC")).toBe(40);
    expect(n("SELECT COUNT(*) n FROM LOIDONGTAC")).toBe(140);
    expect(t.db.prepare("SELECT group_concat(MaBan) g FROM BANCHAM").get()).toEqual({ g: "BAN01,BAN02,BAN03,BAN04" });
    expect(n("SELECT COUNT(*) n FROM KEHOACH WHERE SoKH = 'KH2601'")).toBe(1);
  });

  it("ngày sinh được mã hoá AES-256-GCM và giải mã lại được", () => {
    const r = t.db.prepare("SELECT NgaySinhMaHoa FROM HOCVIEN LIMIT 1").get() as { NgaySinhMaHoa: string };
    expect(r.NgaySinhMaHoa).not.toMatch(/^\d{4}-/);
    expect(giaiMaAes(r.NgaySinhMaHoa)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("API sức khoẻ trả OK, API không tồn tại trả 404 đúng dạng lỗi", async () => {
    const app = createApp();
    expect((await request(app).get("/api/suc-khoe")).body.trangThai).toBe("OK");
    const r = await request(app).get("/api/khong-co");
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ maLoi: "KHONG_TIM_THAY", thongBao: "Không có API này" });
  });
});
