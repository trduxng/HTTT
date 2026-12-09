import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { demBang, seedAll } from "../seed/seed_data.js";
import { taoDbTam } from "./helpers.js";

const t = taoDbTam("schema-triggers");

beforeAll(async () => {
  await seedAll(t.db, { vong: 1000 });
  // Tạo kế hoạch thử nghiệm riêng để không đụng dữ liệu phiếu mẫu ở KH2601.
  t.db
    .prepare(
      "INSERT INTO KEHOACH (SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap, NguoiTao, ThoiDiemTao) VALUES ('KH2699', '2026-12-01', '2026-2027', 99, '2026-12-08', '2026-12-09', '2026-12-16', 'CB001', 'CB001', '2026-12-01T08:00:00Z')",
    )
    .run();
});

afterAll(() => t.don());

function chenPhieuMau(opts: {
  soPhieu: string;
  maHV: string;
  lanKT?: number;
  trangThai?: "Chưa xác nhận" | "Đã xác nhận" | "Xung đột";
  daDongBo?: number;
  maCB?: string;
  maCBXacNhan?: string | null;
  maBan?: string;
}): void {
  const trangThai = opts.trangThai ?? "Chưa xác nhận";
  const maCB = opts.maCB ?? "CB101";
  const maCBXacNhan = opts.maCBXacNhan !== undefined ? opts.maCBXacNhan : trangThai === "Đã xác nhận" ? "CB201" : null;
  const thoiDiemXN = trangThai === "Đã xác nhận" ? "2026-12-08T09:00:00Z" : null;
  const maKT = trangThai === "Đã xác nhận" ? "hash-mau" : null;

  t.db
    .prepare(
      `INSERT INTO PHIEUCHAM (
        SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai,
        MaCBXacNhan, MaBan, DaDongBo, ThoiDiemXacNhan, MaKiemTra, NguoiTao, ThoiDiemTao
      ) VALUES (?, 'KH2699', ?, ?, ?, 'BAI01', '2026-12-08', ?, ?, ?, ?, ?, ?, ?, '2026-12-08T08:30:00Z')`,
    )
    .run(
      opts.soPhieu,
      opts.maHV,
      opts.lanKT ?? 1,
      maCB,
      trangThai,
      maCBXacNhan,
      opts.maBan ?? "BAN01",
      opts.daDongBo ?? 1,
      thoiDiemXN,
      maKT,
      maCB,
    );
}

