/**
 * Test tích hợp Wave 2 (desk-pwa):
 *  - MC-2 Danh sách dự kiểm tra (phạm vi ChiHuy, đối chiếu/trả lại/chốt của TroLy)
 *  - GET /api/desk/package/:maBan đúng hợp đồng goi-danh-muc.schema.json, không lộ ngày sinh
 *  - POST /api/sync/batch: sai maBam, ghi đúng thứ tự Migration 013, idempotent gửi lặp, xung đột 2 bàn
 *  - POST /api/desk/heartbeat: cập nhật BANCHAM và NHATKY_BAN
 *  - GET /api/minhchung/:maMC: kiểm lại SHA-256, tráo byte ảnh trên đĩa -> 409 MINHCHUNG_BI_THAY_DOI (TH3)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { maKiemTraPhieu, sha256 } from "../core/crypto.js";
import type { Db } from "../core/db.js";
import { canonicalJson, taoKhoaDongBoBan } from "../desk_modules/canonical.js";
import { DOT_HIEN_TAI } from "../seed/danh_muc.js";
import { seedAll } from "../seed/seed_data.js";
import { MAT_KHAU_MAU } from "../seed/tai_khoan.js";
import { taoDbTam } from "./helpers.js";

describe("Desk PWA & Sync & TH3 (PR-03, PR-05)", () => {
  let db: Db;
  let donDb: () => void;
  let mcDir: string;
  let oldMcDir: string | undefined;
  const app = createApp();

  beforeAll(async () => {
    const tam = taoDbTam("desk-sync-th3");
    db = tam.db;
    donDb = tam.don;
    mcDir = fs.mkdtempSync(path.join(os.tmpdir(), "httt-mc-"));
    oldMcDir = process.env.HTTT_MINHCHUNG_DIR;
    process.env.HTTT_MINHCHUNG_DIR = mcDir;
    await seedAll(db, { vong: 1000, hocVien: false, phieuMau: true });
  });

  afterAll(() => {
    if (oldMcDir === undefined) delete process.env.HTTT_MINHCHUNG_DIR;
    else process.env.HTTT_MINHCHUNG_DIR = oldMcDir;
    fs.rmSync(mcDir, { recursive: true, force: true });
    donDb();
  });

  async function dangNhap(tenDangNhap: string, matKhau: string): Promise<string> {
    const res = await request(app).post("/api/auth/login").send({ tenDangNhap, matKhau });
    expect(res.status).toBe(200);
    const cookie = res.headers["set-cookie"]?.[0];
    expect(cookie).toBeTruthy();
    return cookie!;
  }

  function taoChiTiet7(diem = 8) {
    return ["DT01", "DT02", "DT03", "DT04", "DT05", "DT06", "DT07"].map((maDT) => ({
      maDT,
      diem,
      maLoi: null as string | null,
    }));
  }

  function taoLoKy(loKhongBam: {
    maLo: string;
    maBan: string;
    soKH: string;
    guiLuc: string;
    phieu: unknown[];
  }) {
    const maBam = sha256(canonicalJson(loKhongBam));
    return { ...loKhongBam, maBam };
  }

  it("MC-2: Chỉ huy c3 chỉ thao tác đơn vị c3, bị chặn 403 khi mở c1; Trợ lý chốt được sau khi đủ quân số", async () => {
    const cookieC3 = await dangNhap("chihuy_c3", MAT_KHAU_MAU.chiHuy);
    const cookieTL = await dangNhap("troly_qh", MAT_KHAU_MAU.troLy);

    // Chỉ huy c3 xem tổng hợp chỉ thấy c3
    const thC3 = await request(app).get(`/api/danh-sach?soKH=${DOT_HIEN_TAI}`).set("Cookie", cookieC3);
    expect(thC3.status).toBe(200);
    expect(thC3.body.daiDoi).toHaveLength(1);
    expect(thC3.body.daiDoi[0].maDV).toBe("c3");

    // Chỉ huy c3 truy cập c1 -> 403
    const chanC1 = await request(app).get(`/api/danh-sach/c1?soKH=${DOT_HIEN_TAI}`).set("Cookie", cookieC3);
    expect(chanC1.status).toBe(403);

    // Trợ lý xem c4 đang sai lệch -> không chốt được
    const chotSai = await request(app)
      .post("/api/danh-sach/c4/chot")
      .set("Cookie", cookieTL)
      .send({ soKH: DOT_HIEN_TAI });
    expect(chotSai.status).toBe(400);

    // Trợ lý trả lại c4 kèm ghi chú
    const traLai = await request(app)
      .post("/api/danh-sach/c4/tra-lai")
      .set("Cookie", cookieTL)
      .send({ soKH: DOT_HIEN_TAI, ghiChu: "Thiếu 2 học viên" });
    expect(traLai.status).toBe(200);
    expect(traLai.body.trangThai).toBe("Trả lại");

    // Trợ lý chốt c1 (đã khớp quân số trong seed)
    const chotC1 = await request(app)
      .post("/api/danh-sach/c1/chot")
      .set("Cookie", cookieTL)
      .send({ soKH: DOT_HIEN_TAI });
    expect(chotC1.status).toBe(200);
    expect(chotC1.body.trangThai).toBe("Đã chốt");
  });

  it("GET /api/desk/package/:maBan đúng hợp đồng goi-danh-muc.schema.json và tuyệt đối không lộ ngày sinh", async () => {
    const cookieTL = await dangNhap("troly_qh", MAT_KHAU_MAU.troLy);
    const res = await request(app)
      .get(`/api/desk/package/BAN01?soKH=${DOT_HIEN_TAI}`)
      .set("Cookie", cookieTL);

    expect(res.status).toBe(200);
    const body = res.body as Record<string, unknown>;
    expect(body.phienBan).toBe("1.0");
    expect(body.soKH).toBe(DOT_HIEN_TAI);
    expect(body.maBan).toBe("BAN01");
    expect(body.maBai).toBe("BAI01");
    expect(Array.isArray(body.dongTac)).toBe(true);
    expect((body.dongTac as unknown[]).length).toBe(7);
    expect(Array.isArray(body.loi)).toBe(true);
    expect((body.loi as unknown[]).length).toBe(28);

    const gks = body.giamKhao as Array<Record<string, unknown>>;
    expect(gks.length).toBeGreaterThan(0);
    expect(gks.some((g) => g.laToTruong === true)).toBe(true);
    expect(gks[0]).toHaveProperty("matKhauBam");
    expect(gks[0]).toHaveProperty("muoi");

    const hvs = body.hocVien as Array<Record<string, unknown>>;
    expect(hvs.length).toBeGreaterThan(0);
    for (const hv of hvs) {
      expect(Object.keys(hv).sort()).toEqual(["hoTenChe", "maDV", "maHV"]);
      expect(hv).not.toHaveProperty("ngaySinh");
      expect(hv).not.toHaveProperty("NgaySinhMaHoa");
      expect(hv).not.toHaveProperty("maGiaDanh");
    }

    // Kiểm tra header khoá đồng bộ riêng của bàn chấm
    expect(res.headers["x-khoa-dong-bo"]).toBe(taoKhoaDongBoBan("BAN01"));

    // Kiểm tra maBam SHA-256 toàn payload (trừ maBam)
    const { maBam, ...khongBam } = body;
    expect(maBam).toBe(sha256(canonicalJson(khongBam)));
  });

  it("POST /api/sync/batch: đồng bộ thành công, idempotent gửi lặp, xung đột 2 bàn và TH3 tráo byte ảnh -> 409", async () => {
    const cookieTL = await dangNhap("troly_qh", MAT_KHAU_MAU.troLy);

    // Chọn 1 học viên của c6 chưa có phiếu trong KH2601
    const hvC6 = db
      .prepare(
        `SELECT h.MaHV FROM HOCVIEN h
           JOIN DONVI d ON d.MaDV = h.MaDV
          WHERE d.MaDVCapTren = 'c6'
            AND NOT EXISTS (SELECT 1 FROM PHIEUCHAM p WHERE p.SoKH = ? AND p.MaHV = h.MaHV AND p.LanKT = 1)
          ORDER BY h.MaHV LIMIT 1`,
      )
      .get(DOT_HIEN_TAI) as { MaHV: string };
    expect(hvC6?.MaHV).toBeTruthy();

    const imgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
    const imgHash = sha256(imgBytes);
    const imgB64 = imgBytes.toString("base64");

    const soPhieu1 = `PC2601-TEST-${hvC6.MaHV}-1`;
    const ct1 = taoChiTiet7(8.5);
    const lo1 = taoLoKy({
      maLo: "LO-BAN01-TEST-01",
      maBan: "BAN01",
      soKH: DOT_HIEN_TAI,
      guiLuc: "2026-12-07T10:00:00.000Z",
      phieu: [
        {
          soPhieu: soPhieu1,
          maHV: hvC6.MaHV,
          lanKT: 1,
          maCB: "CB101",
          maCBXacNhan: "CB201",
          thoiDiemXacNhan: "2026-12-07 09:55:00",
          maKiemTra: "client-hash-placeholder",
          chiTiet: ct1,
          minhChung: {
            tenTep: "phieu1.jpg",
            maBamTep: imgHash,
            duLieuBase64: imgB64,
          },
        },
      ],
    });

    // 1. Sai maBam -> 400 SAI_MA_BAM
    const resSaiBam = await request(app)
      .post("/api/sync/batch")
      .set("X-Khoa-Dong-Bo", taoKhoaDongBoBan("BAN01"))
      .send({ ...lo1, maBam: "0".repeat(64) });
    expect(resSaiBam.status).toBe(400);
    expect(resSaiBam.body.maLoi).toBe("SAI_MA_BAM");

    // 1b. Thiếu/sai khoá đồng bộ bàn chấm (và không có phiên đăng nhập) -> 403
    const resThieuKhoa = await request(app).post("/api/sync/batch").send(lo1);
    expect(resThieuKhoa.status).toBe(403);
    const resSaiKhoa = await request(app).post("/api/sync/batch").set("X-Khoa-Dong-Bo", "sai-khoa").send(lo1);
    expect(resSaiKhoa.status).toBe(403);

    // 2. Gửi lô hợp lệ kèm X-Khoa-Dong-Bo -> nhận 1 phiếu
    const res1 = await request(app).post("/api/sync/batch").set("X-Khoa-Dong-Bo", taoKhoaDongBoBan("BAN01")).send(lo1);
    expect(res1.status).toBe(200);
    expect(res1.body).toEqual({ nhan: [soPhieu1], xungDot: [], tuChoi: [], vangDaCapNhat: [] });

    // Kiểm tra MaKiemTra được máy chủ tính lại bằng MUOI_TOAN_VEN và TrangThai = 'Đã xác nhận'
    const pcRow = db
      .prepare("SELECT TrangThai, MaKiemTra, DaDongBo FROM PHIEUCHAM WHERE SoPhieu = ?")
      .get(soPhieu1) as { TrangThai: string; MaKiemTra: string; DaDongBo: number };
    expect(pcRow.TrangThai).toBe("Đã xác nhận");
    expect(pcRow.DaDongBo).toBe(1);
    const expectedMkt = maKiemTraPhieu(
      soPhieu1,
      DOT_HIEN_TAI,
      hvC6.MaHV,
      1,
      ct1.map((c) => [c.maDT, c.diem]),
      "Đã xác nhận",
    );
    expect(pcRow.MaKiemTra).toBe(expectedMkt);

    // 3. Idempotent: gửi lặp cùng lô không tạo bản trùng (kể cả khi nạp qua cookie Trợ lý từ USB)
    const resLap = await request(app).post("/api/sync/batch").set("Cookie", cookieTL).send(lo1);
    expect(resLap.status).toBe(200);
    expect(resLap.body).toEqual({ nhan: [soPhieu1], xungDot: [], tuChoi: [], vangDaCapNhat: [] });
    const countPC = (db.prepare("SELECT COUNT(*) AS n FROM PHIEUCHAM WHERE SoPhieu = ?").get(soPhieu1) as { n: number }).n;
    expect(countPC).toBe(1);

    // 4. Xung đột 2 bàn chấm gửi cùng (SoKH, MaHV, LanKT) -> phiếu 2 vào xungDot, không 500
    const soPhieu2 = `PC2601-TEST-${hvC6.MaHV}-2`;
    const lo2 = taoLoKy({
      maLo: "LO-BAN02-TEST-02",
      maBan: "BAN02",
      soKH: DOT_HIEN_TAI,
      guiLuc: "2026-12-07T10:05:00.000Z",
      phieu: [
        {
          soPhieu: soPhieu2,
          maHV: hvC6.MaHV,
          lanKT: 1,
          maCB: "CB102",
          maCBXacNhan: "CB202",
          thoiDiemXacNhan: "2026-12-07 10:02:00",
          maKiemTra: "client-hash-2",
          chiTiet: taoChiTiet7(9),
          minhChung: {
            tenTep: "phieu2.jpg",
            maBamTep: imgHash,
            duLieuBase64: imgB64,
          },
        },
      ],
    });
    const resXD = await request(app).post("/api/sync/batch").set("X-Khoa-Dong-Bo", taoKhoaDongBoBan("BAN02")).send(lo2);
    expect(resXD.status).toBe(200);
    expect(resXD.body).toEqual({ nhan: [], xungDot: [soPhieu2], tuChoi: [], vangDaCapNhat: [] });
    const pc2 = db.prepare("SELECT TrangThai FROM PHIEUCHAM WHERE SoPhieu = ?").get(soPhieu2) as { TrangThai: string };
    expect(pc2.TrangThai).toBe("Xung đột");

    // 5. Heartbeat cập nhật BANCHAM và NHATKY_BAN (chặn khi thiếu khoá bàn)
    const resHbBlock = await request(app)
      .post("/api/desk/heartbeat")
      .send({ maBan: "BAN04", trangThai: "Trực tuyến", soLuotChoDongBo: 3 });
    expect(resHbBlock.status).toBe(403);
    const resHb = await request(app)
      .post("/api/desk/heartbeat")
      .set("X-Khoa-Dong-Bo", taoKhoaDongBoBan("BAN04"))
      .send({ maBan: "BAN04", trangThai: "Trực tuyến", soLuotChoDongBo: 3 });
    expect(resHb.status).toBe(200);
    const ban4 = db.prepare("SELECT TrangThai FROM BANCHAM WHERE MaBan = 'BAN04'").get() as { TrangThai: string };
    expect(ban4.TrangThai).toBe("Trực tuyến");

    // 6. TH3: GET /api/minhchung/:maMC thành công khi nguyên vẹn, trả 409 khi tráo byte tệp trên đĩa
    const maMC = `MC-${soPhieu1}`;
    const mcOk = await request(app).get(`/api/minhchung/${maMC}`).set("Cookie", cookieTL);
    expect(mcOk.status).toBe(200);
    expect(mcOk.headers["x-ma-bam-tep"]).toBe(imgHash);

    // Tráo 1 byte trong tệp ảnh trên đĩa
    const mcRow = db.prepare("SELECT DuongDan FROM MINHCHUNG WHERE MaMC = ?").get(maMC) as { DuongDan: string };
    const absFile = path.join(mcDir, mcRow.DuongDan.replace(/^minhchung[\\/]/, ""));
    const tampered = Buffer.from(fs.readFileSync(absFile));
    tampered[0] = (tampered[0]! ^ 0xff) & 0xff;
    fs.writeFileSync(absFile, tampered);

    const mcTH3 = await request(app).get(`/api/minhchung/${maMC}`).set("Cookie", cookieTL);
    expect(mcTH3.status).toBe(409);
    expect(mcTH3.body.maLoi).toBe("MINHCHUNG_BI_THAY_DOI");
  });
});
