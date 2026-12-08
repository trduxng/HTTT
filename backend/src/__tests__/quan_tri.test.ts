/** Test PR-08: MC-0 Quản trị (danh mục, tài khoản, nhật ký, quét toàn vẹn TH2, sao lưu). */
import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { giaiMaAes } from "../core/crypto.js";
import { datLaiGioiHan } from "../server_modules/m01_auth/router.js";
import { seedAll } from "../seed/seed_data.js";
import { dangNhapMau, taoDbTam } from "./helpers.js";
import request from "supertest";

const t = taoDbTam("quantri");
const app = createApp();
beforeAll(async () => {
  await seedAll(t.db, { vong: 1000 });
});
afterAll(() => t.don());

describe("Quản trị (MC-0)", () => {
  it("trợ lý gọi API quản trị → 403; chỉ quản trị gọi được", async () => {
    const tl = await dangNhapMau(app, "troly_qh");
    for (const [m, u] of [["get", "/api/quan-tri/nguoi-dung"], ["post", "/api/quan-tri/quet-toan-ven"], ["post", "/api/quan-tri/sao-luu"], ["get", "/api/quan-tri/nhat-ky-truy-cap"]] as const) {
      const r = await tl[m](u);
      expect(r.status, u).toBe(403);
    }
    expect((await tl.post("/api/danh-muc/don-vi").send({ MaDV: "c7", TenDV: "Đại đội 7", CapDV: "Đại đội", MaDVCapTren: "d1" })).status).toBe(403);
    const qt = await dangNhapMau(app, "quantri");
    expect((await qt.get("/api/quan-tri/nguoi-dung?maVT=VT03")).status).toBe(200);
  });

  it("TH2: sửa ngầm điểm một phiếu (tạm bỏ trigger) → quét báo đúng 1 phiếu lệch", async () => {
    const qt = await dangNhapMau(app, "quantri");
    const truoc = (await qt.post("/api/quan-tri/quet-toan-ven")).body;
    expect(truoc.hopLe).toBe(true);
    expect(truoc.soPhieuQuet).toBeGreaterThan(600);
    const sp = (t.db.prepare("SELECT SoPhieu FROM PHIEUCHAM WHERE SoKH = 'KH2601' AND TrangThai = 'Đã xác nhận' LIMIT 1").get() as { SoPhieu: string }).SoPhieu;
    const trg = t.db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'CT_PHIEUCHAM'").all() as Array<{ name: string; sql: string }>;
    for (const x of trg) t.db.exec(`DROP TRIGGER ${x.name}`);
    t.db.prepare("UPDATE CT_PHIEUCHAM SET Diem = Diem + 1 WHERE SoPhieu = ? AND MaDT = (SELECT MIN(MaDT) FROM CT_PHIEUCHAM WHERE SoPhieu = ?)").run(sp, sp);
    for (const x of trg) t.db.exec(x.sql);
    const sau = (await qt.post("/api/quan-tri/quet-toan-ven")).body;
    expect(sau.hopLe).toBe(false);
    expect(sau.phieuLech).toEqual([expect.objectContaining({ soPhieu: sp })]);
    expect(sau.ketQuaLech).toEqual([]);
    const nk = t.db.prepare("SELECT HanhDong, KetQua FROM NHATKY_TRUYCAP ORDER BY MaNK DESC LIMIT 1").get();
    expect(nk).toEqual({ HanhDong: "QUET_TOAN_VEN", KetQua: "Thất bại" });
    t.db.prepare("UPDATE CT_PHIEUCHAM SET Diem = Diem - 1 WHERE SoPhieu = ? AND MaDT = (SELECT MIN(MaDT) FROM CT_PHIEUCHAM WHERE SoPhieu = ?)").run(sp, sp);
  });

  it("sửa một dòng NHATKY_THAYDOI bằng SQL thô → kiểm chuỗi báo dòng lỗi", async () => {
    const qt = await dangNhapMau(app, "quantri");
    await qt.patch("/api/danh-muc/ban-cham/BAN04").send({ MaBai: "BAI01" }).expect(200);
    await qt.patch("/api/danh-muc/ban-cham/BAN04").send({ MaBai: "BAI02" }).expect(200);
    const ok = (await qt.get("/api/quan-tri/nhat-ky-thay-doi")).body;
    expect(ok.kiemChuoi.hopLe).toBe(true);
    const maTD = ok.dong[1].maTD as number;
    t.db.exec("DROP TRIGGER trg_immutable_nhatky_thaydoi_upd");
    t.db.prepare("UPDATE NHATKY_THAYDOI SET GiaTriMoi = 'BAI09' WHERE MaTD = ?").run(maTD);
    const loi = (await qt.get("/api/quan-tri/nhat-ky-thay-doi")).body;
    expect(loi.kiemChuoi.hopLe).toBe(false);
    expect(loi.kiemChuoi.dongLoi).toContain(maTD);
  });

  it("sao lưu tạo tệp mở được, đủ 41 bảng; danh sách sao lưu và Tổng quan thấy lần cuối", async () => {
    const qt = await dangNhapMau(app, "quantri");
    const r = await qt.post("/api/quan-tri/sao-luu");
    expect(r.status).toBe(201);
    const file = path.join(path.dirname(t.file), "sao-luu", r.body.tep);
    expect(fs.existsSync(file)).toBe(true);
    const b = new Database(file, { readonly: true });
    expect((b.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").get() as { n: number }).n).toBe(41);
    expect((b.prepare("SELECT COUNT(*) n FROM HOCVIEN").get() as { n: number }).n).toBe(450);
    expect(b.pragma("integrity_check", { simple: true })).toBe("ok");
    b.close();
    expect((await qt.get("/api/quan-tri/sao-luu")).body[0].tep).toBe(r.body.tep);
    const tq = (await qt.get("/api/tong-quan?soKH=KH2601")).body;
    expect(tq.heThong.saoLuuCuoi).toBeTruthy();
    expect(tq.heThong.quetToanVenCuoi).toBeTruthy();
  });

  it("học viên mới: NgaySinhMaHoa khác chuỗi gốc, giải mã đúng; QuanTri thấy đủ, trợ lý thấy dạng che", async () => {
    const qt = await dangNhapMau(app, "quantri");
    const r = await qt.post("/api/danh-muc/hoc-vien").send({
      MaHV: "HV9001", HoDem: "Trần Văn", Ten: "Mới", NgaySinh: "2004-03-15", GioiTinh: "Nam",
      MaCapBac: (t.db.prepare("SELECT MaCapBac FROM DM_CAPBAC LIMIT 1").get() as { MaCapBac: string }).MaCapBac,
      MaNganh: (t.db.prepare("SELECT MaNganh FROM DM_NGANH LIMIT 1").get() as { MaNganh: string }).MaNganh,
      MaDV: "c1-1", KhoaHoc: "K70",
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    const hv = t.db.prepare("SELECT NgaySinhMaHoa, MaGiaDanh FROM HOCVIEN WHERE MaHV = 'HV9001'").get() as { NgaySinhMaHoa: string; MaGiaDanh: string };
    expect(hv.NgaySinhMaHoa).not.toContain("2004");
    expect(giaiMaAes(hv.NgaySinhMaHoa)).toBe("2004-03-15");
    expect(hv.MaGiaDanh).toMatch(/^[0-9A-F]{16}$/);
    const dsQT = (await qt.get("/api/danh-muc/hoc-vien?q=HV9001")).body.dong;
    expect(dsQT[0].NgaySinh).toBe("15/03/2004");
    const tl = await dangNhapMau(app, "troly_qh");
    const dsTL = (await tl.get("/api/danh-muc/hoc-vien?q=HV9001")).body.dong;
    expect(dsTL[0].NgaySinh).toBe("**/**/2004");
    const tc = t.db.prepare("SELECT GiaTriMoi FROM NHATKY_THAYDOI WHERE TenBang = 'HOCVIEN' AND KhoaBanGhi = 'HV9001'").get() as { GiaTriMoi: string };
    expect(tc.GiaTriMoi).not.toContain("2004");
    expect((await qt.post("/api/danh-muc/hoc-vien").send({ ...{ MaHV: "HV9001" } })).status).toBe(400);
  });

  it("tạo tài khoản, mật khẩu tạm đăng nhập được; khoá thì không vào; không tự khoá mình", async () => {
    const qt = await dangNhapMau(app, "quantri");
    const r = await qt.post("/api/quan-tri/nguoi-dung").send({ tenDangNhap: "chihuy_moi", maCB: "CB013", maVT: "VT03", hoSo: "ChiHuy", maDVPhamVi: "c3" });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    datLaiGioiHan();
    const a = request.agent(app);
    const dn = await a.post("/api/auth/login").send({ tenDangNhap: "chihuy_moi", matKhau: r.body.matKhauTam });
    expect(dn.status).toBe(200);
    await qt.patch(`/api/quan-tri/nguoi-dung/${r.body.maND}`).send({ trangThai: "Khoá" }).expect(200);
    expect((await a.get("/api/auth/me")).status).toBe(423);
    const maQT = (t.db.prepare("SELECT MaND FROM NGUOIDUNG WHERE TenDangNhap = 'quantri'").get() as { MaND: string }).MaND;
    expect((await qt.patch(`/api/quan-tri/nguoi-dung/${maQT}`).send({ trangThai: "Khoá" })).status).toBe(409);
    expect((await qt.post(`/api/quan-tri/nguoi-dung/${r.body.maND}/mo-khoa`)).status).toBe(200);
    const mk = await qt.post(`/api/quan-tri/nguoi-dung/${r.body.maND}/dat-lai-mat-khau`);
    expect(mk.body.matKhauTam).toMatch(/^.{12}$/);
    datLaiGioiHan();
    expect((await request(app).post("/api/auth/login").send({ tenDangNhap: "chihuy_moi", matKhau: mk.body.matKhauTam })).status).toBe(200);
    const nk = (await qt.get("/api/quan-tri/nhat-ky-truy-cap?maND=chihuy_moi")).body;
    expect(nk.tong).toBeGreaterThanOrEqual(2);
  });
});
