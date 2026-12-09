/**
 * Kiểm thử tích hợp Giai đoạn 2 (PR-10 Phúc tra R1–R4 & PR-12 Báo cáo MB08/09, DSS QD1–QD6, ISR-I/ISR-R).
 * - Kiểm tra cờ HTTT_PHAM_VI=thu-nghiem -> trả 404 toàn bộ API Giai đoạn 2.
 * - Kiểm tra khi bật HTTT_PHAM_VI=day-du: R1–R4, chấm lại điều chỉnh KETQUA hợp lệ qua trigger TH1,
 *   MB08/MB09, QD1–QD6, xử lý cảnh báo và lấy mẫu đối chứng ISR-R (5% + lệch > 2σ).
 */
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { kiemChuoiThayDoi } from "../core/audit.js";
import type { Db } from "../core/db.js";
import { seedDanhMuc } from "../seed/danh_muc.js";
import { seedDuLieuGD2 } from "../seed/du_lieu_gd2.js";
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
  const tam = taoDbTam("gd2-phuctra-dss");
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

describe("Cờ phạm vi HTTT_PHAM_VI=thu-nghiem ẩn toàn bộ API Giai đoạn 2", () => {
  it("Trả 404 cho các API phúc tra, báo cáo và DSS khi HTTT_PHAM_VI=thu-nghiem", async () => {
    delete process.env.HTTT_PHAM_VI;
    const troLy = await dangNhap("troly", "12345678");

    expect((await troLy.get("/api/phuc-tra")).status).toBe(404);
    expect((await troLy.get("/api/bao-cao/mb08")).status).toBe(404);
    expect((await troLy.get("/api/bao-cao/mb09")).status).toBe(404);
    expect((await troLy.get("/api/dss/tong-hop")).status).toBe(404);
    expect((await troLy.post("/api/dss/doi-chung/lay-mau").send({ soKH: "KH2601" })).status).toBe(404);
    expect((await troLy.put("/api/ke-hoach/KH2601/chi-tiet-gd2").send({})).status).toBe(404);
  });
});

