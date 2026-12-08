/** Test PR-00b: /api/tong-quan theo 4 biến thể và phạm vi (mục 5A.4, 5A.6). */
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { datLaiGioiHan } from "../server_modules/m01_auth/router.js";
import { seedAll } from "../seed/seed_data.js";
import { MAT_KHAU_MAU } from "../seed/tai_khoan.js";
import { dotMacDinh } from "../server_modules/tong_quan/service.js";
import { taoDbTam } from "./helpers.js";

const t = taoDbTam("tongquan");
const app = createApp();
beforeAll(async () => {
  await seedAll(t.db, { vong: 1000 });
});
afterAll(() => t.don());

async function tq(ten: string, mk: string, soKH?: string) {
  datLaiGioiHan();
  const agent = request.agent(app);
  await agent.post("/api/auth/login").send({ tenDangNhap: ten, matKhau: mk }).expect(200);
  return agent.get(`/api/tong-quan${soKH ? `?soKH=${soKH}` : ""}`);
}

describe("Tổng quan", () => {
  it("trợ lý: thanh 5 bước, chỉ số toàn tiểu đoàn, việc chờ đúng dữ liệu mẫu", async () => {
    const r = await tq("troly_qh", MAT_KHAU_MAU.troLy, "KH2601");
    expect(r.status).toBe(200);
    const b = r.body;
    expect(b.bienThe).toBe("troly");
    expect(b.buoc.map((x: { ten: string }) => x.ten)).toEqual(["Lập đợt", "Danh sách", "Chấm", "Đồng bộ", "Kết quả"]);
    expect(b.buoc[1].chiTiet).toBe("4/6");
    expect(b.viecTiepTheo.nhan).toBe("Chốt danh sách c4, c6");
    expect(b.chiSo.quanSo).toBe(450);
    expect(b.chiSo.daCham).toBe(160);
    expect(b.chiSo.tongBan).toBe(4); // trực tuyến tính theo tín hiệu 3 phút gần nhất, như màn Giám sát
    expect(b.tienDo).toHaveLength(6);
    const noiDung = b.viecCho.map((v: { noiDung: string }) => v.noiDung).join("\n");
    expect(noiDung).toMatch(/c4 sai lệch/);
    expect(noiDung).toMatch(/c6 chưa gửi/);
    expect(noiDung).toMatch(/BAN04 mất kết nối/);
    expect(b.heThong).toBeUndefined();
  });

  it("quản trị có thêm khối Hệ thống", async () => {
    const b = (await tq("quantri", MAT_KHAU_MAU.quanTri)).body;
    expect(b.heThong).toMatchObject({ taiKhoanKhoa: 0 });
    expect(typeof b.heThong.dangNhapThatBai24h).toBe("number");
  });

  it("chỉ huy c3 không thấy số của c1 (phạm vi qua applyScope)", async () => {
    const b = (await tq("chihuy_c3", MAT_KHAU_MAU.chiHuy, "KH2601")).body;
    expect(b.bienThe).toBe("chihuy");
    expect(b.chiSo.quanSo).toBe(76);
    expect(b.chiSo.daCham).toBe(38);
    expect(b.nhomTheo).toBe("lop");
    expect(b.tienDo.map((x: { ma: string }) => x.ma)).toEqual(["c3-1", "c3-2", "c3-3"]);
    expect(JSON.stringify(b)).not.toMatch(/"c1/);
    expect(b.buoc.map((x: { ten: string }) => x.ten)).toEqual(["Lập danh sách", "Chấm", "Kết quả"]);
    expect(b.heThong).toBeUndefined();
    const truoc = (await tq("chihuy_c3", MAT_KHAU_MAU.chiHuy, "KH2502")).body;
    expect(truoc.xepLoai.map((x: { ma: string }) => x.ma)).toEqual(["c3-1", "c3-2", "c3-3"]);
  });

  it("chỉ huy c4 thấy việc chờ danh sách sai lệch của mình", async () => {
    const b = (await tq("chihuy_c4", MAT_KHAU_MAU.chiHuy, "KH2601")).body;
    expect(b.viecCho[0].noiDung).toMatch(/thiếu 2 học viên/);
  });

  it("Ban Giám đốc: không có thanh bước và việc chờ; có tỷ lệ đạt khi đợt đã tính điểm", async () => {
    const b = (await tq("bgd", MAT_KHAU_MAU.bgd, "KH2502")).body;
    expect(b.bienThe).toBe("bgd");
    expect(b.buoc).toEqual([]);
    expect(b.viecCho).toEqual([]);
    expect(b.chiSo.soKetQua).toBe(450);
    expect(b.chiSo.tyLeDat).toBeGreaterThan(50);
    expect(b.xepLoai).toHaveLength(6);
  });

  it("Khoa QSC: chỉ trả lịch chấm của tôi", async () => {
    const b = (await tq("giamkhao01", MAT_KHAU_MAU.giamKhao, "KH2601")).body;
    expect(b.bienThe).toBe("khoa");
    expect(b.chiSo).toBeUndefined();
    expect(b.lichCham).toEqual([expect.objectContaining({ maBan: "BAN01", vaiTro: "Giám khảo" })]);
    const tt = (await tq("totruong01", MAT_KHAU_MAU.toTruong, "KH2601")).body;
    expect(tt.lichCham[0]).toMatchObject({ maBan: "BAN01", vaiTro: "Tổ trưởng" });
  });

  it("học viên không có quyền Tổng quan (403)", async () => {
    expect((await tq("HV0001", MAT_KHAU_MAU.hocVien)).status).toBe(403);
  });

  it("đợt mặc định là đợt chưa kết thúc gần nhất", () => {
    const ds = [
      { SoKH: "A", NamHoc: "", DotKT: 1, TuNgay: "2026-05-18", DenNgay: "2026-05-19", HanPhucTra: "" },
      { SoKH: "B", NamHoc: "", DotKT: 1, TuNgay: "2026-12-07", DenNgay: "2026-12-08", HanPhucTra: "" },
    ];
    expect(dotMacDinh(ds, "2026-12-07")?.SoKH).toBe("B");
    expect(dotMacDinh(ds, "2027-01-01")?.SoKH).toBe("A");
  });

  it("đợt không tồn tại trả 404", async () => {
    expect((await tq("troly_qh", MAT_KHAU_MAU.troLy, "KH9999")).status).toBe(404);
  });
});

describe("Kết quả của tôi (MC-5)", () => {
  it("học viên thấy kết quả đã duyệt của mình với 7 động tác; không truyền được mã người khác", async () => {
    datLaiGioiHan();
    const agent = request.agent(app);
    await agent.post("/api/auth/login").send({ tenDangNhap: "HV0002", matKhau: MAT_KHAU_MAU.hocVien }).expect(200);
    const r = await agent.get("/api/ket-qua/cua-toi?maHV=HV0001");
    expect(r.status).toBe(200);
    expect(r.body.hocVien.maHV).toBe("HV0002");
    expect(r.body.ketQua.soKH).toBe("KH2502");
    expect(r.body.ketQua.dongTac).toHaveLength(7);
  });

  it("cán bộ không dùng được trang của học viên", async () => {
    datLaiGioiHan();
    const agent = request.agent(app);
    await agent.post("/api/auth/login").send({ tenDangNhap: "troly_qh", matKhau: MAT_KHAU_MAU.troLy }).expect(200);
    expect((await agent.get("/api/ket-qua/cua-toi")).status).toBe(403);
  });
});
