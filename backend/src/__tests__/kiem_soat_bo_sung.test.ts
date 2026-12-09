/**
 * Kiểm soát bổ sung sau khi ghép main:
 *  - Migration 017: KETQUA đã duyệt chỉ sửa được khi đơn phúc tra "Đã xử lý" có phiếu trả lời "Điều chỉnh";
 *    NHATKY_TRUYCAP không sửa được.
 *  - Migration 018: lô đồng bộ và tín hiệu bàn phải có chữ ký HMAC của bàn (khoá nhận qua gói danh mục).
 *  - MC-1: đợt đã có phiếu chấm chỉ được sửa hạn phúc tra.
 *  - MC-4: còn phiếu chờ bàn gửi về thì chưa tính điểm (CHO_DONG_BO).
 *  - Phúc tra: đơn thứ hai giữ điểm đã điều chỉnh của đơn thứ nhất.
 */
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { ghiThayDoi, todayIso } from "../core/audit.js";
import { sha256 } from "../core/crypto.js";
import type { Db } from "../core/db.js";
import { canonicalJson } from "../desk_modules/canonical.js";
import { kyHex, layKhoaKy, noiDungTinHieu } from "../desk_modules/chu_ky.js";
import { seedDanhMuc } from "../seed/danh_muc.js";
import { seedPhieuMau } from "../seed/phieu_mau.js";
import { seedTaiKhoan } from "../seed/tai_khoan.js";
import { datLaiGioiHan } from "../server_modules/m01_auth/router.js";
import { demChoDongBo } from "../server_modules/m05_result_appeal/service.js";
import { duLieuGiamSat } from "../server_modules/m07_dss_isr/giam_sat.js";
import { taoDbTam } from "./helpers.js";

const app = createApp();
const DOT_HIEN_TAI = "KH2601";
let db: Db;
let don: () => void;

async function dangNhap(tenDangNhap: string, matKhau: string) {
  datLaiGioiHan();
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ tenDangNhap, matKhau });
  expect(res.status).toBe(200);
  return agent;
}

beforeAll(async () => {
  const tam = taoDbTam("kiem-soat-bo-sung");
  db = tam.db;
  don = tam.don;
  seedDanhMuc(db);
  await seedTaiKhoan(db, { vong: 1000, hocVien: true });
  seedPhieuMau(db);
});
afterAll(() => {
  delete process.env.HTTT_PHAM_VI;
  don();
});

describe("Migration 017", () => {
  it("NHATKY_TRUYCAP không sửa được bằng SQL", () => {
    db.prepare("INSERT INTO NHATKY_TRUYCAP (MaND, ThoiDiem, MayTram, HanhDong, KetQua) VALUES (NULL, '2026-12-08 08:00:00', 'test', 'DANG_NHAP', 'Thất bại')").run();
    expect(() => db.prepare("UPDATE NHATKY_TRUYCAP SET KetQua = 'Thành công'").run()).toThrow(/không được sửa/);
  });

  it("KETQUA đã duyệt: có phiếu trả lời Điều chỉnh nhưng đơn chưa Đã xử lý vẫn bị chặn", () => {
    const kq = db.prepare("SELECT SoKH, MaHV FROM KETQUA WHERE TrangThaiDuyet = 'Đã duyệt' ORDER BY MaHV DESC LIMIT 1").get() as { SoKH: string; MaHV: string };
    db.prepare("INSERT INTO DONPHUCTRA (SoDon, SoKH, MaHV, NgayNop, XacNhanDonVi, TrangThai) VALUES ('DPT-017', ?, ?, '2026-05-20', 'Có', 'Chờ phúc tra')").run(kq.SoKH, kq.MaHV);
    db.prepare("INSERT INTO PHIEUTRALOI (SoPTL, SoDon, NgayLap, KetLuan) VALUES ('PTL-017', 'DPT-017', '2026-05-21', 'Điều chỉnh')").run();
    const sua = () => db.prepare("UPDATE KETQUA SET DiemTB = 9.99 WHERE SoKH = ? AND MaHV = ?").run(kq.SoKH, kq.MaHV);
    expect(sua).toThrow(/TH1/);
    db.prepare("UPDATE DONPHUCTRA SET TrangThai = 'Đã xử lý' WHERE SoDon = 'DPT-017'").run();
    expect(sua).not.toThrow();
  });
});

