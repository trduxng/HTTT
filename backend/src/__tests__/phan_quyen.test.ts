/**
 * Ma trận phân quyền theo bộ phận (duyệt 08/12/2026): mỗi hồ sơ chỉ thao tác phần việc của mình,
 * phần khác chỉ xem hoặc ẩn. Kiểm cả quyền trả về cho web (/auth/me) lẫn việc máy chủ chặn API (403).
 */
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import type { Db } from "../core/db.js";
import { seedDanhMuc } from "../seed/danh_muc.js";
import { seedPhieuMau } from "../seed/phieu_mau.js";
import { MAT_KHAU_MAU, seedTaiKhoan } from "../seed/tai_khoan.js";
import { datLaiGioiHan } from "../server_modules/m01_auth/router.js";
import { taoDbTam } from "./helpers.js";

const app = createApp();
let db: Db;
let don: () => void;

async function dangNhap(tenDangNhap: string, matKhau: string) {
  datLaiGioiHan();
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ tenDangNhap, matKhau });
  expect(res.status).toBe(200);
  return agent;
}
const TK: Record<string, [string, string]> = {
  troLy: ["troly_qh", MAT_KHAU_MAU.troLy],
  truongPhong: ["truongphong_dt", MAT_KHAU_MAU.truongPhong],
  quanTri: ["quantri", MAT_KHAU_MAU.quanTri],
  bgd: ["bgd", MAT_KHAU_MAU.bgd],
  chiHuy: ["chihuy_c1", MAT_KHAU_MAU.chiHuy],
  giamKhao: ["giamkhao01", MAT_KHAU_MAU.giamKhao],
  toTruong: ["totruong01", MAT_KHAU_MAU.toTruong],
};
const vao = (k: keyof typeof TK) => dangNhap(...TK[k]);

beforeAll(async () => {
  process.env.HTTT_PHAM_VI = "day-du";
  const tam = taoDbTam("phan-quyen");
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

describe("Ma trận quyền theo hồ sơ", () => {
  it("mỗi hồ sơ nhận đúng các quyền thao tác của mình", async () => {
    const quyen = async (k: keyof typeof TK) => new Set<string>((await (await vao(k)).get("/api/auth/me")).body.quyen);
    const thaoTac = ["KEHOACH.SUA", "DANHSACH.LAP", "DANHSACH.CHOT", "BANCHAM.GIAMSAT", "KETQUA.TINH", "KETQUA.DUYET",
      "PHUCTRA.XET", "LUYENTAP.DANGKY", "DSS.XULY", "DSS.DOICHUNG", "DANHMUC.SUA", "HETHONG.QUANTRI"];
    const mongDoi: Record<string, string[]> = {
      troLy: ["KEHOACH.SUA", "DANHSACH.CHOT", "BANCHAM.GIAMSAT", "KETQUA.TINH", "PHUCTRA.XET", "DSS.DOICHUNG"],
      truongPhong: ["KETQUA.DUYET", "DSS.XULY"],
      quanTri: ["DANHMUC.SUA", "HETHONG.QUANTRI"],
      bgd: [],
      chiHuy: ["DANHSACH.LAP", "LUYENTAP.DANGKY"],
    };
    for (const [k, ds] of Object.entries(mongDoi)) {
      const q = await quyen(k as keyof typeof TK);
      expect(thaoTac.filter((x) => q.has(x)), k).toEqual(ds);
    }
  });

  it("máy chủ chặn thao tác ngoài phần việc (403)", async () => {
    const [ql, bgd, ch, tp, tl] = await Promise.all([vao("quanTri"), vao("bgd"), vao("chiHuy"), vao("truongPhong"), vao("troLy")]);
    // Quản trị không làm nghiệp vụ đợt kiểm tra.
    expect((await ql.post("/api/ket-qua/tinh").send({ soKH: "KH2601" })).status).toBe(403);
    expect((await ql.post("/api/ket-qua/duyet").send({ soKH: "KH2601" })).status).toBe(403);
    expect((await ql.post("/api/danh-sach/c1/chot").send({ soKH: "KH2601" })).status).toBe(403);
    expect((await ql.post("/api/ke-hoach").send({})).status).toBe(403);
    // Ban Giám đốc chỉ xem.
    expect((await bgd.post("/api/ke-hoach").send({})).status).toBe(403);
    expect((await bgd.post("/api/giam-sat/xung-dot/X/xu-ly").send({})).status).toBe(403);
    expect((await bgd.post("/api/phuc-tra/X/phan-cong").send({})).status).toBe(403);
    // Chỉ huy không chốt danh sách, không giám sát bàn.
    expect((await ch.post("/api/danh-sach/c1/chot").send({ soKH: "KH2601" })).status).toBe(403);
    expect((await ch.get("/api/giam-sat")).status).toBe(403);
    // Trưởng phòng không tính điểm, không xử lý xung đột; trợ lý không sửa danh sách đơn vị.
    expect((await tp.post("/api/giam-sat/xung-dot/X/xu-ly").send({})).status).toBe(403);
    expect((await tl.put("/api/danh-sach/c1").send({ soKH: "KH2601", hocVien: [] })).status).toBe(403);
    expect((await tl.get("/api/quan-tri/nguoi-dung")).status).toBe(403);
  });

  it("các cấp chỉ xem vẫn mở được màn hình xem", async () => {
    for (const k of ["truongPhong", "quanTri", "bgd"] as const) {
      const a = await vao(k);
      expect((await a.get("/api/giam-sat")).status, k).toBe(200);
      expect((await a.get("/api/danh-sach?soKH=KH2601")).status, k).toBe(200);
      expect((await a.get("/api/ke-hoach")).status, k).toBe(200);
      expect((await a.get("/api/ket-qua/bang?soKH=KH2601")).status, k).toBe(200);
    }
    const ch = await vao("chiHuy");
    expect((await ch.get("/api/ke-hoach")).status).toBe(200);
    for (const k of ["truongPhong", "bgd"] as const) expect((await (await vao(k)).get("/api/phuc-tra")).status, k).toBe(200);
  });

  it("migration 019: CSDL cũ có hồ sơ TruongPhong và đủ quyền mới", () => {
    const hs = db.prepare(
      "SELECT nv.HoSo FROM NGUOIDUNG_VAITRO nv JOIN NGUOIDUNG n ON n.MaND = nv.MaND WHERE n.TenDangNhap = 'truongphong_dt'",
    ).get() as { HoSo: string };
    expect(hs.HoSo).toBe("TruongPhong");
    const q = db.prepare("SELECT COUNT(*) n FROM VAITRO_QUYEN WHERE MaVT = 'VT03' AND MaQuyen IN ('KETQUA.DUYET','DSS.XULY','DSS.DOICHUNG','DANHSACH.XEM','BANCHAM.XEM','PHUCTRA.XEM')").get() as { n: number };
    expect(q.n).toBe(6);
    expect(() => db.prepare("UPDATE NGUOIDUNG_VAITRO SET HoSo = 'Khac'").run()).toThrow();
  });
});
