/** Test PR-07: MC-4 Kết quả đợt (tính ĐTB, xếp loại, duyệt, in MB03) và migration 017. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { seedAll } from "../seed/seed_data.js";
import { lamTron2, timXepLoai } from "../server_modules/m05_result_appeal/service.js";
import { dangNhapMau, taoDbTam } from "./helpers.js";

const t = taoDbTam("ketqua");
const app = createApp();
const SOKH = "KH2601";

beforeAll(async () => {
  await seedAll(t.db, { vong: 1000 });
  // Đợt đang chấm: giả lập các bàn đã gửi hết lô (BAN03, BAN04 còn chờ trong dữ liệu mẫu).
  t.db.prepare("INSERT INTO NHATKY_BAN (MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo) VALUES ('BAN03', '2026-12-07 17:00:00', 'Trực tuyến', 0), ('BAN04', '2026-12-07 17:00:00', 'Trực tuyến', 0)").run();
});
afterAll(() => t.don());

/** Đặt 7 điểm của phiếu đã xác nhận của một học viên bằng SQL thô (tạm bỏ trigger khoá phiếu). */
function datDiem(maHV: string, diem: number[]) {
  const sp = (t.db.prepare("SELECT SoPhieu FROM PHIEUCHAM WHERE SoKH = ? AND MaHV = ? AND TrangThai = 'Đã xác nhận'").get(SOKH, maHV) as { SoPhieu: string }).SoPhieu;
  const trg = t.db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'CT_PHIEUCHAM'").all() as Array<{ name: string; sql: string }>;
  for (const x of trg) t.db.exec(`DROP TRIGGER ${x.name}`);
  const dt = t.db.prepare("SELECT MaDT FROM DONGTAC ORDER BY ThuTu").all() as Array<{ MaDT: string }>;
  dt.forEach((d, i) => t.db.prepare("UPDATE CT_PHIEUCHAM SET Diem = ? WHERE SoPhieu = ? AND MaDT = ?").run(diem[i], sp, d.MaDT));
  for (const x of trg) t.db.exec(x.sql);
}
const hvDaCham = () => (t.db.prepare("SELECT MaHV FROM PHIEUCHAM WHERE SoKH = ? AND TrangThai = 'Đã xác nhận' ORDER BY MaHV LIMIT 2").all(SOKH) as Array<{ MaHV: string }>).map((r) => r.MaHV);

