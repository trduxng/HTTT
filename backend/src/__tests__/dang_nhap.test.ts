/**
 * Test bắt buộc PR-00 (mục 5A.6 kế hoạch).
 */
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { createApp } from "../app.js";
import { datLaiGioiHan } from "../server_modules/m01_auth/router.js";
import { seedAll } from "../seed/seed_data.js";
import { MAT_KHAU_MAU } from "../seed/tai_khoan.js";
import { taoDbTam } from "./helpers.js";

const t = taoDbTam("dangnhap");
const app = createApp();

beforeAll(async () => {
  await seedAll(t.db, { vong: 1000 });
  // Vài dòng KETQUA để thử phạm vi (PR-07 mới tính thật).
  const ins = t.db.prepare("INSERT INTO KETQUA (SoKH, MaHV, DiemTB, MaXL, PhaiKTLai) VALUES ('KH2601', ?, 8, 'XL02', 'K')");
  for (const hv of ["HV0001", "HV0002", "HV0150", "HV0300"]) ins.run(hv);
});
afterEach(() => {
  datLaiGioiHan();
  vi.useRealTimers();
});
afterAll(() => t.don());

async function dangNhap(ten: string, mk: string) {
  const agent = request.agent(app);
  const r = await agent.post("/api/auth/login").send({ tenDangNhap: ten, matKhau: mk });
  return { agent, r };
}

const MAU: Array<[string, string, string, string]> = [
  // tên, mật khẩu, hồ sơ, trang mặc định
  ["troly_qh", MAT_KHAU_MAU.troLy, "TroLy", "/tong-quan"],
  ["quantri", MAT_KHAU_MAU.quanTri, "QuanTri", "/tong-quan"],
  ["bgd", MAT_KHAU_MAU.bgd, "BanGiamDoc", "/tong-quan"],
  ["chihuy_c3", MAT_KHAU_MAU.chiHuy, "ChiHuy", "/tong-quan"],
  ["giamkhao01", MAT_KHAU_MAU.giamKhao, "MacDinh", "/tong-quan"],
  ["totruong01", MAT_KHAU_MAU.toTruong, "ToTruong", "/tong-quan"],
  ["HV0001", MAT_KHAU_MAU.hocVien, "MacDinh", "/ket-qua-cua-toi"],
];