describe("PR-10 (HTTT_PHAM_VI=day-du): Phúc tra R1–R4 & cập nhật KETQUA qua trigger", () => {
  it("R1 quá hạn -> Không xem xét; hợp lệ -> Chờ phúc tra; R4 chặn trùng; phân công GK khác lần 1; chấm lại điều chỉnh KETQUA + MaKiemTra hợp lệ", async () => {
    process.env.HTTT_PHAM_VI = "day-du";
    try {
      // Lấy 1 học viên đã có KETQUA 'Đã duyệt' kèm PHIEUCHAM 'Đã xác nhận' trong seed
      const pc = db
        .prepare(
          `SELECT kq.SoKH, kq.MaHV, pc.SoPhieu, pc.MaCB, kh.HanPhucTra
             FROM KETQUA kq
             JOIN PHIEUCHAM pc ON pc.SoKH = kq.SoKH AND pc.MaHV = kq.MaHV AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận'
             JOIN KEHOACH kh ON kh.SoKH = kq.SoKH
            WHERE kq.TrangThaiDuyet = 'Đã duyệt'
            LIMIT 1`,
        )
        .get() as { SoKH: string; MaHV: string; SoPhieu: string; MaCB: string; HanPhucTra: string };
    const ct1 = {
      ...(db
        .prepare(
          `SELECT ct.MaDT, ct.Diem, dt.DiemToiDa
             FROM CT_PHIEUCHAM ct
             JOIN DONGTAC dt ON dt.MaDT = ct.MaDT
            WHERE ct.SoPhieu = ?
            ORDER BY dt.ThuTu LIMIT 1`,
        )
        .get(pc.SoPhieu) as { MaDT: string; Diem: number; DiemToiDa: number }),
    };

      const hv = await dangNhap(pc.MaHV, "12345678");

      // R1: Nộp sau HanPhucTra -> Không xem xét + tự sinh PHIEUTRALOI
      // Ngày nộp lấy theo máy chủ: đặt hạn phúc tra của đợt về quá khứ để thử R1, rồi mở lại hạn.
      db.prepare("UPDATE KEHOACH SET HanPhucTra = '2026-05-26' WHERE SoKH = ?").run(pc.SoKH);
      const quaHan = await hv.post("/api/phuc-tra/don").send({
        soKH: pc.SoKH,
        ngayNop: "2026-01-01",
        chiTiet: [{ maDT: ct1.MaDT, lyDoDeNghi: "Đề nghị xem lại điểm" }],
      });
      expect(quaHan.status).toBe(201);
      expect(quaHan.body.trangThai).toBe("Không xem xét");
      expect(quaHan.body.soPTL).toBeTruthy();

      // Hợp lệ R1–R4 (nộp trong hạn) -> Chờ phúc tra
      db.prepare("UPDATE KEHOACH SET HanPhucTra = '2099-12-31' WHERE SoKH = ?").run(pc.SoKH);
      const hopLe = await hv.post("/api/phuc-tra/don").send({
        soKH: pc.SoKH,
        ngayNop: pc.HanPhucTra,
        chiTiet: [{ maDT: ct1.MaDT, lyDoDeNghi: "Đề nghị chấm lại mục 1" }],
      });
      expect(hopLe.status).toBe(201);
      expect(hopLe.body.trangThai).toBe("Chờ phúc tra");
      const soDon = hopLe.body.soDon as string;

      // R4: Nộp lại cùng mục trong cùng đợt -> Không xem xét
      const trungR4 = await hv.post("/api/phuc-tra/don").send({
        soKH: pc.SoKH,
        ngayNop: pc.HanPhucTra,
        chiTiet: [{ maDT: ct1.MaDT, lyDoDeNghi: "Nộp lần 2" }],
      });
      expect(trungR4.status).toBe(201);
      expect(trungR4.body.trangThai).toBe("Không xem xét");
      expect(trungR4.body.lyDoKhongXet).toContain("R4");

      // Phân công giám khảo: trùng GK lần 1 -> 400; khác GK lần 1 -> 200
      const troLy = await dangNhap("troly", "12345678");
      const trungGK = await troLy.post(`/api/phuc-tra/${soDon}/phan-cong`).send({ maCBPhucTra: pc.MaCB });
      expect(trungGK.status).toBe(400);

      const gkKhac = pc.MaCB === "CB101" ? "CB102" : "CB101";
      const phanCong = await troLy.post(`/api/phuc-tra/${soDon}/phan-cong`).send({ maCBPhucTra: gkKhac });
      expect(phanCong.status).toBe(200);

      // Giám khảo khác chấm lại -> điều chỉnh điểm -> KETQUA cập nhật hợp lệ qua trigger TH1
      const gkLogin = gkKhac === "CB102" ? "giamkhao02" : "giamkhao01";
      const gkAgent = await dangNhap(gkLogin, "12345678");
      // Giám khảo khác (không được giao đơn này) không thấy và không chấm lại được.
      const gkLa = await dangNhap(gkLogin === "giamkhao01" ? "giamkhao03" : "giamkhao01", "12345678");
      expect((await gkLa.post(`/api/phuc-tra/${soDon}/cham-lai`).send({ chiTiet: [{ maDT: ct1.MaDT, diemMoi: 0 }] })).status).toBe(403);
      expect(((await gkLa.get("/api/phuc-tra")).body.danhSach as Array<{ soDon: string }>).some((d) => d.soDon === soDon)).toBe(false);
      const diemMoi = ct1.Diem >= ct1.DiemToiDa * 0.5 ? 0 : ct1.DiemToiDa;
      const chamLai = await gkAgent.post(`/api/phuc-tra/${soDon}/cham-lai`).send({
        chiTiet: [{ maDT: ct1.MaDT, diemMoi }],
      });
      expect(chamLai.status).toBe(200);
      expect(chamLai.body.ketLuan).toBe("Điều chỉnh");
      expect(chamLai.body.diemTBMoi).toBeTypeOf("number");

      // Kiểm tra toàn vẹn MaKiemTra sau khi điều chỉnh phúc tra
      const quanTri = await dangNhap("quantri", "12345678");
      const quet = await quanTri.post("/api/quan-tri/quet-toan-ven");
      expect(quet.status).toBe(200);
      expect(quet.body.hopLe).toBe(true);
      expect(kiemChuoiThayDoi(db).hopLe).toBe(true);
    } finally {
      delete process.env.HTTT_PHAM_VI;
    }
  });
});