describe("Migration 018: chữ ký bàn chấm", () => {
  const lo = () => {
    const payload = { maLo: `LO-BAN01-${Date.now()}`, maBan: "BAN01", soKH: DOT_HIEN_TAI, guiLuc: new Date().toISOString(), phieu: [] as unknown[] };
    return { ...payload, maBam: sha256(canonicalJson(payload)) };
  };

  it("gói danh mục mang khoá ký 64 ký tự hex, xuất lại vẫn giữ khoá cũ", async () => {
    const tl = await dangNhap("troly", "12345678");
    const g1 = await tl.get(`/api/desk/package/BAN01?soKH=${DOT_HIEN_TAI}`);
    expect(g1.status).toBe(200);
    expect(g1.body.khoaKy).toMatch(/^[0-9a-f]{64}$/);
    const g2 = await tl.get(`/api/desk/package/BAN01?soKH=${DOT_HIEN_TAI}`);
    expect(g2.body.khoaKy).toBe(g1.body.khoaKy);
  });

  it("lô không ký hoặc ký sai → 401; ký đúng thì qua", async () => {
    const l = lo();
    expect((await request(app).post("/api/sync/batch").send(l)).status).toBe(401);
    const sai = await request(app).post("/api/sync/batch").send({ ...l, chuKy: kyHex("ab".repeat(32), l.maBam) });
    expect(sai.status).toBe(401);
    expect(sai.body.maLoi).toBe("SAI_CHU_KY");
    const dung = await request(app).post("/api/sync/batch").send({ ...l, chuKy: kyHex(layKhoaKy(db, "BAN01")!, l.maBam) });
    expect(dung.status).toBe(200);
  });

  it("bàn chưa được xuất gói (chưa có khoá) → 401 BAN_CHUA_CO_KHOA", async () => {
    const payload = { maLo: "LO-BAN03-X", maBan: "BAN03", soKH: DOT_HIEN_TAI, guiLuc: new Date().toISOString(), phieu: [] };
    const r = await request(app).post("/api/sync/batch").send({ ...payload, maBam: sha256(canonicalJson(payload)), chuKy: "0".repeat(64) });
    expect(r.status).toBe(401);
    expect(r.body.maLoi).toBe("BAN_CHUA_CO_KHOA");
  });

  it("tín hiệu bàn: thiếu chữ ký, lệch giờ quá 5 phút → 401; ký đúng → 200", async () => {
    const khoa = layKhoaKy(db, "BAN01")!;
    const b = { maBan: "BAN01", trangThai: "Trực tuyến", soLuotChoDongBo: 0 };
    expect((await request(app).post("/api/desk/heartbeat").send(b)).status).toBe(401);
    const cu = new Date(Date.now() - 10 * 60_000).toISOString();
    const r1 = await request(app).post("/api/desk/heartbeat").send({ ...b, thoiDiem: cu, chuKy: kyHex(khoa, noiDungTinHieu({ ...b, thoiDiem: cu })) });
    expect(r1.body.maLoi).toBe("SAI_THOI_DIEM");
    const nay = new Date().toISOString();
    const r2 = await request(app).post("/api/desk/heartbeat").send({ ...b, thoiDiem: nay, chuKy: kyHex(khoa, noiDungTinHieu({ ...b, thoiDiem: nay })) });
    expect(r2.status).toBe(200);
    // Đổi trạng thái sau khi ký → chữ ký không khớp.
    const r3 = await request(app).post("/api/desk/heartbeat").send({ ...b, trangThai: "Hỏng", thoiDiem: nay, chuKy: kyHex(khoa, noiDungTinHieu({ ...b, thoiDiem: nay })) });
    expect(r3.status).toBe(401);
  });
});