describe("Đăng nhập", () => {
  it.each(MAU)("%s đăng nhập xong vào đúng trang mặc định, trang đó có trong thực đơn", async (ten, mk, hoSo, trang) => {
    const { r } = await dangNhap(ten, mk);
    expect(r.status).toBe(200);
    expect(r.body.hoSo).toBe(hoSo);
    expect(r.body.trangMacDinh).toBe(trang);
    expect(r.body.menu.map((m: { duongDan: string }) => m.duongDan)).toContain(trang);
  });

  it("cookie phiên httpOnly, SameSite=Strict, Path=/api; không trả token trong thân", async () => {
    const { r } = await dangNhap("troly_qh", MAT_KHAU_MAU.troLy);
    const c = String(r.headers["set-cookie"]);
    expect(c).toMatch(/httt_phien=/);
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/SameSite=Strict/i);
    expect(c).toMatch(/Path=\/api/);
    expect(JSON.stringify(r.body)).not.toContain(c.split("=")[1]!.split(";")[0]!);
  });

  it("thực đơn đúng theo hồ sơ", async () => {
    const menu = async (ten: string, mk: string) => (await dangNhap(ten, mk)).r.body.menu.map((m: { ma: string }) => m.ma);
    const du = ["tong-quan", "dot-kiem-tra", "danh-sach", "giam-sat", "ket-qua"];
    expect(await menu("troly_qh", MAT_KHAU_MAU.troLy)).toEqual(du);
    expect(await menu("truongphong_dt", MAT_KHAU_MAU.truongPhong)).toEqual(du);
    expect(await menu("quantri", MAT_KHAU_MAU.quanTri)).toEqual([...du, "quan-tri"]);
    expect(await menu("bgd", MAT_KHAU_MAU.bgd)).toEqual(du);
    expect(await menu("chihuy_c3", MAT_KHAU_MAU.chiHuy)).toEqual(["tong-quan", "dot-kiem-tra", "danh-sach", "ket-qua"]);
    expect(await menu("giamkhao01", MAT_KHAU_MAU.giamKhao)).toEqual(["tong-quan"]); // thu-nghiem: chưa có phúc tra, luyện tập
    expect(await menu("HV0001", MAT_KHAU_MAU.hocVien)).toEqual(["ket-qua-cua-toi"]);
  });

  it("sai tên và sai mật khẩu cùng một thông báo chung", async () => {
    const a = (await dangNhap("khong_co", "x")).r;
    const b = (await dangNhap("bgd", "sai-mat-khau")).r;
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body).toEqual(b.body);
    expect(a.body.thongBao).toBe("Sai tên đăng nhập hoặc mật khẩu");
  });

  it("sai 5 lần liên tiếp thì khoá 15 phút, mật khẩu đúng cũng không vào được", async () => {
    for (let i = 1; i <= 4; i++) expect((await dangNhap("totruong02", "sai")).r.status).toBe(401);
    const lan5 = (await dangNhap("totruong02", "sai")).r;
    expect(lan5.status).toBe(423);
    const row = t.db.prepare("SELECT SoLanSai, KhoaDen FROM NGUOIDUNG WHERE TenDangNhap = 'totruong02'").get() as { SoLanSai: number; KhoaDen: string };
    expect(row.SoLanSai).toBe(0);
    const phut = (new Date(row.KhoaDen.replace(" ", "T")).getTime() - Date.now()) / 60_000;
    expect(phut).toBeGreaterThan(14);
    expect(phut).toBeLessThanOrEqual(15);
    const dung = (await dangNhap("totruong02", MAT_KHAU_MAU.toTruong)).r;
    expect(dung.status).toBe(423);
    expect(dung.body.thongBao).toMatch(/tạm khoá đến \d{2}:\d{2}/);
    const nk = t.db.prepare("SELECT COUNT(*) n FROM NHATKY_TRUYCAP nk JOIN NGUOIDUNG n ON n.MaND = nk.MaND WHERE n.TenDangNhap='totruong02' AND HanhDong='KHOA_TAM'").get() as { n: number };
    expect(nk.n).toBe(1);
  });

  it("giới hạn 10 yêu cầu đăng nhập mỗi phút mỗi IP", async () => {
    for (let i = 0; i < 10; i++) await request(app).post("/api/auth/login").send({ tenDangNhap: "x", matKhau: "y" });
    const r = await request(app).post("/api/auth/login").send({ tenDangNhap: "x", matKhau: "y" });
    expect(r.status).toBe(429);
  });

  it("mọi lần đăng nhập ghi NHATKY_TRUYCAP", async () => {
    const truoc = (t.db.prepare("SELECT COUNT(*) n FROM NHATKY_TRUYCAP WHERE HanhDong='DANG_NHAP'").get() as { n: number }).n;
    await dangNhap("bgd", MAT_KHAU_MAU.bgd);
    await dangNhap("bgd", "sai");
    const sau = t.db.prepare("SELECT KetQua FROM NHATKY_TRUYCAP WHERE HanhDong='DANG_NHAP' ORDER BY MaNK DESC LIMIT 2").all() as Array<{ KetQua: string }>;
    expect((t.db.prepare("SELECT COUNT(*) n FROM NHATKY_TRUYCAP WHERE HanhDong='DANG_NHAP'").get() as { n: number }).n).toBe(truoc + 2);
    expect(sau.map((x) => x.KetQua)).toEqual(["Thất bại", "Thành công"]);
  });
});

