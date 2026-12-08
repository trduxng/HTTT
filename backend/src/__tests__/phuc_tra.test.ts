/** Test PR-10: phúc tra (bảng quyết định R0–R3, MB05, cập nhật KETQUA sau phúc tra, ẩn khi thu-nghiem). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { kiemChuoiThayDoi } from "../core/audit.js";
import { maKiemTraKetQua } from "../core/crypto.js";
import { seedAll } from "../seed/seed_data.js";
import { dangNhapMau, taoDbTam } from "./helpers.js";

const t = taoDbTam("phuctra");
const app = createApp();
const SOKH = "KH2502";

type HV = { MaHV: string; MaCB: string; SoPhieu: string };
let hv: HV[] = [];

const diemPhieu = (sp: string) =>
  t.db.prepare("SELECT MaDT, Diem FROM CT_PHIEUCHAM WHERE SoPhieu = ? ORDER BY MaDT").all(sp) as Array<{ MaDT: string; Diem: number }>;
const ketQua = (maHV: string) =>
  t.db.prepare("SELECT * FROM KETQUA WHERE SoKH = ? AND MaHV = ?").get(SOKH, maHV) as { DiemTB: number; MaXL: string; PhaiKTLai: string; TrangThaiDuyet: string; MaKiemTra: string };

beforeAll(async () => {
  await seedAll(t.db, { vong: 1000 });
  process.env.HTTT_PHAM_VI = "day-du";
  // Mở lại hạn phúc tra của đợt trước để thử luồng hợp lệ.
  t.db.prepare("UPDATE KEHOACH SET HanPhucTra = '2099-12-31' WHERE SoKH = ?").run(SOKH);
  hv = t.db
    .prepare("SELECT MaHV, MaCB, SoPhieu FROM PHIEUCHAM WHERE SoKH = ? AND TrangThai = 'Đã xác nhận' AND MaBan = 'BAN01' ORDER BY MaHV LIMIT 6")
    .all(SOKH) as HV[];
});
afterAll(() => {
  delete process.env.HTTT_PHAM_VI;
  t.don();
});

const nop = async (maHV: string, dongTac: Array<{ maDT: string; lyDo: string }>, xacNhanDonVi: string | undefined = "Đại uý Nguyễn Văn A") => {
  const a = await dangNhapMau(app, maHV);
  return a.post("/api/phuc-tra/don").send({ soKH: SOKH, xacNhanDonVi, dongTac });
};

describe("Phúc tra (PR-10)", () => {
  it("thu-nghiem: mọi đường dẫn /phuc-tra trả 404, MC-5 không có thông tin phúc tra", async () => {
    delete process.env.HTTT_PHAM_VI;
    try {
      const a = await dangNhapMau(app, "troly_qh");
      expect((await a.get("/api/phuc-tra/don")).status).toBe(404);
      const b = await dangNhapMau(app, hv[0]!.MaHV);
      expect((await b.post("/api/phuc-tra/don").send({})).status).toBe(404);
      const kq = (await b.get(`/api/ket-qua/cua-toi?soKH=${SOKH}`)).body;
      expect(kq.phucTra).toBeUndefined();
      expect(kq.ketQua.dongTac[0].coTheDeNghi).toBeUndefined();
    } finally {
      process.env.HTTT_PHAM_VI = "day-du";
    }
  });

  it("R4: đơn hợp lệ → Chờ phúc tra; MC-5 đánh dấu động tác đang phúc tra", async () => {
    const r = await nop(hv[0]!.MaHV, [{ maDT: "DT01", lyDo: "Giám khảo đứng khuất" }]);
    expect(r.status).toBe(201);
    expect(r.body.trangThai).toBe("Chờ phúc tra");
    expect(r.body.quyTac.every((q: { dat: boolean }) => q.dat)).toBe(true);
    const b = await dangNhapMau(app, hv[0]!.MaHV);
    const kq = (await b.get(`/api/ket-qua/cua-toi?soKH=${SOKH}`)).body;
    expect(kq.phucTra.conHan).toBe(true);
    const dt1 = kq.ketQua.dongTac.find((d: { maDT: string }) => d.maDT === "DT01");
    expect(dt1.phucTra).toBe("Chờ phúc tra");
    expect(dt1.coTheDeNghi).toBe(false);
    expect(kq.ketQua.dongTac.find((d: { maDT: string }) => d.maDT === "DT02").coTheDeNghi).toBe(true);
  });

  it("R3: phúc tra lại động tác đã có đơn → Không xem xét, lý do đã phúc tra", async () => {
    const r = await nop(hv[0]!.MaHV, [{ maDT: "DT01", lyDo: "Nộp lại" }]);
    expect(r.body.trangThai).toBe("Không xem xét");
    expect(r.body.lyDo).toMatch(/đã phúc tra/);
  });

  it("R1: nộp quá hạn → Không xem xét, lý do quá hạn", async () => {
    t.db.prepare("UPDATE KEHOACH SET HanPhucTra = '2026-05-26' WHERE SoKH = ?").run(SOKH);
    try {
      const r = await nop(hv[1]!.MaHV, [{ maDT: "DT02", lyDo: "Chấm sai" }]);
      expect(r.body.trangThai).toBe("Không xem xét");
      expect(r.body.lyDo).toMatch(/quá hạn/);
    } finally {
      t.db.prepare("UPDATE KEHOACH SET HanPhucTra = '2099-12-31' WHERE SoKH = ?").run(SOKH);
    }
  });

  it("R2: đợt chưa có kết quả đã duyệt → Không xem xét, không thuộc nội dung", async () => {
    const a = await dangNhapMau(app, hv[2]!.MaHV);
    const r = await a.post("/api/phuc-tra/don").send({ soKH: "KH2601", xacNhanDonVi: "Có", dongTac: [{ maDT: "DT03", lyDo: "x" }] });
    expect(r.status).toBe(201);
    expect(r.body.trangThai).toBe("Không xem xét");
    expect(r.body.quyTac.find((q: { ma: string }) => q.ma === "R2").dat).toBe(false);
  });

  it("R0: thiếu xác nhận đơn vị → Không xem xét; trợ lý xét lại khi có xác nhận → Chờ phúc tra", async () => {
    const r = await nop(hv[3]!.MaHV, [{ maDT: "DT04", lyDo: "x" }], "");
    expect(r.body.trangThai).toBe("Không xem xét");
    expect(r.body.lyDo).toMatch(/xác nhận/);
    const a = await dangNhapMau(app, "troly_qh");
    const x = await a.post(`/api/phuc-tra/don/${r.body.soDon}/xet`).send({ xacNhanDonVi: "Thượng uý Lê Văn B" });
    expect(x.status).toBe(200);
    expect(x.body.trangThai).toBe("Chờ phúc tra");
  });

  it("dữ liệu sai: không có động tác, thiếu lý do, động tác lạ → 400", async () => {
    expect((await nop(hv[4]!.MaHV, [])).status).toBe(400);
    expect((await nop(hv[4]!.MaHV, [{ maDT: "DT01", lyDo: " " }])).status).toBe(400);
    expect((await nop(hv[4]!.MaHV, [{ maDT: "DT99", lyDo: "x" }])).status).toBe(400);
  });

  it("phân quyền: cán bộ không nộp được; học viên không xét được, chỉ thấy đơn của mình", async () => {
    const tl = await dangNhapMau(app, "troly_qh");
    expect((await tl.post("/api/phuc-tra/don").send({ soKH: SOKH, dongTac: [{ maDT: "DT01", lyDo: "x" }] })).status).toBe(403);
    const b = await dangNhapMau(app, hv[1]!.MaHV);
    const ds = (await b.get("/api/phuc-tra/don")).body as Array<{ maHV: string; soDon: string }>;
    expect(ds.length).toBeGreaterThan(0);
    expect(ds.every((d) => d.maHV === hv[1]!.MaHV)).toBe(true);
    const cuaNguoiKhac = (t.db.prepare("SELECT SoDon FROM DONPHUCTRA WHERE MaHV = ?").get(hv[0]!.MaHV) as { SoDon: string }).SoDon;
    expect((await b.get(`/api/phuc-tra/don/${cuaNguoiKhac}`)).status).toBe(404);
    expect((await b.post(`/api/phuc-tra/don/${cuaNguoiKhac}/xet`).send({})).status).toBe(403);
    const bgd = await dangNhapMau(app, "bgd");
    expect((await bgd.get("/api/phuc-tra/don")).status).toBe(403);
  });

  it("MB05: giám khảo phúc tra trùng người chấm lần 1 → 409; điểm vượt tối đa → 400", async () => {
    const soDon = (t.db.prepare("SELECT SoDon FROM DONPHUCTRA WHERE MaHV = ? AND TrangThai = 'Chờ phúc tra'").get(hv[0]!.MaHV) as { SoDon: string }).SoDon;
    const a = await dangNhapMau(app, "troly_qh");
    const gk = (await a.get(`/api/phuc-tra/don/${soDon}/giam-khao`)).body as Array<{ maCB: string }>;
    expect(gk.some((g) => g.maCB === hv[0]!.MaCB)).toBe(false);
    const trung = await a.post(`/api/phuc-tra/don/${soDon}/phieu-tra-loi`).send({ maCBPhucTra: hv[0]!.MaCB, diemMoi: [{ maDT: "DT01", diem: 9 }] });
    expect(trung.status).toBe(409);
    expect(trung.body.maLoi).toBe("TRUNG_GIAM_KHAO");
    expect((await a.post(`/api/phuc-tra/don/${soDon}/phieu-tra-loi`).send({ maCBPhucTra: "CB105", diemMoi: [{ maDT: "DT01", diem: 11 }] })).status).toBe(400);
  });

  it("MB05 Điều chỉnh: KETQUA đã duyệt được cập nhật, MaKiemTra mới khớp, phiếu chấm gốc không đổi, chuỗi nhật ký hợp lệ", async () => {
    const h = hv[0]!;
    const soDon = (t.db.prepare("SELECT SoDon FROM DONPHUCTRA WHERE MaHV = ? AND TrangThai = 'Chờ phúc tra'").get(h.MaHV) as { SoDon: string }).SoDon;
    const goc = diemPhieu(h.SoPhieu);
    const cu = goc.find((d) => d.MaDT === "DT01")!.Diem;
    const moi = cu >= 9 ? cu - 2 : cu + 1;
    const a = await dangNhapMau(app, "troly_qh");
    const r = await a.post(`/api/phuc-tra/don/${soDon}/phieu-tra-loi`).send({ maCBPhucTra: "CB105", diemMoi: [{ maDT: "DT01", diem: moi }] });
    expect(r.status).toBe(201);
    expect(r.body.ketLuan).toBe("Điều chỉnh");

    const tong = goc.reduce((s, d) => s + (d.MaDT === "DT01" ? moi : d.Diem), 0);
    const kq = ketQua(h.MaHV);
    expect(kq.DiemTB).toBe(Math.round((tong / 7 + Number.EPSILON) * 100) / 100);
    expect(kq.TrangThaiDuyet).toBe("Đã duyệt");
    expect(kq.MaKiemTra).toBe(maKiemTraKetQua(SOKH, h.MaHV, kq.DiemTB, kq.MaXL, kq.PhaiKTLai, "Đã duyệt"));
    expect(diemPhieu(h.SoPhieu)).toEqual(goc);
    expect((t.db.prepare("SELECT TrangThai FROM DONPHUCTRA WHERE SoDon = ?").get(soDon) as { TrangThai: string }).TrangThai).toBe("Đã xử lý");
    expect(kiemChuoiThayDoi(t.db).hopLe).toBe(true);

    // Học viên thấy điểm sau phúc tra; lập phiếu lần hai → 409.
    const b = await dangNhapMau(app, h.MaHV);
    const dt1 = (await b.get(`/api/ket-qua/cua-toi?soKH=${SOKH}`)).body.ketQua.dongTac.find((d: { maDT: string }) => d.maDT === "DT01");
    expect(dt1.diemSauPhucTra).toBe(moi);
    expect(dt1.phucTra).toBe("Điều chỉnh");
    expect((await a.post(`/api/phuc-tra/don/${soDon}/phieu-tra-loi`).send({ maCBPhucTra: "CB105", diemMoi: [{ maDT: "DT01", diem: moi }] })).status).toBe(409);
    const html = await b.get(`/api/phuc-tra/don/${soDon}/in`);
    expect(html.status).toBe(200);
    expect(html.text).toContain("PHIẾU TRẢ LỜI PHÚC TRA");
  });

  it("MB05 Giữ nguyên: KETQUA không đổi", async () => {
    const h = hv[3]!;
    const soDon = (t.db.prepare("SELECT SoDon FROM DONPHUCTRA WHERE MaHV = ? AND TrangThai = 'Chờ phúc tra'").get(h.MaHV) as { SoDon: string }).SoDon;
    const truoc = ketQua(h.MaHV);
    const cu = diemPhieu(h.SoPhieu).find((d) => d.MaDT === "DT04")!.Diem;
    const a = await dangNhapMau(app, "troly_qh");
    const r = await a.post(`/api/phuc-tra/don/${soDon}/phieu-tra-loi`).send({ maCBPhucTra: "CB106", diemMoi: [{ maDT: "DT04", diem: cu }] });
    expect(r.body.ketLuan).toBe("Giữ nguyên");
    expect(ketQua(h.MaHV)).toEqual(truoc);
  });

  it("MB05 cho đơn Không xem xét: kết luận chung, không có điểm", async () => {
    const soDon = (t.db.prepare("SELECT SoDon FROM DONPHUCTRA WHERE MaHV = ? AND TrangThai = 'Không xem xét'").get(hv[1]!.MaHV) as { SoDon: string }).SoDon;
    const a = await dangNhapMau(app, "troly_qh");
    const r = await a.post(`/api/phuc-tra/don/${soDon}/phieu-tra-loi`).send({});
    expect(r.status).toBe(201);
    expect(r.body.ketLuan).toBe("Không xem xét");
  });

  it("TH1 vẫn giữ: sửa KETQUA đã duyệt bằng SQL thô (không qua phiếu trả lời) bị trigger chặn", () => {
    expect(() => t.db.prepare("UPDATE KETQUA SET DiemTB = 10 WHERE SoKH = ? AND MaHV = ?").run(SOKH, hv[5]!.MaHV)).toThrow(/TH1/);
  });
});