describe("PR-12 (HTTT_PHAM_VI=day-du): Báo cáo MB08/MB09, DSS QD1–QD6 & ISR-R", () => {
  it("Trả báo cáo MB08/MB09, tính QD1–QD6, xử lý cảnh báo và lấy mẫu đối chứng ISR-R", async () => {
    process.env.HTTT_PHAM_VI = "day-du";
    try {
      const troLy = await dangNhap("troly", "12345678");

      // MB08 & MB09 (kèm cột vắng và Mục II tình hình phúc tra)
      const mb08 = await troLy.get("/api/bao-cao/mb08?soKH=KH2601");
      expect(mb08.status).toBe(200);
      expect(mb08.body.mau).toBe("MB08");
      expect(mb08.body.donVi.length).toBeGreaterThan(0);
      expect(typeof mb08.body.donVi[0].vang).toBe("number");
      expect(typeof mb08.body.tongHop.tongVang).toBe("number");
      expect(mb08.body.phucTra).toMatchObject({
        soDonNhan: expect.any(Number),
        soDonHopLe: expect.any(Number),
        soDieuChinh: expect.any(Number),
      });

      // Mở rộng MC-1 GĐ2: lưu LICHKIEMTRA, CHITIEU_HUANLUYEN, KEHOACH_LUYENTAP
      const thangDot = (mb08.body.dot.tuNgay as string).slice(0, 7);
      const gd2Save = await troLy.put("/api/ke-hoach/KH2601/chi-tiet-gd2").send({
        lichKiemTra: [{ maDV: "c1", ngayKT: mb08.body.dot.tuNgay, buoi: "Sáng", maBai: "BAI01" }],
        chiTieu: [{ maDV: "c1", tyLeDatKH: 92, tyLeKhaGioiKH: 65 }],
        keHoachLuyenTap: [{ maDV: "c1", thang: thangDot, soBuoiKH: 8, soLuotKH: 520 }],
      });
      expect(gd2Save.status).toBe(200);
      expect(gd2Save.body.chiTieu.some((c: { maDV: string; tyLeDatKH: number }) => c.maDV === "c1" && c.tyLeDatKH === 92)).toBe(true);
      expect(gd2Save.body.lichKiemTra.some((l: { maDV: string; buoi: string }) => l.maDV === "c1" && l.buoi === "Sáng")).toBe(true);
      expect(gd2Save.body.keHoachLuyenTap.some((k: { maDV: string; soBuoiKH: number }) => k.maDV === "c1" && k.soBuoiKH === 8)).toBe(true);

      const mb09 = await troLy.get("/api/bao-cao/mb09?thang=2026-12");
      expect(mb09.status).toBe(200);
      expect(mb09.body.mau).toBe("MB09");
      expect(mb09.body.donVi).toHaveLength(6);

      // DSS tổng hợp (QD1–QD6 + ISR-I PHANTICH_TONGHOP)
      const dss = await troLy.get("/api/dss/tong-hop?soKH=KH2601");
      expect(dss.status).toBe(200);
      expect(dss.body.phanTichDongTac).toHaveLength(40);
      expect(dss.body.qd.qd1).toHaveLength(6);
      expect(Array.isArray(dss.body.qd.qd6)).toBe(true);

      // Nếu có cảnh báo mới -> test xử lý cảnh báo
      const cbMoi = (dss.body.canhBao as Array<{ maCanhBao: string; trangThai: string }>).find(
        (c) => c.trangThai === "Mới",
      );
      if (cbMoi) {
        // Trợ lý và Ban Giám đốc chỉ xem cảnh báo; Trưởng phòng ĐT ghi quyết định xử lý.
        const nd = { quyetDinh: "x" };
        expect((await troLy.post(`/api/dss/canh-bao/${cbMoi.maCanhBao}/xu-ly`).send(nd)).status).toBe(403);
        const bgd = await dangNhap("bgd", "12345678");
        expect((await bgd.post(`/api/dss/canh-bao/${cbMoi.maCanhBao}/xu-ly`).send(nd)).status).toBe(403);
        expect((await bgd.post("/api/dss/doi-chung/lay-mau").send({ soKH: "KH2601" })).status).toBe(403);
        const truongPhong = await dangNhap("truongphong", "12345678");
        const xl = await truongPhong.post(`/api/dss/canh-bao/${cbMoi.maCanhBao}/xu-ly`).send({
          quyetDinh: "Tăng cường 2 buổi luyện tập bổ sung trong tuần",
        });
        expect(xl.status).toBe(200);
        expect(xl.body.trangThai).toBe("Đã xử lý");
      }

      // ISR-R: Lấy mẫu đối chứng 5% + lệch > 2σ
      const mau = await troLy.post("/api/dss/doi-chung/lay-mau").send({ soKH: "KH2601" });
      expect(mau.status).toBe(201);
      expect(mau.body.soMauMoi).toBeGreaterThanOrEqual(1);
    } finally {
      delete process.env.HTTT_PHAM_VI;
    }
  });
});

describe("Bộ dữ liệu mới (KH2602 + dữ liệu Giai đoạn 2)", () => {
  it("Nạp đủ đợt KH2602 và dữ liệu GĐ2 idempotent, giữ toàn vẹn MaKiemTra và chuỗi MaBamChuoi", async () => {
    process.env.HTTT_PHAM_VI = "day-du";
    try {
      const kq1 = seedDuLieuGD2(db);
      expect(kq1.dotMoi).toBe("KH2602");
      expect(kq1.lichKT).toBeGreaterThanOrEqual(10);
      expect(kq1.chiTieu).toBeGreaterThanOrEqual(16);
      expect(kq1.keHoachLT).toBeGreaterThanOrEqual(10);
      expect(kq1.phieuDangKy).toBe(4);
      expect(kq1.phieuNhanXet).toBe(12);
      expect(kq1.donPhucTra).toBe(4);
      expect(kq1.canhBao).toBeGreaterThanOrEqual(3);

      // Idempotent khi chạy lại lần 2
      const kq2 = seedDuLieuGD2(db);
      expect(kq2.phieuDangKy).toBe(0);
      expect(kq2.donPhucTra).toBe(0);

      // Toàn vẹn KETQUA + NHATKY_THAYDOI sau khi seedDuLieuGD2 điều chỉnh phúc tra mẫu
      const quanTri = await dangNhap("quantri", "12345678");
      const quet = await quanTri.post("/api/quan-tri/quet-toan-ven");
      expect(quet.status).toBe(200);
      expect(quet.body.hopLe).toBe(true);
      expect(kiemChuoiThayDoi(db).hopLe).toBe(true);
    } finally {
      delete process.env.HTTT_PHAM_VI;
    }
  });
});
