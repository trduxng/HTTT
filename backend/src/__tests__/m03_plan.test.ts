/** Test PR-02: MC-1 Đợt kiểm tra (6A.4). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { kiemChuoiThayDoi } from "../core/audit.js";
import { seedAll } from "../seed/seed_data.js";
import { dangNhapMau, taoDbTam } from "./helpers.js";

const t = taoDbTam("m03");
const app = createApp();
beforeAll(async () => {
  await seedAll(t.db, { vong: 1000 });
});
afterAll(() => t.don());

const DOT = { soKH: "KH2602", namHoc: "2026-2027", dotKT: 2, tuNgay: "2027-04-12", denNgay: "2027-04-13", hanPhucTra: "2027-04-20" };

describe("MC-1 Đợt kiểm tra", () => {
  it("trợ lý tạo đợt mới, gán bãi cho bàn; ghi NHATKY_THAYDOI có MaBamChuoi hợp lệ", async () => {
    const a = await dangNhapMau(app, "troly_qh");
    const r = await a.post("/api/dot-kiem-tra").send({ ...DOT, dsBan: [{ maBan: "BAN03", maBai: "BAI01" }] });
    expect(r.status).toBe(201);
    expect(r.body.soKH).toBe("KH2602");
    expect(r.body.dsBan.find((b: { maBan: string }) => b.maBan === "BAN03").maBai).toBe("BAI01");
    const nk = t.db.prepare("SELECT TenBang, KhoaBanGhi FROM NHATKY_THAYDOI ORDER BY MaTD").all();
    expect(nk).toEqual(expect.arrayContaining([{ TenBang: "KEHOACH", KhoaBanGhi: "KH2602" }, { TenBang: "BANCHAM", KhoaBanGhi: "BAN03" }]));
    expect(kiemChuoiThayDoi(t.db).hopLe).toBe(true);
  });

  it("trùng năm học + đợt → 409 TRUNG_DOT", async () => {
    const a = await dangNhapMau(app, "troly_qh");
    const r = await a.post("/api/dot-kiem-tra").send({ ...DOT, soKH: "KH2699" });
    expect(r.status).toBe(409);
    expect(r.body.maLoi).toBe("TRUNG_DOT");
  });

  it("hạn phúc tra trước ngày kết thúc → 400", async () => {
    const a = await dangNhapMau(app, "troly_qh");
    const r = await a.post("/api/dot-kiem-tra").send({ ...DOT, soKH: "KH2603", dotKT: 3, hanPhucTra: "2027-04-12" });
    expect(r.status).toBe(400);
    expect(r.body.thongBao).toMatch(/Hạn phúc tra/);
  });

  it("chỉ huy POST → 403; Khoa QSC xem được danh sách nhưng không tạo được", async () => {
    expect((await (await dangNhapMau(app, "chihuy_c3")).post("/api/dot-kiem-tra").send({ ...DOT, soKH: "KH2604", dotKT: 4 })).status).toBe(403);
    const gk = await dangNhapMau(app, "giamkhao01");
    expect((await gk.get("/api/dot-kiem-tra")).status).toBe(200);
    expect((await gk.post("/api/dot-kiem-tra").send({ ...DOT, soKH: "KH2604", dotKT: 4 })).status).toBe(403);
  });

  it("sửa đợt đã có phiếu chấm → 409; sửa đợt chưa có phiếu ghi từng trường đổi", async () => {
    const a = await dangNhapMau(app, "troly_qh");
    const r1 = await a.patch("/api/dot-kiem-tra/KH2601").send({ ...DOT, soKH: "KH2601", namHoc: "2026-2027", dotKT: 1 });
    expect(r1.status).toBe(409);
    expect(r1.body.maLoi).toBe("DA_CO_PHIEU");
    const truoc = (t.db.prepare("SELECT COUNT(*) n FROM NHATKY_THAYDOI").get() as { n: number }).n;
    const r2 = await a.patch("/api/dot-kiem-tra/KH2602").send({ ...DOT, hanPhucTra: "2027-04-22" });
    expect(r2.status).toBe(200);
    expect(r2.body.hanPhucTra).toBe("2027-04-22");
    const moi = t.db.prepare("SELECT TenTruong, GiaTriCu, GiaTriMoi FROM NHATKY_THAYDOI WHERE MaTD > ? ORDER BY MaTD").all(0).slice(truoc);
    expect(moi).toEqual([{ TenTruong: "HanPhucTra", GiaTriCu: "2027-04-20", GiaTriMoi: "2027-04-22" }]);
    expect(kiemChuoiThayDoi(t.db).hopLe).toBe(true);
  });

  it("in MB01 trả trang HTML có số kế hoạch và bàn chấm", async () => {
    const a = await dangNhapMau(app, "troly_qh");
    const r = await a.get("/api/dot-kiem-tra/KH2601/in");
    expect(r.status).toBe(200);
    expect(r.headers["content-type"]).toMatch(/html/);
    expect(r.text).toMatch(/KH2601/);
    expect(r.text).toMatch(/BAN01/);
  });
});
