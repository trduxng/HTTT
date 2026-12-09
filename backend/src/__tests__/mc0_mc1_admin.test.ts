/**
 * Kiểm thử tích hợp PR-02 (MC-1 Đợt kiểm tra) & PR-08 (MC-0 Quản trị 3 thẻ).
 * Bao gồm: CRUD đợt kiểm tra + phân công 4 bàn chấm, che ngày sinh HOCVIEN theo vai trò,
 * TH2 (sửa ngầm điểm trong SQLite -> quét toàn vẹn phát hiện lệch MaKiemTra),
 * kiểm tra chuỗi MaBamChuoi, mở khoá/đặt lại mật khẩu, sao lưu SQLite và dọn minh chứng hết hạn.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { maGiaDanh, maKiemTraKetQua, maKiemTraPhieu } from "../core/crypto.js";
import type { Db } from "../core/db.js";
import { seedDanhMuc } from "../seed/danh_muc.js";
import { seedPhieuMau } from "../seed/phieu_mau.js";
import { seedTaiKhoan } from "../seed/tai_khoan.js";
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

beforeAll(async () => {
  const tam = taoDbTam("mc0-mc1");
  db = tam.db;
  don = tam.don;
  seedDanhMuc(db);
  await seedTaiKhoan(db, { vong: 1000, hocVien: true });
  seedPhieuMau(db);
});

afterAll(() => {
  don();
});

describe("PR-02 (MC-1): Đợt kiểm tra và phân công 4 bàn chấm", () => {
  it("Trợ lý lập đợt kiểm tra mới, phân công 4 bàn chấm, cập nhật và ghi NHATKY_THAYDOI", async () => {
    const cu = process.env.HTTT_PHAM_VI;
    process.env.HTTT_PHAM_VI = "thu-nghiem";
    try {
      const troLy = await dangNhap("troly", "12345678");

      const ds0 = await troLy.get("/api/ke-hoach");
      expect(ds0.status).toBe(200);
      expect(ds0.body.danhSach.length).toBeGreaterThanOrEqual(2);
      expect(ds0.body.phamVi).toBe("thu-nghiem");

      const tao = await troLy.post("/api/ke-hoach").send({
        soKH: "KH2602",
        namHoc: "2026-2027",
        dotKT: 2,
        tuNgay: "2027-01-10",
        denNgay: "2027-01-11",
        hanPhucTra: "2027-01-18",
        phanCongBan: [
          { maBan: "BAN01", maBai: "BAI02", maCBGiamKhao: "CB101", maCBToTruong: "CB201" },
          { maBan: "BAN02", maBai: "BAI01", maCBGiamKhao: "CB102", maCBToTruong: "CB202" },
          { maBan: "BAN03", maBai: "BAI02", maCBGiamKhao: "CB103", maCBToTruong: "CB203" },
          { maBan: "BAN04", maBai: "BAI01", maCBGiamKhao: "CB104", maCBToTruong: "CB204" },
        ],
      });
      expect(tao.status).toBe(201);
      expect(tao.body.soKH).toBe("KH2602");
      expect(tao.body.phanCongBan).toHaveLength(4);
      expect(tao.body.phanCongBan.find((b: { maBan: string }) => b.maBan === "BAN01").maBai).toBe("BAI02");
      expect(tao.body.phanCongBan.find((b: { maBan: string }) => b.maBan === "BAN01").maCBGiamKhao).toBe("CB101");
      expect(tao.body.lichKiemTra).toBeUndefined(); // ẩn ở chế độ thu-nghiem

      const sua = await troLy.put("/api/ke-hoach/KH2602").send({
        namHoc: "2026-2027",
        dotKT: 2,
        tuNgay: "2027-01-12",
        denNgay: "2027-01-13",
        hanPhucTra: "2027-01-20",
        phanCongBan: [{ maBan: "BAN01", maBai: "BAI01", maCBGiamKhao: "CB105", maCBToTruong: "CB201" }],
      });
      expect(sua.status).toBe(200);
      expect(sua.body.tuNgay).toBe("2027-01-12");
      expect(sua.body.phanCongBan.find((b: { maBan: string }) => b.maBan === "BAN01").maCBGiamKhao).toBe("CB105");
    } finally {
      if (cu === undefined) delete process.env.HTTT_PHAM_VI;
      else process.env.HTTT_PHAM_VI = cu;
    }

    const troLy = await dangNhap("troly", "12345678");

    // Ràng buộc ngày và tổ trưởng khác giám khảo
    const saiNgay = await troLy.post("/api/ke-hoach").send({
      soKH: "KH2699",
      namHoc: "2026-2027",
      dotKT: 9,
      tuNgay: "2027-02-10",
      denNgay: "2027-02-09",
      hanPhucTra: "2027-02-15",
    });
    expect(saiNgay.status).toBe(400);

    const trungGKTT = await troLy.put("/api/ke-hoach/KH2602").send({
      namHoc: "2026-2027",
      dotKT: 2,
      tuNgay: "2027-01-12",
      denNgay: "2027-01-13",
      hanPhucTra: "2027-01-20",
      phanCongBan: [{ maBan: "BAN01", maBai: "BAI01", maCBGiamKhao: "CB101", maCBToTruong: "CB101" }],
    });
    expect(trungGKTT.status).toBe(400);
  });

  it("Chặn người không có quyền KEHOACH.SUA khi tạo/sửa đợt", async () => {
    const chiHuy = await dangNhap("chihuy_c1", "12345678");
    expect((await chiHuy.get("/api/ke-hoach")).status).toBe(200);
    expect(
      (
        await chiHuy.post("/api/ke-hoach").send({
          soKH: "KH9999",
          namHoc: "2026-2027",
          dotKT: 8,
          tuNgay: "2027-03-01",
          denNgay: "2027-03-02",
          hanPhucTra: "2027-03-10",
        })
      ).status,
    ).toBe(403);
  });
});

describe("PR-08 (MC-0 Thẻ 1): Danh mục và che ngày sinh HOCVIEN theo vai trò", () => {
  it("Chỉ huy c1 chỉ thấy học viên c1 và ngày sinh bị che /**/YYYY; Quản trị thấy ngày sinh giải mã", async () => {
    const chiHuy = await dangNhap("chihuy_c1", "12345678");
    const resCH = await chiHuy.get("/api/danh-muc/hoc-vien");
    expect(resCH.status).toBe(200);
    expect(resCH.body.danhSach.length).toBe(73); // quân số c1
    for (const hv of resCH.body.danhSach) {
      expect(hv.maDV.startsWith("c1-")).toBe(true);
      expect(hv.daCheNgaySinh).toBe(true);
      expect(hv.ngaySinh).toMatch(/^\/\*\*\/\d{4}$/);
    }

    const quanTri = await dangNhap("quantri", "12345678");
    const resQT = await quanTri.get("/api/danh-muc/hoc-vien?q=HV0001");
    expect(resQT.status).toBe(200);
    expect(resQT.body.danhSach[0].daCheNgaySinh).toBe(false);
    expect(resQT.body.danhSach[0].ngaySinh).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("Quản trị thêm học viên mới sinh NgaySinhMaHoa AES-256-GCM và MaGiaDanh HMAC; Trợ lý bị chặn 403", async () => {
    const troLy = await dangNhap("troly", "12345678");
    expect((await troLy.post("/api/danh-muc/hoc-vien").send({ maHV: "HV9999" })).status).toBe(403);

    const quanTri = await dangNhap("quantri", "12345678");
    const tao = await quanTri.post("/api/danh-muc/hoc-vien").send({
      maHV: "HV9001",
      hoDem: "Nguyễn Minh",
      ten: "Tâm",
      ngaySinh: "2005-08-19",
      gioiTinh: "Nam",
      maCapBac: "HB2",
      maNganh: "CNTT",
      maDV: "c1-1",
      khoaHoc: "K26",
    });
    expect(tao.status).toBe(201);
    expect(tao.body.maGiaDanh).toBe(maGiaDanh("HV9001"));
    expect(tao.body.maGiaDanh).toHaveLength(16);

    const rowDb = db.prepare("SELECT NgaySinhMaHoa, MaGiaDanh FROM HOCVIEN WHERE MaHV = 'HV9001'").get() as {
      NgaySinhMaHoa: string;
      MaGiaDanh: string;
    };
    expect(rowDb.NgaySinhMaHoa).not.toContain("2005");
    expect(rowDb.MaGiaDanh).toBe(maGiaDanh("HV9001"));
  });
});

