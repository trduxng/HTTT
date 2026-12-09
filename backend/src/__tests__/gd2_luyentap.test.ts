/**
 * Test Giai đoạn 2 — PR-11 (m06_training: MB06 Đăng ký luyện tập, MB07 Phiếu nhận xét, Học viên xem của mình).
 * - Khi HTTT_PHAM_VI=thu-nghiem (mặc định): tất cả API /api/luyen-tap/* trả 404 KHONG_TIM_THAY.
 * - Khi HTTT_PHAM_VI=day-du: tạo MB06 (có lọc phạm vi MaDVPhamVi), lập MB07, học viên xem /api/luyen-tap/cua-toi.
 */
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { todayIso } from "../core/audit.js";
import type { Db } from "../core/db.js";
import { seedAll } from "../seed/seed_data.js";
import { taoDbTam } from "./helpers.js";

describe("Giai đoạn 2 — Luyện tập MB06/MB07 (PR-11)", () => {
  let db: Db;
  let donDb: () => void;
  let oldPhamVi: string | undefined;
  const app = createApp();

  beforeAll(async () => {
    oldPhamVi = process.env.HTTT_PHAM_VI;
    const tam = taoDbTam("gd2-luyentap");
    db = tam.db;
    donDb = tam.don;
    await seedAll(db, { vong: 1000, hocVien: true, phieuMau: true });
  });

  afterAll(() => {
    if (oldPhamVi === undefined) delete process.env.HTTT_PHAM_VI;
    else process.env.HTTT_PHAM_VI = oldPhamVi;
    donDb();
  });

  async function dangNhap(tenDangNhap: string, matKhau: string): Promise<string> {
    const res = await request(app).post("/api/auth/login").send({ tenDangNhap, matKhau });
    expect(res.status).toBe(200);
    return res.headers["set-cookie"]![0]!;
  }

  it("HTTT_PHAM_VI=thu-nghiem: mọi API /api/luyen-tap/* đều bị ẩn (404 KHONG_TIM_THAY)", async () => {
    process.env.HTTT_PHAM_VI = "thu-nghiem";
    const cookieTL = await dangNhap("troly", "12345678");

    const res1 = await request(app).get("/api/luyen-tap/danh-muc").set("Cookie", cookieTL);
    expect(res1.status).toBe(404);
    expect(res1.body.maLoi).toBe("KHONG_TIM_THAY");

    const res2 = await request(app).get("/api/luyen-tap/dang-ky").set("Cookie", cookieTL);
    expect(res2.status).toBe(404);

    const res3 = await request(app).get("/api/luyen-tap/cua-toi").set("Cookie", cookieTL);
    expect(res3.status).toBe(404);
  });

  it("HTTT_PHAM_VI=day-du: lập MB06 theo phạm vi, lập MB07 và học viên xem /api/luyen-tap/cua-toi", async () => {
    process.env.HTTT_PHAM_VI = "day-du";
    const cookieC3 = await dangNhap("chihuy_c3", "12345678");
    const cookieGK = await dangNhap("giamkhao01", "12345678");

    // Lấy 1 học viên thuộc c3
    const hvC3 = db
      .prepare("SELECT h.MaHV FROM HOCVIEN h JOIN DONVI d ON d.MaDV = h.MaDV WHERE d.MaDVCapTren = 'c3' ORDER BY h.MaHV LIMIT 1")
      .get() as { MaHV: string };
    expect(hvC3?.MaHV).toBeTruthy();

    // 1. Gợi ý QD3 & danh mục
    const dmRes = await request(app).get("/api/luyen-tap/danh-muc").set("Cookie", cookieC3);
    expect(dmRes.status).toBe(200);
    expect(dmRes.body.donVi).toHaveLength(1);
    expect(dmRes.body.donVi[0].maDV).toBe("c3");
    expect(Array.isArray(dmRes.body.goiYUuTien)).toBe(true);

    // 2. Chỉ huy c3 bị chặn 403 nếu lập MB06 cho c1
    const ngayTap = todayIso();
    const chanC1 = await request(app)
      .post("/api/luyen-tap/dang-ky")
      .set("Cookie", cookieC3)
      .send({ maDV: "c1", ngayTap, buoi: "Chiều", maBai: "BAI01", maCBHuongDan: "CB101", hocVien: [{ maHV: "HV0001" }] });
    expect(chanC1.status).toBe(403);

    // 3. Chỉ huy c3 lập MB06 hợp lệ cho c3
    const taoMB06 = await request(app)
      .post("/api/luyen-tap/dang-ky")
      .set("Cookie", cookieC3)
      .send({
        maDV: "c3",
        ngayTap,
        buoi: "Chiều",
        maBai: "BAI01",
        maCBHuongDan: "CB101",
        hocVien: [{ maHV: hvC3.MaHV, ghiChu: "Luyện tập động tác đi đều" }],
      });
    expect(taoMB06.status).toBe(201);
    const soPDK = taoMB06.body.soPDK as string;
    expect(soPDK).toMatch(/^PDK/);

    // 4. Giám khảo (VT02) lập MB07 nhận xét lỗi động tác cho học viên đó
    const maLoiMau = (db.prepare("SELECT MaLoi FROM LOIDONGTAC ORDER BY MaLoi LIMIT 1").get() as { MaLoi: string }).MaLoi;
    const taoMB07 = await request(app)
      .post("/api/luyen-tap/nhan-xet")
      .set("Cookie", cookieGK)
      .send({
        soPDK,
        maHV: hvC3.MaHV,
        ketQuaSauBuoi: "Cần luyện tập tiếp",
        chiTiet: [
          {
            maLoi: maLoiMau,
            mucDo: "Trung bình",
            huongKhacPhuc: "Tập đánh tay đúng độ cao theo nhịp đếm 1-2",
          },
        ],
      });
    expect(taoMB07.status).toBe(201);
    expect(taoMB07.body.soPNX).toMatch(/^PNX/);

    // 5. Học viên đăng nhập xem /api/luyen-tap/cua-toi -> thấy đúng phiếu MB07 của mình
    const cookieHV = await dangNhap(hvC3.MaHV, "12345678");
    const cuaToi = await request(app).get("/api/luyen-tap/cua-toi").set("Cookie", cookieHV);
    expect(cuaToi.status).toBe(200);
    expect(cuaToi.body.maHV).toBe(hvC3.MaHV);
    expect(cuaToi.body.phieuNhanXet).toHaveLength(1);
    expect(cuaToi.body.phieuNhanXet[0].soPDK).toBe(soPDK);
    expect(cuaToi.body.phieuNhanXet[0].chiTiet[0].maLoi).toBe(maLoiMau);

    // Học viên khác không thấy phiếu của hvC3
    const cookieHVKhac = await dangNhap("HV0001", "12345678");
    const khac = await request(app).get("/api/luyen-tap/cua-toi").set("Cookie", cookieHVKhac);
    expect(khac.status).toBe(200);
    expect(khac.body.phieuNhanXet).toHaveLength(0);
  });
});