describe("MC-1 và MC-4", () => {
  it("đợt đã có phiếu chấm: đổi ngày kết thúc → 409 DA_CO_PHIEU; chỉ lùi hạn phúc tra → 200", async () => {
    const tl = await dangNhap("troly", "12345678");
    const kh = db.prepare("SELECT * FROM KEHOACH WHERE SoKH = ?").get(DOT_HIEN_TAI) as Record<string, string | number>;
    const goc = { namHoc: kh.NamHoc, dotKT: kh.DotKT, tuNgay: kh.TuNgay, denNgay: kh.DenNgay, hanPhucTra: kh.HanPhucTra };
    const doiNgay = await tl.put(`/api/ke-hoach/${DOT_HIEN_TAI}`).send({ ...goc, denNgay: "2026-12-31", hanPhucTra: "2027-01-10" });
    expect(doiNgay.status).toBe(409);
    expect(doiNgay.body.maLoi).toBe("DA_CO_PHIEU");
    const doiHan = await tl.put(`/api/ke-hoach/${DOT_HIEN_TAI}`).send({ ...goc, hanPhucTra: "2027-01-10" });
    expect(doiHan.status).toBe(200);
  });

  it("còn phiếu chưa đồng bộ về máy chủ → 409 CHO_DONG_BO", async () => {
    const soKH = "KH2698";
    db.prepare(
      "INSERT INTO KEHOACH (SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap) VALUES (?, '2026-01-01', '2098-2099', 1, '2026-01-05', '2026-01-06', '2026-01-10', 'CB001')",
    ).run(soKH);
    const hv = (db.prepare("SELECT MaHV FROM HOCVIEN LIMIT 1").get() as { MaHV: string }).MaHV;
    db.prepare(
      "INSERT INTO PHIEUCHAM (SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai, MaBan, DaDongBo) VALUES ('PC-CHO', ?, ?, 1, 'CB101', 'BAI01', '2026-01-05', 'Chưa xác nhận', 'BAN01', 0)",
    ).run(soKH, hv);
    const tl = await dangNhap("troly", "12345678");
    const r = await tl.post("/api/ket-qua/tinh").send({ soKH });
    expect(r.status).toBe(409);
    expect(r.body.maLoi).toBe("CHO_DONG_BO");
  });

  it("chỉ đếm phiếu chờ của bàn được phân công cho đợt, tín hiệu từ ngày bắt đầu đợt", () => {
    const soKH = "KH2697";
    const hom = todayIso();
    db.prepare(
      "INSERT INTO KEHOACH (SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap) VALUES (?, ?, '2097-2098', 1, ?, ?, ?, 'CB001')",
    ).run(soKH, hom, hom, hom, hom);
    db.prepare("DELETE FROM NHATKY_BAN").run();
    const tin = db.prepare("INSERT INTO NHATKY_BAN (MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo) VALUES (?, ?, 'Trực tuyến', ?)");
    tin.run("BAN03", `${hom} 00:00:01`, 5); // bàn không thuộc đợt
    tin.run("BAN01", "2000-01-01 00:00:00", 9); // tín hiệu cũ trước đợt
    expect(demChoDongBo(db, soKH)).toBe(0);
    ghiThayDoi(db, "BANCHAM", `${soKH}:BAN01`, "PhanCong", null, JSON.stringify({ maBan: "BAN01", maBai: "BAI01", maCBGiamKhao: "CB101", maCBToTruong: "CB201" }), (db.prepare("SELECT MaND FROM NGUOIDUNG LIMIT 1").get() as { MaND: string }).MaND, "test");
    expect(demChoDongBo(db, soKH)).toBe(0); // BAN01 chỉ có tín hiệu cũ
    tin.run("BAN01", `${hom} 00:00:02`, 2);
    expect(demChoDongBo(db, soKH)).toBe(2);
  });

  it("Giám sát chỉ hiện bàn của đợt; bàn quản trị đặt Hỏng không bị tín hiệu đổi lại", async () => {
    const soKH = "KH2697"; // BAN01 đã được phân công ở test trên, BAN03 để trống
    const gs = duLieuGiamSat(db, soKH);
    expect(gs.banCham.map((b: { maBan: string }) => b.maBan)).toEqual(["BAN01"]);
    db.prepare("UPDATE BANCHAM SET TrangThai = 'Hỏng' WHERE MaBan = 'BAN01'").run();
    const khoa = layKhoaKy(db, "BAN01", true)!;
    const b = { maBan: "BAN01", trangThai: "Trực tuyến", soLuotChoDongBo: 0, thoiDiem: new Date().toISOString() };
    const r = await request(app).post("/api/desk/heartbeat").send({ ...b, chuKy: kyHex(khoa, noiDungTinHieu(b)) });
    expect(r.status).toBe(200);
    expect((db.prepare("SELECT TrangThai FROM BANCHAM WHERE MaBan = 'BAN01'").get() as { TrangThai: string }).TrangThai).toBe("Hỏng");
    db.prepare("UPDATE BANCHAM SET TrangThai = 'Trực tuyến' WHERE MaBan = 'BAN01'").run();
  });
});