describe("Migration 013 — Khoá phiếu chấm & toàn vẹn schema (PR-01)", () => {
  it("Điểm (6) & (5): giữ đúng 41 bảng, user_version >= 13, foreign_keys bật và foreign_key_check sạch", () => {
    expect(demBang(t.db)).toBe(41);
    expect(t.db.pragma("user_version", { simple: true }) as number).toBeGreaterThanOrEqual(13);
    expect(t.db.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(t.db.pragma("foreign_key_check")).toEqual([]);
  });

  it("Điểm (6): PHIEUCHAM.DaDongBo mặc định là 1 ở máy chủ khi không truyền giá trị", () => {
    t.db
      .prepare(
        `INSERT INTO PHIEUCHAM (
          SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai, MaBan
        ) VALUES ('P-DEF-01', 'KH2699', 'HV0001', 1, 'CB101', 'BAI01', '2026-12-08', 'Chưa xác nhận', 'BAN01')`,
      )
      .run();
    const row = t.db.prepare("SELECT DaDongBo FROM PHIEUCHAM WHERE SoPhieu = 'P-DEF-01'").get() as { DaDongBo: number };
    expect(row.DaDongBo).toBe(1);
  });

  it("Điểm (1): trg_block_update_phieucham_xacnhan chỉ cho đổi DaDongBo 0 -> 1 (+ NguoiSua, ThoiDiemSua), khoá 16 cột lõi", () => {
    chenPhieuMau({ soPhieu: "P-LOCK-01", maHV: "HV0002", trangThai: "Đã xác nhận", daDongBo: 0 });

    // Cố sửa cột lõi (MaHV, MaCB, MaKiemTra, TrangThai) kể cả khi kèm DaDongBo = 1 -> bị chặn
    expect(() =>
      t.db.prepare("UPDATE PHIEUCHAM SET MaHV = 'HV0003', DaDongBo = 1 WHERE SoPhieu = 'P-LOCK-01'").run(),
    ).toThrow(/LỖI KIỂM SOÁT/);

    expect(() =>
      t.db.prepare("UPDATE PHIEUCHAM SET MaCB = 'CB102', DaDongBo = 1 WHERE SoPhieu = 'P-LOCK-01'").run(),
    ).toThrow(/LỖI KIỂM SOÁT/);

    expect(() =>
      t.db.prepare("UPDATE PHIEUCHAM SET MaKiemTra = 'gia-mao', DaDongBo = 1 WHERE SoPhieu = 'P-LOCK-01'").run(),
    ).toThrow(/LỖI KIỂM SOÁT/);

    expect(() =>
      t.db.prepare("UPDATE PHIEUCHAM SET TrangThai = 'Chưa xác nhận', DaDongBo = 1 WHERE SoPhieu = 'P-LOCK-01'").run(),
    ).toThrow(/LỖI KIỂM SOÁT/);

    // Chỉ đổi DaDongBo 0 -> 1 kèm NguoiSua, ThoiDiemSua -> cho phép
    t.db
      .prepare(
        "UPDATE PHIEUCHAM SET DaDongBo = 1, NguoiSua = 'CB201', ThoiDiemSua = '2026-12-08T09:05:00Z' WHERE SoPhieu = 'P-LOCK-01'",
      )
      .run();
    const updated = t.db.prepare("SELECT DaDongBo, NguoiSua, ThoiDiemSua FROM PHIEUCHAM WHERE SoPhieu = 'P-LOCK-01'").get() as {
      DaDongBo: number;
      NguoiSua: string;
      ThoiDiemSua: string;
    };
    expect(updated).toEqual({ DaDongBo: 1, NguoiSua: "CB201", ThoiDiemSua: "2026-12-08T09:05:00Z" });

    // Đổi ngược DaDongBo 1 -> 0 -> bị chặn
    expect(() => t.db.prepare("UPDATE PHIEUCHAM SET DaDongBo = 0 WHERE SoPhieu = 'P-LOCK-01'").run()).toThrow(/LỖI KIỂM SOÁT/);

    // Đổi NguoiSua khi DaDongBo vẫn = 1 -> bị chặn
    expect(() => t.db.prepare("UPDATE PHIEUCHAM SET NguoiSua = 'CB101' WHERE SoPhieu = 'P-LOCK-01'").run()).toThrow(
      /LỖI KIỂM SOÁT/,
    );

    // Xoá phiếu đã xác nhận vẫn bị chặn (trigger DELETE được tạo lại sau rebuild)
    expect(() => t.db.prepare("DELETE FROM PHIEUCHAM WHERE SoPhieu = 'P-LOCK-01'").run()).toThrow(/LỖI KIỂM SOÁT/);
  });

  it("Điểm (2): 3 trigger trên CT_PHIEUCHAM chặn INSERT/UPDATE/DELETE khi phiếu cha Đã xác nhận", () => {
    // Tạo phiếu ở trạng thái Chưa xác nhận, thêm 1 dòng điểm rồi xác nhận phiếu
    chenPhieuMau({ soPhieu: "P-CT-01", maHV: "HV0004", trangThai: "Chưa xác nhận", daDongBo: 1 });
    t.db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES ('P-CT-01', 'DE01_1', 0.5, NULL)").run();
    t.db
      .prepare(
        "UPDATE PHIEUCHAM SET TrangThai = 'Đã xác nhận', MaCBXacNhan = 'CB201', ThoiDiemXacNhan = '2026-12-08T09:10:00Z', MaKiemTra = 'h1' WHERE SoPhieu = 'P-CT-01'",
      )
      .run();

    // UPDATE điểm trên phiếu đã xác nhận -> bị chặn
    expect(() => t.db.prepare("UPDATE CT_PHIEUCHAM SET Diem = 1 WHERE SoPhieu = 'P-CT-01' AND MaDT = 'DE01_1'").run()).toThrow(
      /LỖI KIỂM SOÁT/,
    );

    // INSERT thêm động tác vào phiếu đã xác nhận -> bị chặn
    expect(() =>
      t.db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES ('P-CT-01', 'DE01_2', 2, NULL)").run(),
    ).toThrow(/LỖI KIỂM SOÁT/);

    // DELETE điểm của phiếu đã xác nhận -> bị chặn
    expect(() => t.db.prepare("DELETE FROM CT_PHIEUCHAM WHERE SoPhieu = 'P-CT-01' AND MaDT = 'DE01_1'").run()).toThrow(
      /LỖI KIỂM SOÁT/,
    );
  });

  it("Điểm (3): xoá idx_phieucham_sokh_mahv, thêm 'Xung đột' và partial unique index ux_phieucham_kh_hv_lan", () => {
    const oldIdx = t.db
      .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_phieucham_sokh_mahv'")
      .get();
    expect(oldIdx).toBeUndefined();

    const newIdx = t.db
      .prepare("SELECT name FROM sqlite_master WHERE type='index' AND name='ux_phieucham_kh_hv_lan'")
      .get();
    expect(newIdx).toBeDefined();

    // Phiếu lần 1 hợp lệ
    chenPhieuMau({ soPhieu: "P-UX-01", maHV: "HV0005", lanKT: 1, trangThai: "Đã xác nhận", maBan: "BAN01" });

    // Phiếu thứ 2 cùng (SoKH, MaHV, LanKT) ở trạng thái không phải 'Xung đột' -> bị UNIQUE chặn
    expect(() =>
      chenPhieuMau({ soPhieu: "P-UX-02", maHV: "HV0005", lanKT: 1, trangThai: "Chưa xác nhận", maBan: "BAN02" }),
    ).toThrow(/UNIQUE constraint failed/);

    expect(() =>
      chenPhieuMau({ soPhieu: "P-UX-03", maHV: "HV0005", lanKT: 1, trangThai: "Đã xác nhận", maBan: "BAN02" }),
    ).toThrow(/UNIQUE constraint failed/);

    // Khác LanKT (LanKT = 2) -> cho phép
    chenPhieuMau({ soPhieu: "P-UX-04", maHV: "HV0005", lanKT: 2, trangThai: "Đã xác nhận", maBan: "BAN02" });

    // Cùng (SoKH, MaHV, LanKT = 1) nhưng TrangThai = 'Xung đột' -> cho phép (kể cả nhiều bản xung đột)
    chenPhieuMau({ soPhieu: "P-UX-XD1", maHV: "HV0005", lanKT: 1, trangThai: "Xung đột", maBan: "BAN02" });
    chenPhieuMau({ soPhieu: "P-UX-XD2", maHV: "HV0005", lanKT: 1, trangThai: "Xung đột", maBan: "BAN03" });

    // Trạng thái ngoài CHECK -> bị chặn
    expect(() =>
      t.db
        .prepare(
          `INSERT INTO PHIEUCHAM (SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai)
           VALUES ('P-UX-BAD', 'KH2699', 'HV0006', 1, 'CB101', 'BAI01', '2026-12-08', 'Nháp')`,
        )
        .run(),
    ).toThrow(/CHECK constraint failed/);
  });

  it("Điểm (4): 2 trigger BEFORE INSERT và BEFORE UPDATE OF Diem chặn điểm vượt DONGTAC.DiemToiDa", () => {
    chenPhieuMau({ soPhieu: "P-MAX-01", maHV: "HV0007", trangThai: "Chưa xác nhận" });

    // Đúng bằng DiemToiDa (3 trên DE01_2) -> cho phép
    t.db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES ('P-MAX-01', 'DE01_2', 3, NULL)").run();

    // INSERT vượt DiemToiDa (2 > 1 trên DE01_1) -> bị chặn
    expect(() =>
      t.db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES ('P-MAX-01', 'DE01_1', 2, NULL)").run(),
    ).toThrow(/LỖI KIỂM SOÁT/);

    // UPDATE vượt DiemToiDa (3.5 > 3) -> bị chặn
    expect(() =>
      t.db.prepare("UPDATE CT_PHIEUCHAM SET Diem = 3.5 WHERE SoPhieu = 'P-MAX-01' AND MaDT = 'DE01_2'").run(),
    ).toThrow(/LỖI KIỂM SOÁT/);

    // UPDATE trong ngưỡng hợp lệ -> cho phép
    t.db.prepare("UPDATE CT_PHIEUCHAM SET Diem = 2.5 WHERE SoPhieu = 'P-MAX-01' AND MaDT = 'DE01_2'").run();
    const ct = t.db.prepare("SELECT Diem FROM CT_PHIEUCHAM WHERE SoPhieu = 'P-MAX-01' AND MaDT = 'DE01_2'").get() as {
      Diem: number;
    };
    expect(ct.Diem).toBe(2.5);
  });

  it("Điểm (5): BANCHAM chấp nhận cả 4 trạng thái (gồm 'Ngoại tuyến') và chặn giá trị lạ", () => {
    const updateBan = t.db.prepare("UPDATE BANCHAM SET TrangThai = ? WHERE MaBan = 'BAN01'");
    for (const tt of ["Ngoại tuyến", "Mất kết nối", "Hỏng", "Trực tuyến"] as const) {
      updateBan.run(tt);
      const row = t.db.prepare("SELECT TrangThai FROM BANCHAM WHERE MaBan = 'BAN01'").get() as { TrangThai: string };
      expect(row.TrangThai).toBe(tt);
    }

    expect(() => updateBan.run("Đang bảo trì")).toThrow(/CHECK constraint failed/);
    expect(t.db.pragma("foreign_key_check")).toEqual([]);
  });

  it("Thứ tự đồng bộ trong 1 giao dịch: Chưa xác nhận -> CT_PHIEUCHAM + MINHCHUNG -> Đã xác nhận thành công; ngược lại thất bại", () => {
    const syncDungThuTu = t.db.transaction(() => {
      chenPhieuMau({ soPhieu: "P-SYNC-OK", maHV: "HV0008", trangThai: "Chưa xác nhận", daDongBo: 1 });
      const insCt = t.db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES (?, ?, ?, ?)");
      for (let i = 1; i <= 4; i++) {
        insCt.run("P-SYNC-OK", `DE01_${i}`, 1, null);
      }
      t.db
        .prepare(
          `INSERT INTO MINHCHUNG (MaMC, SoPhieu, DuongDan, ThoiDiemGhi, MaBamTep, MaKhoa, HanLuuTru)
           VALUES ('MC-SYNC-OK', 'P-SYNC-OK', 'minhchung/P-SYNC-OK.jpg', '2026-12-08T09:15:00Z', 'sha256-tep', 'KHOA01', '2027-12-08')`,
        )
        .run();
      t.db
        .prepare(
          `UPDATE PHIEUCHAM
           SET TrangThai = 'Đã xác nhận', MaCBXacNhan = 'CB201', ThoiDiemXacNhan = '2026-12-08T09:15:00Z', MaKiemTra = 'sha256-diem'
           WHERE SoPhieu = 'P-SYNC-OK'`,
        )
        .run();
    });

    syncDungThuTu();

    const phieu = t.db.prepare("SELECT TrangThai, DaDongBo FROM PHIEUCHAM WHERE SoPhieu = 'P-SYNC-OK'").get() as {
      TrangThai: string;
      DaDongBo: number;
    };
    expect(phieu).toEqual({ TrangThai: "Đã xác nhận", DaDongBo: 1 });
    const soCt = (t.db.prepare("SELECT COUNT(*) AS n FROM CT_PHIEUCHAM WHERE SoPhieu = 'P-SYNC-OK'").get() as { n: number }).n;
    expect(soCt).toBe(4);

    // Sau khi giao dịch hoàn tất, phiếu và chi tiết đã bị khoá
    expect(() => t.db.prepare("UPDATE CT_PHIEUCHAM SET Diem = 2 WHERE SoPhieu = 'P-SYNC-OK' AND MaDT = 'DE01_1'").run()).toThrow(
      /LỖI KIỂM SOÁT/,
    );

    // Ghi thẳng Đã xác nhận trước khi ghi CT_PHIEUCHAM -> bị trigger chặn & rollback toàn bộ giao dịch
    const syncSaiThuTu = t.db.transaction(() => {
      chenPhieuMau({ soPhieu: "P-SYNC-BAD", maHV: "HV0009", trangThai: "Đã xác nhận", daDongBo: 1 });
      t.db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES ('P-SYNC-BAD', 'DE01_1', 3, NULL)").run();
    });
    expect(() => syncSaiThuTu()).toThrow(/LỖI KIỂM SOÁT/);
    const rolledBack = t.db.prepare("SELECT SoPhieu FROM PHIEUCHAM WHERE SoPhieu = 'P-SYNC-BAD'").get();
    expect(rolledBack).toBeUndefined();
  });
});