describe("Kết quả đợt (MC-4)", () => {
  it("xếp loại theo biên: 8,50 → Giỏi, 4,99 → Không đạt, 10 → Giỏi", () => {
    const xl = t.db.prepare("SELECT MaXL, DiemTu, DiemDen FROM XEPLOAI").all() as Array<{ MaXL: string; DiemTu: number; DiemDen: number }>;
    expect(timXepLoai(xl, 8.5)).toBe("XL01");
    expect(timXepLoai(xl, 8.49)).toBe("XL02");
    expect(timXepLoai(xl, 4.99)).toBe("XL04");
    expect(timXepLoai(xl, 5)).toBe("XL03");
    expect(timXepLoai(xl, 10)).toBe("XL01");
    expect(lamTron2(59.5 / 7)).toBe(8.5);
  });

  it("Ban Giám đốc gọi tính → 403", async () => {
    const a = await dangNhapMau(app, "bgd");
    expect((await a.post("/api/ket-qua/tinh").send({ soKH: SOKH })).status).toBe(403);
  });

  it("còn phiếu xung đột → 409", async () => {
    const p = t.db.prepare("SELECT * FROM PHIEUCHAM WHERE SoKH = ? AND TrangThai = 'Đã xác nhận' LIMIT 1").get(SOKH) as Record<string, unknown>;
    t.db.prepare(
      "INSERT INTO PHIEUCHAM (SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai, MaBan) VALUES ('PC-TRUNG', ?, ?, ?, ?, ?, ?, 'Chưa xác nhận', 'BAN04')",
    ).run(p.SoKH, p.MaHV, p.LanKT, p.MaCB, p.MaBai, p.NgayCham);
    const a = await dangNhapMau(app, "troly_qh");
    const r = await a.post("/api/ket-qua/tinh").send({ soKH: SOKH });
    expect(r.status).toBe(409);
    expect(r.body.maLoi).toBe("CON_XUNG_DOT");
    t.db.prepare("DELETE FROM PHIEUCHAM WHERE SoPhieu = 'PC-TRUNG'").run();
  });

  it("tính: ĐTB 2 chữ số, biên 8,50 Giỏi và 4,99 Không đạt, MaKiemTra, Chờ duyệt", async () => {
    const [a1, a2] = hvDaCham();
    datDiem(a1!, [8.5, 8.5, 8.5, 8.5, 8.5, 8.5, 8.5]); // 8,50
    datDiem(a2!, [5, 5, 5, 5, 5, 5, 4.93]); // 34,93 / 7 = 4,99
    const a = await dangNhapMau(app, "troly_qh");
    const r = await a.post("/api/ket-qua/tinh").send({ soKH: SOKH });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.soKetQua).toBe(160);
    const kq = (ma: string) => t.db.prepare("SELECT DiemTB, MaXL, PhaiKTLai, TrangThaiDuyet, MaKiemTra FROM KETQUA WHERE SoKH = ? AND MaHV = ?").get(SOKH, ma) as Record<string, unknown>;
    expect(kq(a1!)).toMatchObject({ DiemTB: 8.5, MaXL: "XL01", PhaiKTLai: "K", TrangThaiDuyet: "Chờ duyệt" });
    expect(kq(a2!)).toMatchObject({ DiemTB: 4.99, MaXL: "XL04", PhaiKTLai: "C" });
    expect(String(kq(a1!).MaKiemTra)).toMatch(/^[0-9a-f]{64}$/);
    const tt = (await a.get(`/api/ket-qua/tom-tat?soKH=${SOKH}`)).body;
    expect(tt.buoc).toBe("duyet");
    const ds = (await a.get(`/api/ket-qua?soKH=${SOKH}&q=${a1}`)).body;
    expect(ds).toHaveLength(1);
    expect(ds[0].diem).toEqual([8.5, 8.5, 8.5, 8.5, 8.5, 8.5, 8.5]);
  });

  it("chỉ huy c3 không thấy dòng c1, kể cả khi lọc maDV=c1", async () => {
    const a = await dangNhapMau(app, "chihuy_c3");
    const ds = (await a.get(`/api/ket-qua?soKH=${SOKH}`)).body as Array<{ maDV: string }>;
    expect(ds.length).toBeGreaterThan(0);
    expect(ds.every((r) => r.maDV.startsWith("c3"))).toBe(true);
    expect((await a.get(`/api/ket-qua?soKH=${SOKH}&maDV=c1`)).body).toHaveLength(0);
    const hvC1 = t.db.prepare("SELECT hv.MaHV FROM HOCVIEN hv JOIN DONVI d ON d.MaDV = hv.MaDV WHERE d.MaDVCapTren = 'c1' LIMIT 1").get() as { MaHV: string };
    expect((await a.get(`/api/ket-qua/${SOKH}/${hvC1.MaHV}/phieu`)).status).toBe(404);
    const html = (await a.get(`/api/ket-qua/${SOKH}/in`)).text;
    expect(html).toContain("MB03");
    expect(html).not.toContain(hvC1.MaHV);
  });

  it("duyệt, rồi tính lại → 409; TH1: UPDATE KETQUA đã duyệt bị trigger chặn", async () => {
    const a = await dangNhapMau(app, "troly_qh");
    const d = await a.post("/api/ket-qua/duyet").send({ soKH: SOKH });
    expect(d.status).toBe(200);
    expect(d.body.soDaDuyet).toBe(160);
    const r = await a.post("/api/ket-qua/tinh").send({ soKH: SOKH });
    expect(r.status).toBe(409);
    expect(r.body.maLoi).toBe("DA_DUYET");
    expect((await a.get(`/api/ket-qua/tom-tat?soKH=${SOKH}`)).body.buoc).toBe("in");
    const [a1] = hvDaCham();
    expect(() => t.db.prepare("UPDATE KETQUA SET DiemTB = 10 WHERE SoKH = ? AND MaHV = ?").run(SOKH, a1)).toThrow(/TH1/);
    expect(() => t.db.prepare("DELETE FROM KETQUA WHERE SoKH = ? AND MaHV = ?").run(SOKH, a1)).toThrow(/đã duyệt/);
  });

  it("017: có phiếu trả lời Điều chỉnh nhưng đơn chưa Đã xử lý vẫn bị chặn; Đã xử lý thì sửa được", () => {
    const [a1] = hvDaCham();
    t.db.prepare("INSERT INTO DONPHUCTRA (SoDon, SoKH, MaHV, NgayNop, XacNhanDonVi, TrangThai) VALUES ('DPT-T1', ?, ?, '2026-12-09', 'c', 'Chờ phúc tra')").run(SOKH, a1);
    t.db.prepare("INSERT INTO PHIEUTRALOI (SoPTL, SoDon, NgayLap, KetLuan) VALUES ('PTL-T1', 'DPT-T1', '2026-12-10', 'Điều chỉnh')").run();
    expect(() => t.db.prepare("UPDATE KETQUA SET DiemTB = 9 WHERE SoKH = ? AND MaHV = ?").run(SOKH, a1)).toThrow(/TH1/);
    t.db.prepare("UPDATE DONPHUCTRA SET TrangThai = 'Đã xử lý' WHERE SoDon = 'DPT-T1'").run();
    expect(t.db.prepare("UPDATE KETQUA SET DiemTB = 9 WHERE SoKH = ? AND MaHV = ?").run(SOKH, a1).changes).toBe(1);
  });

  it("017: NHATKY_TRUYCAP không sửa được", () => {
    expect(() => t.db.prepare("UPDATE NHATKY_TRUYCAP SET KetQua = 'Thành công'").run()).toThrow(/không được sửa/);
  });
});
