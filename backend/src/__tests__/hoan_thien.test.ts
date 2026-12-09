/**
 * Test kiểm chứng các bản vá hoàn thiện hệ thống (fix/hoan-thien-he-thong):
 *  - MC-0: Tạo sao lưu, tải tệp sao lưu, chặn path traversal và phục hồi CSDL SQLite.
 *  - MC-5: Học viên ký nhận kết quả đã duyệt + xem kết quả phúc tra MB05.
 *  - MC-6: Danh sách đơn phúc tra trả kèm maMC (ảnh minh chứng lượt 1).
 *  - BC-1/BC-3/Sync: Đồng bộ lượt Vắng có lý do (cập nhật CT_DSDUKIEMTRA -> 'Kiểm tra bù')
 *    và chấm lại phúc tra LanKT = 2 chỉ cần 1..7 động tác.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { sha256 } from "../core/crypto.js";
import { closeDb, getDb, initDb, setDb, type Db } from "../core/db.js";
import { canonicalJson } from "../desk_modules/canonical.js";
import { kyHex, layKhoaKy } from "../desk_modules/chu_ky.js";
import { DOT_HIEN_TAI } from "../seed/danh_muc.js";
import { DOT_TRUOC } from "../seed/phieu_mau.js";
import { seedAll } from "../seed/seed_data.js";

describe("Hoàn thiện hệ thống (phục hồi DB, ký nhận MC-5, maMC MC-6, đồng bộ vắng & phúc tra L2)", () => {
  let tmpDir: string;
  let dbFile: string;
  let mcDir: string;
  let oldDbPath: string | undefined;
  let oldMcDir: string | undefined;
  let oldPhamVi: string | undefined;
  let db: Db;
  const app = createApp();

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "httt-hoanthien-"));
    dbFile = path.join(tmpDir, "test.db");
    mcDir = path.join(tmpDir, "minhchung");
    oldDbPath = process.env.HTTT_DB_PATH;
    oldMcDir = process.env.HTTT_MINHCHUNG_DIR;
    oldPhamVi = process.env.HTTT_PHAM_VI;
    process.env.HTTT_DB_PATH = dbFile;
    process.env.HTTT_MINHCHUNG_DIR = mcDir;
    process.env.HTTT_PHAM_VI = "day-du";

    db = initDb(dbFile, true);
    setDb(db);
    await seedAll(db, { vong: 1000, hocVien: true, phieuMau: true });
  });

  afterAll(() => {
    closeDb();
    if (oldDbPath === undefined) delete process.env.HTTT_DB_PATH;
    else process.env.HTTT_DB_PATH = oldDbPath;
    if (oldMcDir === undefined) delete process.env.HTTT_MINHCHUNG_DIR;
    else process.env.HTTT_MINHCHUNG_DIR = oldMcDir;
    if (oldPhamVi === undefined) delete process.env.HTTT_PHAM_VI;
    else process.env.HTTT_PHAM_VI = oldPhamVi;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function dangNhap(tenDangNhap: string, matKhau: string): Promise<string> {
    const res = await request(app).post("/api/auth/login").send({ tenDangNhap, matKhau });
    expect(res.status).toBe(200);
    return res.headers["set-cookie"]![0]!;
  }

  it("MC-5 & MC-6: Học viên ký nhận kết quả, nộp đơn phúc tra, MC-6 trả kèm maMC (ảnh minh chứng seed)", async () => {
    const cookieHV = await dangNhap("HV0001", "12345678");
    const cookieTL = await dangNhap("troly", "12345678");

    // Chưa ký nhận
    const truoc = await request(app).get(`/api/ket-qua/cua-toi?soKH=${DOT_TRUOC}`).set("Cookie", cookieHV);
    expect(truoc.status).toBe(200);
    expect(truoc.body.ketQua.daKyNhan).toBe(false);

    // Ký nhận kết quả
    const ky = await request(app).post("/api/ket-qua/cua-toi/ky-nhan").set("Cookie", cookieHV).send({ soKH: DOT_TRUOC });
    expect(ky.status).toBe(200);
    expect(ky.body.daKyNhan).toBe(true);

    const sau = await request(app).get(`/api/ket-qua/cua-toi?soKH=${DOT_TRUOC}`).set("Cookie", cookieHV);
    expect(sau.body.ketQua.daKyNhan).toBe(true);
    expect(sau.body.ketQua.thoiDiemKyNhan).toBeTruthy();

    // Gia hạn HanPhucTra để nộp đơn phúc tra hợp lệ cho HV0001 (phiếu mẫu đầu tiên đã có ảnh MINHCHUNG)
    getDb().prepare("UPDATE KEHOACH SET HanPhucTra = '2029-12-31' WHERE SoKH = ?").run(DOT_TRUOC);
    const ctHV = getDb()
      .prepare(
        `SELECT ct.MaDT
           FROM PHIEUCHAM pc
           JOIN CT_PHIEUCHAM ct ON ct.SoPhieu = pc.SoPhieu
          WHERE pc.SoKH = ? AND pc.MaHV = 'HV0001' AND pc.LanKT = 1
          ORDER BY ct.MaDT LIMIT 1`,
      )
      .get(DOT_TRUOC) as { MaDT: string };
    const nopDon = await request(app)
      .post("/api/phuc-tra/don")
      .set("Cookie", cookieHV)
      .send({ soKH: DOT_TRUOC, chiTiet: [{ maDT: ctHV.MaDT, lyDoDeNghi: "Đề nghị xem lại ảnh phiếu chấm" }] });
    expect(nopDon.status).toBe(201);
    expect(nopDon.body.trangThai).toBe("Chờ phúc tra");

    // MC-6 trả kèm maMC và tải được ảnh minh chứng hợp lệ từ seed
    const dsPT = await request(app).get(`/api/phuc-tra?soKH=${DOT_TRUOC}`).set("Cookie", cookieTL);
    expect(dsPT.status).toBe(200);
    const don = (dsPT.body.danhSach as Array<{ maHV: string; maMC: string | null }>).find((d) => d.maHV === "HV0001");
    expect(don?.maMC).toBeTruthy();
    const anh = await request(app).get(`/api/minhchung/${don!.maMC}`).set("Cookie", cookieTL);
    expect(anh.status).toBe(200);

    // MC-5 hiển thị đơn phúc tra của học viên
    const kqCoPT = await request(app).get(`/api/ket-qua/cua-toi?soKH=${DOT_TRUOC}`).set("Cookie", cookieHV);
    expect(kqCoPT.body.ketQua.phucTra.length).toBeGreaterThanOrEqual(1);
  });

  it("Sync: Đồng bộ lượt Vắng có lý do (cập nhật CT_DSDUKIEMTRA) và chấm lại phúc tra LanKT = 2 với 2 động tác", async () => {
    // Tìm 1 HV thuộc c5 đang 'Dự kiểm tra' trong KH2601
    const hv = getDb()
      .prepare(
        `SELECT ct.SoDS, ct.MaHV FROM CT_DSDUKIEMTRA ct
           JOIN DSDUKIEMTRA ds ON ds.SoDS = ct.SoDS
          WHERE ds.SoKH = ? AND ds.MaDV = 'c5' AND ct.TrangThai = 'Dự kiểm tra'
          ORDER BY ct.MaHV LIMIT 1`,
      )
      .get(DOT_HIEN_TAI) as { SoDS: string; MaHV: string };
    expect(hv?.MaHV).toBeTruthy();

    // Học viên khác đã có LanKT=1 để chấm lại LanKT=2 chỉ 2 động tác
    const hvL2 = getDb()
      .prepare("SELECT MaHV, COALESCE(MaDe, 'DE01') AS MaDe FROM PHIEUCHAM WHERE SoKH = ? AND LanKT = 1 AND TrangThai = 'Đã xác nhận' LIMIT 1")
      .get(DOT_HIEN_TAI) as { MaHV: string; MaDe: string };
    expect(hvL2?.MaHV).toBeTruthy();
    const mucL2 = getDb()
      .prepare("SELECT MaDT, DiemToiDa FROM DONGTAC WHERE MaDe = ? ORDER BY ThuTu LIMIT 2")
      .all(hvL2.MaDe) as Array<{ MaDT: string; DiemToiDa: number }>;

    const imgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x09, 0xff, 0xd9]);
    const payload = {
      maLo: "LO-BAN01-VANG-L2",
      maBan: "BAN01",
      soKH: DOT_HIEN_TAI,
      guiLuc: "2026-12-08T08:00:00.000Z",
      phieu: [
        {
          soPhieu: `PC2601-L2-${hvL2.MaHV}`,
          maHV: hvL2.MaHV,
          lanKT: 2,
          maCB: "CB102",
          maDe: hvL2.MaDe,
          maCBXacNhan: "CB201",
          thoiDiemXacNhan: "2026-12-08 07:55:00",
          maKiemTra: "local-l2",
          chiTiet: [
            { maDT: mucL2[0]!.MaDT, diem: Math.max(0.5, mucL2[0]!.DiemToiDa - 0.5), maLoi: null },
            { maDT: mucL2[1]!.MaDT, diem: mucL2[1]!.DiemToiDa, maLoi: null },
          ],
          minhChung: { tenTep: "l2.jpg", maBamTep: sha256(imgBuf), duLieuBase64: imgBuf.toString("base64") },
        },
      ],
      vangCoLyDo: [
        {
          soPhieu: `VANG-${hv.MaHV}`,
          maHV: hv.MaHV,
          maCB: "CB101",
          lyDoVang: "Đi trực gác đột xuất",
          thoiDiem: "2026-12-08T07:50:00.000Z",
        },
      ],
    };
    const maBam = sha256(canonicalJson(payload));
    const res = await request(app)
      .post("/api/sync/batch")
      .send({ ...payload, maBam, chuKy: kyHex(layKhoaKy(getDb(), "BAN01", true)!, maBam) });
    expect(res.status).toBe(200);
    expect(res.body.nhan).toEqual([`PC2601-L2-${hvL2.MaHV}`]);
    expect(res.body.vangDaCapNhat).toEqual([`VANG-${hv.MaHV}`]);

    const ctSau = getDb()
      .prepare("SELECT TrangThai, LyDoVang FROM CT_DSDUKIEMTRA WHERE SoDS = ? AND MaHV = ?")
      .get(hv.SoDS, hv.MaHV) as { TrangThai: string; LyDoVang: string };
    expect(ctSau.TrangThai).toBe("Kiểm tra bù");
    expect(ctSau.LyDoVang).toBe("Đi trực gác đột xuất");
  });

  it("MC-0: Tạo sao lưu, tải tệp .db, chặn path traversal và phục hồi CSDL SQLite", async () => {
    const cookieQT = await dangNhap("quantri", "12345678");

    const sl = await request(app).post("/api/quan-tri/sao-luu").set("Cookie", cookieQT);
    expect(sl.status).toBe(201);
    const tenTep = sl.body.tenTep as string;
    expect(tenTep.endsWith(".db")).toBe(true);

    // Tải tệp sao lưu
    const tai = await request(app).get(`/api/quan-tri/sao-luu/${encodeURIComponent(tenTep)}/tai`).set("Cookie", cookieQT);
    expect(tai.status).toBe(200);

    // Chặn path traversal
    const bad = await request(app).post("/api/quan-tri/sao-luu/..%2Ftest.db/phuc-hoi").set("Cookie", cookieQT);
    expect(bad.status).toBe(400);

    // Tạo thêm 1 bãi kiểm tra mới sau sao lưu rồi phục hồi lại bản sao lưu -> bãi đó biến mất
    getDb().prepare("INSERT INTO BAIKIEMTRA VALUES ('BAI99','Bãi thử phục hồi','Sân phụ',2)").run();
    expect(getDb().prepare("SELECT 1 FROM BAIKIEMTRA WHERE MaBai = 'BAI99'").get()).toBeTruthy();

    const ph = await request(app)
      .post(`/api/quan-tri/sao-luu/${encodeURIComponent(tenTep)}/phuc-hoi`)
      .set("Cookie", cookieQT);
    expect(ph.status).toBe(200);
    expect(ph.body.ok).toBe(true);
    expect(ph.body.banDuPhongTruocKhiPhucHoi).toContain("pre_restore_");

    expect(getDb().prepare("SELECT 1 FROM BAIKIEMTRA WHERE MaBai = 'BAI99'").get()).toBeUndefined();
  });
});
