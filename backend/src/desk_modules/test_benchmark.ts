/**
 * Benchmark hiệu năng và toàn vẹn KB1–KB5 + TH3 (Mục 9, 10.3 kế hoạch).
 * Chạy bằng: npx tsx src/desk_modules/test_benchmark.ts
 * Sử dụng CSDL tạm trong os.tmpdir() — tuyệt đối không làm bẩn backend/data/httt.db.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";

import Database from "better-sqlite3";
import request from "supertest";

import { createApp } from "../app.js";
import { sha256 } from "../core/crypto.js";
import { initDb, setDb, type Db } from "../core/db.js";
import { DOT_HIEN_TAI } from "../seed/danh_muc.js";
import { seedAll } from "../seed/seed_data.js";
import { MAT_KHAU_MAU } from "../seed/tai_khoan.js";
import { canonicalJson, taoKhoaDongBoBan } from "./canonical.js";

type KetQuaKB = {
  ma: string;
  moTa: string;
  thoiGianMs: number;
  chiSo: string;
  ketQua: "PASS" | "FAIL";
};

function fmtMs(ms: number): string {
  return `${ms.toFixed(1)} ms`;
}

function chuanBi500HocVien(db: Db): string[] {
  const existing = (db.prepare("SELECT MaHV FROM HOCVIEN ORDER BY MaHV").all() as Array<{ MaHV: string }>).map(
    (r) => r.MaHV,
  );
  if (existing.length >= 500) return existing.slice(0, 500);
  const ins = db.prepare(
    "INSERT INTO HOCVIEN (MaHV, HoDem, Ten, NgaySinhMaHoa, MaGiaDanh, GioiTinh, MaCapBac, MaNganh, MaDV, KhoaHoc) VALUES (?,?,?,?,?,?,?,?,?,?)",
  );
  const ds = [...existing];
  db.transaction(() => {
    for (let i = existing.length + 1; i <= 500; i++) {
      const maHV = `BMHV${String(i).padStart(4, "0")}`;
      ins.run(maHV, "Học viên", `Mẫu ${i}`, "enc", `GD${String(i).padStart(14, "0")}`, "Nam", "HB2", "CNTT", "c1-1", "K26");
      ds.push(maHV);
    }
  })();
  return ds;
}

function taoKeHoachPhu(db: Db, soKH: string, dotKT: number): void {
  db.prepare(
    "INSERT INTO KEHOACH (SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap, NguoiTao, ThoiDiemTao) VALUES (?,?,?,?,?,?,?,?,?,?)",
  ).run(soKH, "2026-12-01", "2026-2027", dotKT, "2026-12-07", "2026-12-08", "2026-12-15", "CB001", "CB001", "2026-12-01 08:00:00");
}

function chayKB1(db: Db, hvs: string[]): KetQuaKB {
  const soKH = "KH_BM1";
  taoKeHoachPhu(db, soKH, 101);
  const insPC = db.prepare(
    `INSERT INTO PHIEUCHAM (SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai, MaBan, DaDongBo)
     VALUES (?,?,?,1,'CB101','BAI01','2026-12-07','Chưa xác nhận','BAN01',1)`,
  );
  const insCT = db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES (?,?,?,NULL)");
  const dts = ["DT01", "DT02", "DT03", "DT04", "DT05", "DT06", "DT07"];

  const t0 = performance.now();
  for (let i = 0; i < 500; i++) {
    const sp = `BM1-${String(i + 1).padStart(4, "0")}`;
    insPC.run(sp, soKH, hvs[i]!);
    for (const dt of dts) {
      insCT.run(sp, dt, 8);
    }
  }
  const ms = performance.now() - t0;
  const count = (db.prepare("SELECT COUNT(*) AS n FROM CT_PHIEUCHAM WHERE SoPhieu LIKE 'BM1-%'").get() as { n: number }).n;
  return {
    ma: "KB1",
    moTa: "Nhập 500 phiếu x 7 ĐT từng dòng (4.000 tx lẻ)",
    thoiGianMs: ms,
    chiSo: `${count + 500} dòng (${Math.round(((count + 500) / ms) * 1000)} dòng/s)`,
    ketQua: count === 3500 ? "PASS" : "FAIL",
  };
}

function chayKB2(db: Db, hvs: string[]): KetQuaKB {
  const soKH = "KH_BM2";
  taoKeHoachPhu(db, soKH, 102);
  const insPC = db.prepare(
    `INSERT INTO PHIEUCHAM (SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai, MaBan, DaDongBo)
     VALUES (?,?,?,1,'CB102','BAI01','2026-12-07','Chưa xác nhận','BAN02',1)`,
  );
  const insCT = db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES (?,?,?,NULL)");
  const dts = ["DT01", "DT02", "DT03", "DT04", "DT05", "DT06", "DT07"];

  const t0 = performance.now();
  db.transaction(() => {
    for (let i = 0; i < 500; i++) {
      const sp = `BM2-${String(i + 1).padStart(4, "0")}`;
      insPC.run(sp, soKH, hvs[i]!);
      for (const dt of dts) {
        insCT.run(sp, dt, 8.5);
      }
    }
  })();
  const ms = performance.now() - t0;
  const count = (db.prepare("SELECT COUNT(*) AS n FROM CT_PHIEUCHAM WHERE SoPhieu LIKE 'BM2-%'").get() as { n: number }).n;
  return {
    ma: "KB2",
    moTa: "Nhập 500 phiếu x 7 ĐT trong 1 transaction lô",
    thoiGianMs: ms,
    chiSo: `${count + 500} dòng (${Math.round(((count + 500) / ms) * 1000)} dòng/s)`,
    ketQua: count === 3500 ? "PASS" : "FAIL",
  };
}

function chayKB3(db: Db, hvs: string[]): KetQuaKB {
  // Tạo bảng tạm không chỉ mục và bảng có chỉ mục với 5.000 bản ghi kết quả (10 đợt x 500 HV).
  db.exec(`
    CREATE TEMP TABLE KQ_NO_IDX (SoKH TEXT, MaHV TEXT, DiemTB REAL, MaXL TEXT);
    CREATE TEMP TABLE KQ_WITH_IDX (SoKH TEXT, MaHV TEXT, DiemTB REAL, MaXL TEXT);
    CREATE INDEX temp.idx_kq_with_mahv ON KQ_WITH_IDX(SoKH, MaHV);
  `);
  const insNo = db.prepare("INSERT INTO KQ_NO_IDX VALUES (?,?,?,?)");
  const insYes = db.prepare("INSERT INTO KQ_WITH_IDX VALUES (?,?,?,?)");
  db.transaction(() => {
    for (let d = 1; d <= 10; d++) {
      const kh = `KH_T${String(d).padStart(2, "0")}`;
      for (let i = 0; i < 500; i++) {
        insNo.run(kh, hvs[i]!, 7.5, "XL02");
        insYes.run(kh, hvs[i]!, 7.5, "XL02");
      }
    }
  })();

  const targetHV = hvs[420]!;
  const targetKH = "KH_T09";
  const qNo = db.prepare("SELECT * FROM KQ_NO_IDX WHERE SoKH = ? AND MaHV = ?");
  const qYes = db.prepare("SELECT * FROM KQ_WITH_IDX WHERE SoKH = ? AND MaHV = ?");

  const loops = 500;
  const t0No = performance.now();
  for (let i = 0; i < loops; i++) qNo.get(targetKH, targetHV);
  const msNo = performance.now() - t0No;

  const t0Yes = performance.now();
  for (let i = 0; i < loops; i++) qYes.get(targetKH, targetHV);
  const msYes = performance.now() - t0Yes;

  const speedup = msYes > 0 ? (msNo / msYes).toFixed(1) : "∞";
  return {
    ma: "KB3",
    moTa: "Tra cứu 1 HV trong 5.000 KETQUA (500 lần)",
    thoiGianMs: msYes,
    chiSo: `Không index: ${fmtMs(msNo)} | Có index: ${fmtMs(msYes)} (nhanh hơn ${speedup}x)`,
    ketQua: msYes < msNo ? "PASS" : "FAIL",
  };
}

async function chayKB4(dbFile: string): Promise<KetQuaKB> {
  // 4 kết nối SQLite WAL đồng thời ghi vào NHATKY_BAN, mỗi kết nối 50 giao dịch (tổng 200 giao dịch).
  const conns = ["BAN01", "BAN02", "BAN03", "BAN04"].map((maBan) => {
    const c = new Database(dbFile);
    c.pragma("journal_mode = WAL");
    c.pragma("busy_timeout = 5000");
    return { maBan, db: c };
  });

  let busyErrors = 0;
  let thanhCong = 0;
  const t0 = performance.now();
  try {
    await Promise.all(
      conns.map(async ({ maBan, db }, idx) => {
        const stmt = db.prepare(
          "INSERT OR REPLACE INTO NHATKY_BAN (MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo) VALUES (?,?,?,?)",
        );
        for (let i = 0; i < 50; i++) {
          await new Promise<void>((resolve) => setImmediate(resolve));
          try {
            stmt.run(maBan, `2026-12-08 10:${String(idx).padStart(2, "0")}:${String(i).padStart(2, "0")}`, "Trực tuyến", i);
            thanhCong++;
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.includes("SQLITE_BUSY")) busyErrors++;
            else throw err;
          }
        }
      }),
    );
  } finally {
    conns.forEach(({ db }) => db.close());
  }
  const ms = performance.now() - t0;
  return {
    ma: "KB4",
    moTa: "4 luồng/kết nối ghi đồng thời SQLite WAL (200 tx)",
    thoiGianMs: ms,
    chiSo: `${thanhCong}/200 OK, ${busyErrors} lỗi SQLITE_BUSY`,
    ketQua: thanhCong === 200 && busyErrors === 0 ? "PASS" : "FAIL",
  };
}

async function chayKB5VaTH3(db: Db, mcDir: string): Promise<KetQuaKB> {
  const oldMcDir = process.env.HTTT_MINHCHUNG_DIR;
  process.env.HTTT_MINHCHUNG_DIR = mcDir;
  const app = createApp();

  try {
    // Đăng nhập Trợ lý để kiểm thử GET /api/minhchung/:maMC (TH3)
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ tenDangNhap: "troly_qh", matKhau: MAT_KHAU_MAU.troLy });
    const cookie = loginRes.headers["set-cookie"]?.[0] ?? "";

    // Lấy 10 học viên c6 chưa có phiếu trong KH2601
    const hvs = db
      .prepare(
        `SELECT h.MaHV FROM HOCVIEN h
           JOIN DONVI d ON d.MaDV = h.MaDV
          WHERE d.MaDVCapTren = 'c6'
            AND NOT EXISTS (SELECT 1 FROM PHIEUCHAM p WHERE p.SoKH = ? AND p.MaHV = h.MaHV AND p.LanKT = 1)
          ORDER BY h.MaHV LIMIT 10`,
      )
      .all(DOT_HIEN_TAI) as Array<{ MaHV: string }>;

    const dts = ["DT01", "DT02", "DT03", "DT04", "DT05", "DT06", "DT07"];
    const phieu = hvs.map((h, i) => {
      const imgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, i + 1, 0xff, 0xd9]);
      return {
        soPhieu: `PC2601-KB5-${String(i + 1).padStart(2, "0")}`,
        maHV: h.MaHV,
        lanKT: 1,
        maCB: "CB101",
        maCBXacNhan: "CB201",
        thoiDiemXacNhan: `2026-12-07 11:00:${String(i).padStart(2, "0")}`,
        maKiemTra: `local-mkt-${i}`,
        chiTiet: dts.map((maDT) => ({ maDT, diem: 8, maLoi: null })),
        minhChung: {
          tenTep: `kb5_${i + 1}.jpg`,
          maBamTep: sha256(imgBuf),
          duLieuBase64: imgBuf.toString("base64"),
        },
      };
    });

    const payload = {
      maLo: "LO-BAN01-KB5",
      maBan: "BAN01",
      soKH: DOT_HIEN_TAI,
      guiLuc: "2026-12-07T11:05:00.000Z",
      phieu,
    };
    const maBam = sha256(canonicalJson(payload));
    const lo = { ...payload, maBam };

    const khoaBan01 = taoKhoaDongBoBan("BAN01");
    const t0 = performance.now();
    const res1 = await request(app).post("/api/sync/batch").set("X-Khoa-Dong-Bo", khoaBan01).send(lo);
    const ms = performance.now() - t0;

    // Gửi lặp để xác nhận idempotent (0 tạo trùng)
    const res2 = await request(app).post("/api/sync/batch").set("X-Khoa-Dong-Bo", khoaBan01).send(lo);

    // Kiểm tra TH3: đọc ảnh bình thường -> 200, tráo 1 byte trên đĩa -> 409 MINHCHUNG_BI_THAY_DOI
    const maMC = `MC-${phieu[0]!.soPhieu}`;
    const ok200 = await request(app).get(`/api/minhchung/${maMC}`).set("Cookie", cookie);
    const mcRow = db.prepare("SELECT DuongDan FROM MINHCHUNG WHERE MaMC = ?").get(maMC) as { DuongDan: string };
    const absPath = path.join(mcDir, mcRow.DuongDan.replace(/^minhchung[\\/]/, ""));
    const tampered = Buffer.from(fs.readFileSync(absPath));
    tampered[0] = (tampered[0]! ^ 0xff) & 0xff;
    fs.writeFileSync(absPath, tampered);
    const err409 = await request(app).get(`/api/minhchung/${maMC}`).set("Cookie", cookie);

    const pass =
      res1.status === 200 &&
      res1.body.nhan?.length === 10 &&
      res1.body.xungDot?.length === 0 &&
      res1.body.tuChoi?.length === 0 &&
      res2.status === 200 &&
      res2.body.nhan?.length === 10 &&
      ok200.status === 200 &&
      err409.status === 409 &&
      err409.body.maLoi === "MINHCHUNG_BI_THAY_DOI";

    return {
      ma: "KB5",
      moTa: "Đồng bộ lô 10 phiếu + idempotent + TH3 tráo ảnh",
      thoiGianMs: ms,
      chiSo: `Nhận ${res1.body.nhan?.length ?? 0}/10 | Lặp 0 trùng | TH3 HTTP ${err409.status} (${err409.body.maLoi})`,
      ketQua: pass ? "PASS" : "FAIL",
    };
  } finally {
    if (oldMcDir === undefined) delete process.env.HTTT_MINHCHUNG_DIR;
    else process.env.HTTT_MINHCHUNG_DIR = oldMcDir;
  }
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "httt-benchmark-"));
  const dbFile = path.join(tmpDir, "bench.db");
  const mcDir = path.join(tmpDir, "minhchung");
  const db = initDb(dbFile, true);
  setDb(db);

  try {
    await seedAll(db, { vong: 1000, hocVien: false, phieuMau: true });
    const hvs = chuanBi500HocVien(db);

    const kq: KetQuaKB[] = [];
    kq.push(chayKB1(db, hvs));
    kq.push(chayKB2(db, hvs));
    kq.push(chayKB3(db, hvs));
    kq.push(await chayKB4(dbFile));
    kq.push(await chayKB5VaTH3(db, mcDir));

    const kb1 = kq[0]!;
    const kb2 = kq[1]!;
    const tangToc = kb2.thoiGianMs > 0 ? (kb1.thoiGianMs / kb2.thoiGianMs).toFixed(1) : "∞";

    console.log("\n=== KET QUA BENCHMARK KB1-KB5 + TH3 (SQLite WAL) ===");
    console.log("Ma  | Thoi gian  | Trang thai | Mo ta / Chi so");
    console.log("----+------------+------------+---------------------------------------------------------------");
    for (const r of kq) {
      console.log(
        `${r.ma.padEnd(3)} | ${fmtMs(r.thoiGianMs).padStart(10)} | ${r.ketQua.padEnd(10)} | ${r.moTa} -> ${r.chiSo}`,
      );
    }
    console.log("----+------------+------------+---------------------------------------------------------------");
    console.log(`So sanh KB2 vs KB1: Transaction lo nhanh hon ${tangToc}x so voi tung dong le.`);

    if (kq.some((r) => r.ketQua !== "PASS")) {
      process.exitCode = 1;
    }
  } finally {
    setDb(null);
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

void main();
