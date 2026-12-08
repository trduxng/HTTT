/** Test PR-06: MC-3 Giám sát bàn chấm (GET /api/giam-sat). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { seedAll } from "../seed/seed_data.js";
import { dangNhapMau, taoDbTam } from "./helpers.js";

const t = taoDbTam("giamsat");
const app = createApp();
beforeAll(async () => {
  await seedAll(t.db, { vong: 1000 });
});
afterAll(() => t.don());

describe("Giám sát bàn chấm", () => {
  it("chỉ trợ lý và quản trị gọi được", async () => {
    for (const ten of ["troly_qh", "quantri"]) {
      const a = await dangNhapMau(app, ten);
      expect((await a.get("/api/giam-sat?soKH=KH2601")).status).toBe(200);
    }
    for (const ten of ["chihuy_c1", "bgd", "giamkhao01", "totruong01", "HV0001"]) {
      const a = await dangNhapMau(app, ten);
      const r = await a.get("/api/giam-sat?soKH=KH2601");
      expect(r.status, ten).toBe(403);
      expect(r.body.maLoi).toBe("KHONG_CO_QUYEN");
    }
  });

  it("4 bàn, trạng thái và số chờ đồng bộ đúng dữ liệu mẫu", async () => {
    const a = await dangNhapMau(app, "troly_qh");
    const b = (await a.get("/api/giam-sat?soKH=KH2601")).body;
    expect(b.tomTat).toMatchObject({ tongBan: 4, trucTuyen: 3, matKetNoi: 1, choDongBo: 7, xungDot: 0 });
    const ban04 = b.ban.find((x: { maBan: string }) => x.maBan === "BAN04");
    expect(ban04).toMatchObject({ trangThai: "Mất kết nối", soChoDongBo: 6 });
    expect(b.nhatKy[0].thoiDiem >= b.nhatKy[b.nhatKy.length - 1].thoiDiem).toBe(true);
    expect(b.coTheXuLyXungDot).toBe(false);
  });

  it("tiến độ c1 = phiếu lần 1 đã xác nhận / số dự kiểm tra", async () => {
    const a = await dangNhapMau(app, "troly_qh");
    const b = (await a.get("/api/giam-sat?soKH=KH2601")).body;
    expect(b.tienDoDaiDoi).toHaveLength(6);
    const c1 = b.tienDoDaiDoi.find((x: { maDV: string }) => x.maDV === "c1");
    const mong = t.db
      .prepare(
        `SELECT (SELECT COUNT(DISTINCT pc.MaHV) FROM PHIEUCHAM pc JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV JOIN DONVI dv ON dv.MaDV = hv.MaDV
                  WHERE pc.SoKH = 'KH2601' AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận' AND dv.MaDVCapTren = 'c1') AS daCham,
                (SELECT COUNT(*) FROM CT_DSDUKIEMTRA ct JOIN DSDUKIEMTRA ds ON ds.SoDS = ct.SoDS
                  WHERE ds.SoKH = 'KH2601' AND ds.MaDV = 'c1' AND ct.TrangThai = 'Dự kiểm tra') AS duKiemTra`,
      )
      .get() as { daCham: number; duKiemTra: number };
    expect(c1.daCham).toBe(mong.daCham);
    expect(c1.duKiemTra).toBe(mong.duKiemTra);
    expect(c1.daCham).toBe(c1.duKiemTra);
    const c6 = b.tienDoDaiDoi.find((x: { maDV: string }) => x.maDV === "c6");
    expect(c6).toMatchObject({ duKiemTra: 0, daCham: 0 });
  });

  it("hai phiếu cùng học viên, cùng lần hiện trong bảng xung đột", async () => {
    const p = t.db.prepare("SELECT * FROM PHIEUCHAM WHERE SoKH = 'KH2601' AND MaBan = 'BAN03' LIMIT 1").get() as Record<string, unknown>;
    t.db.prepare(
      `INSERT INTO PHIEUCHAM (SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai, MaBan, DaDongBo)
       VALUES ('PC-TRUNG', ?, ?, ?, ?, ?, ?, 'Chưa xác nhận', 'BAN04', 1)`,
    ).run(p.SoKH, p.MaHV, p.LanKT, p.MaCB, p.MaBai, p.NgayCham);
    const a = await dangNhapMau(app, "troly_qh");
    const b = (await a.get("/api/giam-sat?soKH=KH2601")).body;
    expect(b.tomTat.xungDot).toBe(2);
    expect(b.xungDot.map((x: { soPhieu: string }) => x.soPhieu)).toContain("PC-TRUNG");
    expect(new Set(b.xungDot.map((x: { maHV: string }) => x.maHV))).toEqual(new Set([p.MaHV]));
    t.db.prepare("DELETE FROM PHIEUCHAM WHERE SoPhieu = 'PC-TRUNG'").run();
  });
});