describe("Phúc tra hai đơn cho hai động tác", () => {
  it("đơn thứ hai giữ điểm đã điều chỉnh của đơn thứ nhất", async () => {
    process.env.HTTT_PHAM_VI = "day-du";
    try {
      const pc = db
        .prepare(
          `SELECT kq.SoKH, kq.MaHV, pc.SoPhieu, pc.MaCB FROM KETQUA kq
             JOIN PHIEUCHAM pc ON pc.SoKH = kq.SoKH AND pc.MaHV = kq.MaHV AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận'
            WHERE kq.TrangThaiDuyet = 'Đã duyệt' AND pc.MaCB = 'CB101' ORDER BY kq.MaHV LIMIT 1`,
        )
        .get() as { SoKH: string; MaHV: string; SoPhieu: string; MaCB: string };
      db.prepare("UPDATE KEHOACH SET HanPhucTra = '2099-12-31' WHERE SoKH = ?").run(pc.SoKH);
      const ctRows = db
        .prepare(
          `SELECT ct.MaDT, ct.Diem, dt.DiemToiDa
             FROM CT_PHIEUCHAM ct
             JOIN DONGTAC dt ON dt.MaDT = ct.MaDT
            WHERE ct.SoPhieu = ?
            ORDER BY dt.ThuTu`,
        )
        .all(pc.SoPhieu) as Array<{ MaDT: string; Diem: number; DiemToiDa: number }>;
      const goc = new Map(ctRows.map((r) => [r.MaDT, r.Diem]));
      const m1 = ctRows[0]!;
      const m2 = ctRows[1]!;
      const moi1 = m1.Diem >= m1.DiemToiDa * 0.5 ? 0 : m1.DiemToiDa;
      const moi2 = m2.Diem >= m2.DiemToiDa * 0.5 ? 0 : m2.DiemToiDa;

      const hv = await dangNhap(pc.MaHV, "12345678");
      const tl = await dangNhap("troly", "12345678");
      const gk = await dangNhap("giamkhao02", "12345678");
      for (const [maDT, diemMoi] of [
        [m1.MaDT, moi1],
        [m2.MaDT, moi2],
      ] as const) {
        const d = await hv.post("/api/phuc-tra/don").send({ soKH: pc.SoKH, chiTiet: [{ maDT, lyDoDeNghi: "Đề nghị chấm lại" }] });
        expect(d.body.trangThai).toBe("Chờ phúc tra");
        expect((await tl.post(`/api/phuc-tra/${d.body.soDon}/phan-cong`).send({ maCBPhucTra: "CB102" })).status).toBe(200);
        const c = await gk.post(`/api/phuc-tra/${d.body.soDon}/cham-lai`).send({ chiTiet: [{ maDT, diemMoi }] });
        expect(c.status).toBe(200);
      }
      const sau = new Map(goc);
      sau.set(m1.MaDT, moi1);
      sau.set(m2.MaDT, moi2);
      const tongMax = ctRows.reduce((s, c) => s + c.DiemToiDa, 0);
      const tongSau = [...sau.values()].reduce((a, b) => a + b, 0);
      const tb =
        tongMax > 0 && tongMax <= 10.01
          ? Math.round(tongSau * 100) / 100
          : Math.round((tongSau / sau.size) * 100) / 100;
      const kq = db.prepare("SELECT DiemTB FROM KETQUA WHERE SoKH = ? AND MaHV = ?").get(pc.SoKH, pc.MaHV) as { DiemTB: number };
      expect(kq.DiemTB).toBe(tb);
    } finally {
      delete process.env.HTTT_PHAM_VI;
    }
  });

  it("ngày nộp do học viên gửi lên bị bỏ qua: không lùi ngày để vượt hạn được", async () => {
    process.env.HTTT_PHAM_VI = "day-du";
    try {
      const kq = db.prepare("SELECT SoKH, MaHV FROM KETQUA WHERE TrangThaiDuyet = 'Đã duyệt' ORDER BY MaHV DESC LIMIT 1 OFFSET 3").get() as { SoKH: string; MaHV: string };
      db.prepare("UPDATE KEHOACH SET HanPhucTra = '2026-05-26' WHERE SoKH = ?").run(kq.SoKH);
      const hv = await dangNhap(kq.MaHV, "12345678");
      const r = await hv.post("/api/phuc-tra/don").send({ soKH: kq.SoKH, ngayNop: "2026-05-20", chiTiet: [{ maDT: "DE01_3", lyDoDeNghi: "x" }] });
      expect(r.body.trangThai).toBe("Không xem xét");
    } finally {
      delete process.env.HTTT_PHAM_VI;
    }
  });
});