describe("PR-08 (MC-0 Thẻ 2 & 3): Tài khoản, nhật ký, chuỗi băm, sao lưu, TH2 toàn vẹn", () => {
  it("Mở khoá tài khoản, đặt lại mật khẩu (cập nhật DoiMatKhauLuc, cắt phiên cũ) và kiểm tra chuỗi MaBamChuoi", async () => {
    const quanTri = await dangNhap("quantri", "12345678");

    // Tạo tài khoản mới
    const tao = await quanTri.post("/api/quan-tri/nguoi-dung").send({
      tenDangNhap: "test_admin_user",
      maVT: "VT03",
      hoSo: "ChiHuy",
      maDVPhamVi: "c2",
    });
    expect(tao.status).toBe(201);
    const { maND, matKhauMoi: mkBanDau } = tao.body as { maND: string; matKhauMoi: string };
    expect(mkBanDau.length).toBeGreaterThanOrEqual(8);

    // Đăng nhập bằng tài khoản mới
    const phienCu = await dangNhap("test_admin_user", mkBanDau);
    expect((await phienCu.get("/api/auth/me")).status).toBe(200);

    // Khoá rồi mở khoá
    const khoa = await quanTri.put(`/api/quan-tri/nguoi-dung/${maND}`).send({ trangThai: "Khoá" });
    expect(khoa.status).toBe(200);
    expect((await phienCu.get("/api/auth/me")).status).toBe(423);

    const moKhoa = await quanTri.post(`/api/quan-tri/nguoi-dung/${maND}/mo-khoa`);
    expect(moKhoa.status).toBe(200);
    expect(moKhoa.body.trangThai).toBe("Hoạt động");

    // Đăng nhập lại rồi admin đặt lại mật khẩu -> phiên cũ bị cắt, đăng nhập được bằng MK mới
    const phienTruocReset = await dangNhap("test_admin_user", mkBanDau);
    await new Promise((r) => setTimeout(r, 10));
    const reset = await quanTri.post(`/api/quan-tri/nguoi-dung/${maND}/dat-lai-mat-khau`);
    expect(reset.status).toBe(200);
    expect(reset.body.matKhauMoi).toBeTruthy();
    expect(reset.body.doiMatKhauLuc).toBeTruthy();

    expect((await phienTruocReset.get("/api/auth/me")).status).toBe(401);
    const phienMoi = await dangNhap("test_admin_user", reset.body.matKhauMoi);
    expect((await phienMoi.get("/api/auth/me")).status).toBe(200);

    // Kiểm tra chuỗi băm NHATKY_THAYDOI
    const chuoi = await quanTri.get("/api/quan-tri/kiem-tra-chuoi-nhat-ky");
    expect(chuoi.status).toBe(200);
    expect(chuoi.body.hopLe).toBe(true);
    expect(chuoi.body.tong).toBeGreaterThan(0);
  });

  it("TH2: Sửa ngầm điểm trực tiếp trong SQLite -> quét toàn vẹn phát hiện lệch MaKiemTra trên PHIEUCHAM và KETQUA", async () => {
    const quanTri = await dangNhap("quantri", "12345678");

    // Trước khi sửa ngầm: toàn vẹn 100%
    const truoc = await quanTri.post("/api/quan-tri/quet-toan-ven");
    expect(truoc.status).toBe(200);
    expect(truoc.body.hopLe).toBe(true);
    expect(truoc.body.phieuChamLoi).toHaveLength(0);
    expect(truoc.body.ketQuaLoi).toHaveLength(0);

    // Chọn 1 phiếu chấm và 1 kết quả để mô phỏng sửa ngầm trực tiếp file SQLite
    const pc = db
      .prepare("SELECT SoPhieu, SoKH, MaHV, LanKT, TrangThai, MaKiemTra FROM PHIEUCHAM WHERE TrangThai = 'Đã xác nhận' LIMIT 1")
      .get() as { SoPhieu: string; SoKH: string; MaHV: string; LanKT: number; TrangThai: string; MaKiemTra: string };
    const kq = db
      .prepare("SELECT SoKH, MaHV, DiemTB, MaXL, PhaiKTLai, TrangThaiDuyet, MaKiemTra FROM KETQUA LIMIT 1")
      .get() as { SoKH: string; MaHV: string; DiemTB: number; MaXL: string; PhaiKTLai: string; TrangThaiDuyet: string; MaKiemTra: string };

    // Lưu định nghĩa trigger, gỡ tạm để mô phỏng kẻ tấn công sửa thẳng tệp SQLite ngoài ứng dụng
    const trgs = db
      .prepare(
        `SELECT name, sql FROM sqlite_master WHERE type = 'trigger'
          AND name IN ('trg_block_upd_ct_phieucham_xacnhan', 'trg_block_update_ketqua_daduyet')`,
      )
      .all() as Array<{ name: string; sql: string }>;

    for (const t of trgs) db.exec(`DROP TRIGGER ${t.name}`);
    const ctCu = db
      .prepare(
        `SELECT ct.MaDT, ct.Diem, dt.DiemToiDa
           FROM CT_PHIEUCHAM ct
           JOIN DONGTAC dt ON dt.MaDT = ct.MaDT
          WHERE ct.SoPhieu = ? ORDER BY ct.MaDT LIMIT 1`,
      )
      .get(pc.SoPhieu) as {
      MaDT: string;
      Diem: number;
      DiemToiDa: number;
    };
    const diemGia = ctCu.Diem >= ctCu.DiemToiDa * 0.5 ? 0 : ctCu.DiemToiDa;
    db.prepare("UPDATE CT_PHIEUCHAM SET Diem = ? WHERE SoPhieu = ? AND MaDT = ?").run(diemGia, pc.SoPhieu, ctCu.MaDT);
    db.prepare("UPDATE KETQUA SET DiemTB = ? WHERE SoKH = ? AND MaHV = ?").run(kq.DiemTB >= 9 ? 4.5 : 9.9, kq.SoKH, kq.MaHV);
    for (const t of trgs) db.exec(t.sql);

    // Quét toàn vẹn phải phát hiện chính xác cả 2 bản ghi bị sửa ngầm
    const sau = await quanTri.post("/api/quan-tri/quet-toan-ven");
    expect(sau.status).toBe(200);
    expect(sau.body.hopLe).toBe(false);
    expect(sau.body.phieuChamLoi.some((x: { soPhieu: string }) => x.soPhieu === pc.SoPhieu)).toBe(true);
    expect(sau.body.ketQuaLoi.some((x: { soKH: string; maHV: string }) => x.soKH === kq.SoKH && x.maHV === kq.MaHV)).toBe(true);

    // Khôi phục lại dữ liệu nguyên vẹn cho các test sau
    for (const t of trgs) db.exec(`DROP TRIGGER ${t.name}`);
    db.prepare("UPDATE CT_PHIEUCHAM SET Diem = ? WHERE SoPhieu = ? AND MaDT = ?").run(ctCu.Diem, pc.SoPhieu, ctCu.MaDT);
    db.prepare("UPDATE KETQUA SET DiemTB = ? WHERE SoKH = ? AND MaHV = ?").run(kq.DiemTB, kq.SoKH, kq.MaHV);
    for (const t of trgs) db.exec(t.sql);

    // Xác nhận hàm tính khớp lại
    const cts = db.prepare("SELECT MaDT, Diem FROM CT_PHIEUCHAM WHERE SoPhieu = ?").all(pc.SoPhieu) as Array<{ MaDT: string; Diem: number }>;
    expect(
      maKiemTraPhieu(
        pc.SoPhieu,
        pc.SoKH,
        pc.MaHV,
        pc.LanKT,
        cts.map((c) => [c.MaDT, c.Diem]),
        pc.TrangThai,
      ),
    ).toBe(pc.MaKiemTra);
    expect(maKiemTraKetQua(kq.SoKH, kq.MaHV, kq.DiemTB, kq.MaXL, kq.PhaiKTLai, kq.TrangThaiDuyet)).toBe(kq.MaKiemTra);
  });

  it("Sao lưu SQLite và dọn ảnh minh chứng quá hạn lưu trữ", async () => {
    const quanTri = await dangNhap("quantri", "12345678");

    // Sao lưu
    const sl = await quanTri.post("/api/quan-tri/sao-luu");
    expect(sl.status).toBe(201);
    expect(sl.body.tenTep).toMatch(/^httt_\d{8}_\d{6}\.db$/);
    expect(sl.body.kichThuoc).toBeGreaterThan(0);

    const dsSL = await quanTri.get("/api/quan-tri/sao-luu");
    expect(dsSL.status).toBe(200);
    expect(dsSL.body.danhSach.some((x: { tenTep: string }) => x.tenTep === sl.body.tenTep)).toBe(true);

    // Dọn minh chứng hết hạn
    const phieus = db
      .prepare("SELECT SoPhieu FROM PHIEUCHAM WHERE NOT EXISTS (SELECT 1 FROM MINHCHUNG m WHERE m.SoPhieu = PHIEUCHAM.SoPhieu) LIMIT 2")
      .all() as Array<{ SoPhieu: string }>;
    const tepHetHan = path.join(os.tmpdir(), `mc-hethan-${Date.now()}.jpg`);
    fs.writeFileSync(tepHetHan, "fake-image-data");

    db.prepare(
      `INSERT INTO MINHCHUNG (MaMC, SoPhieu, DuongDan, ThoiDiemGhi, MaBamTep, MaKhoa, HanLuuTru)
       VALUES (?, ?, ?, '2025-01-01 08:00:00', 'abc', 'K1', '2025-12-31')`,
    ).run("MC_HETHAN", phieus[0]!.SoPhieu, tepHetHan);
    db.prepare(
      `INSERT INTO MINHCHUNG (MaMC, SoPhieu, DuongDan, ThoiDiemGhi, MaBamTep, MaKhoa, HanLuuTru)
       VALUES (?, ?, ?, '2026-12-01 08:00:00', 'def', 'K1', '2099-12-31')`,
    ).run("MC_CONHAN", phieus[1]!.SoPhieu, "/khong-can-xoa.jpg");

    const donKQ = await quanTri.post("/api/quan-tri/don-minh-chung");
    expect(donKQ.status).toBe(200);
    expect(donKQ.body.soBanGhiDaXoa).toBe(1);
    expect(donKQ.body.soTepDaXoa).toBe(1);
    expect(fs.existsSync(tepHetHan)).toBe(false);

    const conLai = (db.prepare("SELECT MaMC FROM MINHCHUNG").all() as Array<{ MaMC: string }>).map((x) => x.MaMC);
    expect(conLai).toContain("MC_CONHAN");
    expect(conLai).not.toContain("MC_HETHAN");
  });
});