describe("Phiên", () => {
  it("tài khoản bị quản trị khoá thì phiên đang mở bị cắt ở lần gọi kế tiếp", async () => {
    const { agent } = await dangNhap("giamkhao03", MAT_KHAU_MAU.giamKhao);
    expect((await agent.get("/api/auth/me")).status).toBe(200);
    t.db.prepare("UPDATE NGUOIDUNG SET TrangThai = 'Khoá' WHERE TenDangNhap = 'giamkhao03'").run();
    const r = await agent.get("/api/auth/me");
    expect(r.status).toBe(423);
    expect(r.body.maLoi).toBe("TAI_KHOAN_KHOA");
    t.db.prepare("UPDATE NGUOIDUNG SET TrangThai = 'Hoạt động' WHERE TenDangNhap = 'giamkhao03'").run();
  });

  it("quá PHIEN_PHUT (60) phút không thao tác thì 401 HET_PHIEN", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { agent } = await dangNhap("bgd", MAT_KHAU_MAU.bgd);
    vi.setSystemTime(Date.now() + 59 * 60_000);
    expect((await agent.get("/api/auth/me")).status).toBe(200); // còn hạn, gia hạn trượt
    vi.setSystemTime(Date.now() + 59 * 60_000);
    expect((await agent.get("/api/auth/me")).status).toBe(200); // vẫn còn vì vừa gia hạn
    vi.setSystemTime(Date.now() + 61 * 60_000);
    const r = await agent.get("/api/auth/me");
    expect(r.status).toBe(401);
    expect(r.body).toEqual({ maLoi: "HET_PHIEN", thongBao: "Phiên đã hết hạn" });
  });

  it("thao tác liên tục vẫn hết phiên sau tối đa 8 giờ", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { agent } = await dangNhap("bgd", MAT_KHAU_MAU.bgd);
    for (let i = 0; i < 16; i++) {
      vi.setSystemTime(Date.now() + 30 * 60_000);
      const r = await agent.get("/api/auth/me");
      expect(r.status).toBe(i < 15 ? 200 : 401);
    }
  });

  it("phản hồi có X-Het-Han-Luc để web hiện cảnh báo sắp hết phiên", async () => {
    const { agent } = await dangNhap("bgd", MAT_KHAU_MAU.bgd);
    const r = await agent.get("/api/auth/me");
    const het = new Date(String(r.headers["x-het-han-luc"])).getTime();
    expect(het - Date.now()).toBeGreaterThan(59 * 60_000);
  });

  it("đổi mật khẩu: kiểm mật khẩu cũ, độ dài; phiên cũ khác bị cắt, phiên hiện tại vẫn dùng được", async () => {
    const a = (await dangNhap("giamkhao05", MAT_KHAU_MAU.giamKhao)).agent;
    const b = (await dangNhap("giamkhao05", MAT_KHAU_MAU.giamKhao)).agent;
    expect((await a.post("/api/auth/doi-mat-khau").send({ matKhauCu: "sai", matKhauMoi: "MatKhauMoi@1" })).status).toBe(400);
    expect((await a.post("/api/auth/doi-mat-khau").send({ matKhauCu: MAT_KHAU_MAU.giamKhao, matKhauMoi: "ngan" })).status).toBe(400);
    const ok = await a.post("/api/auth/doi-mat-khau").send({ matKhauCu: MAT_KHAU_MAU.giamKhao, matKhauMoi: "MatKhauMoi@1" });
    expect(ok.status).toBe(200);
    expect((await a.get("/api/auth/me")).status).toBe(200);
    expect((await b.get("/api/auth/me")).status).toBe(401);
    expect((await dangNhap("giamkhao05", "MatKhauMoi@1")).r.status).toBe(200);
  });

  it("đăng xuất xoá phiên", async () => {
    const { agent } = await dangNhap("bgd", MAT_KHAU_MAU.bgd);
    await agent.post("/api/auth/logout");
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("yêu cầu ghi có Origin lạ bị từ chối", async () => {
    const r = await request(app).post("/api/auth/login").set("Origin", "http://evil.example").send({ tenDangNhap: "bgd", matKhau: MAT_KHAU_MAU.bgd });
    expect(r.status).toBe(403);
  });

  it("token bị sửa thì không dùng được", async () => {
    const { r } = await dangNhap("HV0001", MAT_KHAU_MAU.hocVien);
    const token = String(r.headers["set-cookie"]).match(/httt_phien=([^;]+)/)![1]!;
    const [body, sig] = token.split(".");
    const p = JSON.parse(Buffer.from(body!, "base64url").toString());
    p.nd = "ND0001";
    const gia = `${Buffer.from(JSON.stringify(p)).toString("base64url")}.${sig}`;
    expect((await request(app).get("/api/auth/me").set("Cookie", `httt_phien=${gia}`)).status).toBe(401);
  });
});

describe("Phân quyền và phạm vi", () => {
  it("Ban Giám đốc gọi API tính điểm nhận 403 và bị ghi nhật ký", async () => {
    const { agent } = await dangNhap("bgd", MAT_KHAU_MAU.bgd);
    const r = await agent.post("/api/ket-qua/tinh");
    expect(r.status).toBe(403);
    expect(r.body.maLoi).toBe("KHONG_CO_QUYEN");
    const nk = t.db.prepare("SELECT HanhDong, KetQua FROM NHATKY_TRUYCAP ORDER BY MaNK DESC LIMIT 1").get();
    expect(nk).toEqual({ HanhDong: "TU_CHOI KETQUA.TINH", KetQua: "Thất bại" });
  });

  it("chỉ huy c3 cũng không tính điểm được; trợ lý qua được lớp quyền", async () => {
    expect((await (await dangNhap("chihuy_c3", MAT_KHAU_MAU.chiHuy)).agent.post("/api/ket-qua/tinh")).status).toBe(403);
    expect((await (await dangNhap("troly_qh", MAT_KHAU_MAU.troLy)).agent.post("/api/ket-qua/tinh")).status).toBe(400);
  });

  it("học viên gọi /api/ket-qua chỉ thấy dòng của mình", async () => {
    const { agent } = await dangNhap("HV0001", MAT_KHAU_MAU.hocVien);
    const r = await agent.get("/api/ket-qua?soKH=KH2601");
    expect(r.status).toBe(200);
    expect(r.body.map((x: { maHV: string }) => x.maHV)).toEqual(["HV0001"]);
  });

  it("chỉ huy c3 chỉ thấy học viên c3 (gồm các lớp con); chỉ huy tiểu đoàn thấy tất cả", async () => {
    const c3 = (await (await dangNhap("chihuy_c3", MAT_KHAU_MAU.chiHuy)).agent.get("/api/ket-qua?soKH=KH2601")).body as Array<{ maDV: string }>;
    expect(c3.length).toBeGreaterThan(0);
    expect(c3.every((x) => x.maDV.startsWith("c3-"))).toBe(true);
    const d1 = (await (await dangNhap("chihuy_d1", MAT_KHAU_MAU.chiHuy)).agent.get("/api/ket-qua?soKH=KH2601")).body as unknown[];
    expect(d1.length).toBe(4);
  });

  it("giám khảo (Khoa QSC) không xem được kết quả", async () => {
    expect((await (await dangNhap("giamkhao01", MAT_KHAU_MAU.giamKhao)).agent.get("/api/ket-qua")).status).toBe(403);
  });

  it("chưa đăng nhập thì 401", async () => {
    expect((await request(app).get("/api/ket-qua")).status).toBe(401);
  });

  it("vai trò hết hiệu lực (DenNgay đã qua) thì không đăng nhập được", async () => {
    t.db.prepare("UPDATE NGUOIDUNG_VAITRO SET DenNgay = '2026-01-02' WHERE MaND = (SELECT MaND FROM NGUOIDUNG WHERE TenDangNhap='giamkhao08')").run();
    const r = (await dangNhap("giamkhao08", MAT_KHAU_MAU.giamKhao)).r;
    expect(r.status).toBe(403);
    expect(r.body.maLoi).toBe("KHONG_CO_VAI_TRO");
  });

  it("HTTT_PHAM_VI=thu-nghiem ẩn quyền và thực đơn giai đoạn 2; day-du thì hiện", async () => {
    const q1 = (await dangNhap("troly_qh", MAT_KHAU_MAU.troLy)).r.body.quyen as string[];
    expect(q1.some((q) => q.startsWith("PHUCTRA."))).toBe(false);
    process.env.HTTT_PHAM_VI = "day-du";
    try {
      const me = (await dangNhap("troly_qh", MAT_KHAU_MAU.troLy)).r.body;
      expect(me.quyen).toContain("PHUCTRA.XET");
      expect(me.menu.map((m: { ma: string }) => m.ma)).toContain("bang-dieu-khien");
    } finally {
      delete process.env.HTTT_PHAM_VI;
    }
  });
});
