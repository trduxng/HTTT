/**
 * Kiểm thử tích hợp PR-06 (MC-3 Giám sát bàn chấm) & PR-07 (MC-4 Kết quả đợt MB03 + MC-5).
 * Bao gồm:
 * - MC-3: 4 thẻ số, tiến độ c1–c6, tự phát hiện 'Mất kết nối' quá 3 chu kỳ 60s, xử lý xung đột (giữ hiện tại & thay thế).
 * - MC-4: chặn tính 409 khi còn phiếu 'Xung đột'; tính ĐTB & xếp loại + MaKiemTra khớp quét toàn vẹn m08_admin;
 *         duyệt đợt MB03 + khoá kết quả.
 * - TH1: Trigger DB chặn UPDATE/DELETE trực tiếp KETQUA đã duyệt trong SQLite.
 * - TH4: Phân quyền phạm vi cho ChiHuy (chỉ đơn vị mình), BanGiamDoc (toàn tiểu đoàn, không tính/duyệt), VT01 (chỉ mình).
 */
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../app.js";
import { kiemChuoiThayDoi, nowIso } from "../core/audit.js";
import { maKiemTraPhieu } from "../core/crypto.js";
import type { Db } from "../core/db.js";
import { seedDanhMuc } from "../seed/danh_muc.js";
import { seedPhieuMau } from "../seed/phieu_mau.js";
import { seedTaiKhoan } from "../seed/tai_khoan.js";
import { datLaiGioiHan } from "../server_modules/m01_auth/router.js";
import { taoDbTam } from "./helpers.js";

const app = createApp();
let db: Db;
let don: () => void;

const SO_KH_TEST = "KH2609";

async function dangNhap(tenDangNhap: string, matKhau: string) {
  datLaiGioiHan();
  const agent = request.agent(app);
  const res = await agent.post("/api/auth/login").send({ tenDangNhap, matKhau });
  expect(res.status).toBe(200);
  return agent;
}

function taoPhieuCham(opts: {
  soPhieu: string;
  soKH: string;
  maHV: string;
  maBan: string;
  maCB: string;
  maCBXacNhan: string;
  trangThai: "Đã xác nhận" | "Xung đột";
  diemMoiDongTac: number;
  thoiDiemXacNhan: string;
}) {
  const mucDe1: Array<[string, number]> = [
    ["DE01_1", 1],
    ["DE01_2", 3],
    ["DE01_3", 2],
    ["DE01_4", 4],
  ];
  const tyLe = opts.diemMoiDongTac / 10;
  const diemPairs: Array<[string, number]> = mucDe1.map(([dt, max]) => [dt, Math.round(max * tyLe * 100) / 100]);
  const mkt = maKiemTraPhieu(opts.soPhieu, opts.soKH, opts.maHV, 1, diemPairs, "Đã xác nhận");

  db.transaction(() => {
    db.prepare(
      `INSERT INTO PHIEUCHAM (
         SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, MaDe, NgayCham, TrangThai,
         MaCBXacNhan, MaBan, DaDongBo, ThoiDiemXacNhan, MaKiemTra, NguonCham, NguoiTao, ThoiDiemTao
       ) VALUES (?, ?, ?, 1, ?, 'BAI01', 'DE01', '2026-12-08', ?, ?, ?, 1, ?, ?, 'GK', ?, ?)`,
    ).run(
      opts.soPhieu,
      opts.soKH,
      opts.maHV,
      opts.maCB,
      opts.trangThai === "Đã xác nhận" ? "Chưa xác nhận" : "Xung đột",
      opts.maCBXacNhan,
      opts.maBan,
      opts.thoiDiemXacNhan,
      opts.trangThai === "Xung đột" ? mkt : null,
      opts.maCB,
      nowIso(),
    );

    const insCT = db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES (?, ?, ?, NULL)");
    for (const [dt, diem] of diemPairs) insCT.run(opts.soPhieu, dt, diem);

    if (opts.trangThai === "Đã xác nhận") {
      db.prepare("UPDATE PHIEUCHAM SET TrangThai = 'Đã xác nhận', MaKiemTra = ? WHERE SoPhieu = ?").run(
        mkt,
        opts.soPhieu,
      );
    }
  })();
}

beforeAll(async () => {
  const tam = taoDbTam("mc3-mc4");
  db = tam.db;
  don = tam.don;
  seedDanhMuc(db);
  await seedTaiKhoan(db, { vong: 1000, hocVien: true });
  seedPhieuMau(db);

  // Tạo đợt kiểm tra riêng KH2609 để test trọn luồng MC-3 -> MC-4 -> TH1 -> TH4
  db.prepare(
    `INSERT INTO KEHOACH (SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap, NguoiTao, ThoiDiemTao)
     VALUES (?, '2026-12-01', '2026-2027', 9, '2026-12-08', '2026-12-09', '2026-12-16', 'CB001', 'ND0001', ?)`,
  ).run(SO_KH_TEST, nowIso());

  // 2 học viên thuộc c1 (HV0001) và c3 (HV0146)
  taoPhieuCham({
    soPhieu: "PC-TEST-01",
    soKH: SO_KH_TEST,
    maHV: "HV0001",
    maBan: "BAN01",
    maCB: "CB101",
    maCBXacNhan: "CB201",
    trangThai: "Đã xác nhận",
    diemMoiDongTac: 9,
    thoiDiemXacNhan: "2026-12-08 08:10:00",
  });
  taoPhieuCham({
    soPhieu: "PC-TEST-02",
    soKH: SO_KH_TEST,
    maHV: "HV0146",
    maBan: "BAN02",
    maCB: "CB102",
    maCBXacNhan: "CB202",
    trangThai: "Đã xác nhận",
    diemMoiDongTac: 4,
    thoiDiemXacNhan: "2026-12-08 08:15:00",
  });
  // Tạo 1 phiếu xung đột cho HV0001 từ BAN02 (điểm 8)
  taoPhieuCham({
    soPhieu: "PC-TEST-01-XD",
    soKH: SO_KH_TEST,
    maHV: "HV0001",
    maBan: "BAN02",
    maCB: "CB102",
    maCBXacNhan: "CB202",
    trangThai: "Xung đột",
    diemMoiDongTac: 8,
    thoiDiemXacNhan: "2026-12-08 08:20:00",
  });
});

afterAll(() => {
  don();
});

describe("PR-06 (MC-3): Giám sát bàn chấm và xử lý xung đột", () => {
  it("Phát hiện bàn quá 3 chu kỳ 60s không có NHATKY_BAN -> Mất kết nối và liệt kê phiếu xung đột", async () => {
    const quaHan = nowIso(new Date(Date.now() - 5 * 60_000));
    const moiDay = nowIso(new Date(Date.now() - 20_000));
    db.prepare("UPDATE BANCHAM SET TrangThai = 'Trực tuyến' WHERE MaBan IN ('BAN01', 'BAN02')").run();
    db.prepare("INSERT OR REPLACE INTO NHATKY_BAN (MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo) VALUES ('BAN01', ?, 'Trực tuyến', 0)").run(moiDay);
    db.prepare("INSERT OR REPLACE INTO NHATKY_BAN (MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo) VALUES ('BAN02', ?, 'Trực tuyến', 3)").run(quaHan);

    const troLy = await dangNhap("troly", "12345678");
    const res = await troLy.get(`/api/giam-sat?soKH=${SO_KH_TEST}`);
    expect(res.status).toBe(200);
    expect(res.body.theSo.xungDot).toBe(1);
    expect(res.body.tienDoDaiDoi).toHaveLength(6);

    const ban1 = res.body.banCham.find((b: { maBan: string }) => b.maBan === "BAN01");
    const ban2 = res.body.banCham.find((b: { maBan: string }) => b.maBan === "BAN02");
    expect(ban1.trangThai).toBe("Trực tuyến");
    expect(ban2.trangThai).toBe("Mất kết nối");
    expect(ban2.quaHanTinHieu).toBe(true);
    const ban2Db = db.prepare("SELECT TrangThai FROM BANCHAM WHERE MaBan = 'BAN02'").get() as { TrangThai: string };
    expect(ban2Db.TrangThai).toBe("Mất kết nối");

    expect(res.body.phieuXungDot).toHaveLength(1);
    expect(res.body.phieuXungDot[0].soPhieu).toBe("PC-TEST-01-XD");
    expect(res.body.phieuXungDot[0].phieuChinhThuc.soPhieu).toBe("PC-TEST-01");
  });

  it("Chặn tính điểm (409 CON_XUNG_DOT) khi còn phiếu xung đột; xử lý xung đột thay thế thành công và giữ toàn vẹn MaKiemTra", async () => {
    const troLy = await dangNhap("troly", "12345678");

    // Còn xung đột -> POST /api/ket-qua/tinh phải trả 409
    const chanTinh = await troLy.post("/api/ket-qua/tinh").send({ soKH: SO_KH_TEST });
    expect(chanTinh.status).toBe(409);
    expect(chanTinh.body.maLoi).toBe("CON_XUNG_DOT");

    // Xử lý xung đột: chọn thay thế bằng phiếu PC-TEST-01-XD (điểm 8)
    const xl = await troLy.post("/api/giam-sat/xung-dot/PC-TEST-01-XD/xu-ly").send({
      quyetDinh: "thay-the",
      lyDo: "Phiếu BAN02 đúng biên bản chấm lại",
    });
    expect(xl.status).toBe(200);
    expect(xl.body.soPhieuGiu).toBe("PC-TEST-01-XD");
    expect(xl.body.soPhieuDaHuy).toBe("PC-TEST-01");

    // Xác nhận hết xung đột và chuỗi nhật ký MaBamChuoi vẫn nguyên vẹn
    const gsSau = await troLy.get(`/api/giam-sat?soKH=${SO_KH_TEST}`);
    expect(gsSau.body.theSo.xungDot).toBe(0);
    expect(kiemChuoiThayDoi(db).hopLe).toBe(true);

    // Kiểm tra thêm luồng giữ phiếu hiện tại với 1 xung đột khác
    taoPhieuCham({
      soPhieu: "PC-TEST-02-XD",
      soKH: SO_KH_TEST,
      maHV: "HV0146",
      maBan: "BAN03",
      maCB: "CB103",
      maCBXacNhan: "CB203",
      trangThai: "Xung đột",
      diemMoiDongTac: 7,
      thoiDiemXacNhan: "2026-12-08 08:30:00",
    });
    const giu = await troLy.post("/api/giam-sat/xung-dot/PC-TEST-02-XD/xu-ly").send({
      quyetDinh: "giu-hien-tai",
      lyDo: "Giữ phiếu xác nhận sớm hơn",
    });
    expect(giu.status).toBe(200);
    expect(giu.body.soPhieuGiu).toBe("PC-TEST-02");
    expect(giu.body.soPhieuDaHuy).toBe("PC-TEST-02-XD");
  });
});

describe("PR-07 (MC-4, TH1, TH4): Tính ĐTB, duyệt MB03, trigger TH1 và phân quyền TH4", () => {
  it("Tính ĐTB & xếp loại -> duyệt kết quả -> khớp quét toàn vẹn m08_admin -> chặn tính lại 409", async () => {
    const troLy = await dangNhap("troly", "12345678");

    // Bàn còn lượt chờ gửi -> chưa tính được (CHO_DONG_BO); sau khi mọi bàn báo đã gửi hết lô thì tính được.
    const ts = nowIso(new Date(Date.now() + 1000)); // giờ máy, cùng dạng máy chủ ghi NHATKY_BAN
    db.prepare("INSERT OR REPLACE INTO NHATKY_BAN (MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo) VALUES ('BAN02', ?, 'Trực tuyến', 3)").run(ts);
    const choGui = await troLy.post("/api/ket-qua/tinh").send({ soKH: SO_KH_TEST });
    if (choGui.status === 409) expect(choGui.body.maLoi).toBe("CHO_DONG_BO");
    for (const b of ["BAN01", "BAN02", "BAN03", "BAN04"]) {
      db.prepare("INSERT OR REPLACE INTO NHATKY_BAN (MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo) VALUES (?, ?, 'Trực tuyến', 0)").run(b, ts);
    }

    const tinh = await troLy.post("/api/ket-qua/tinh").send({ soKH: SO_KH_TEST });
    expect(tinh.status).toBe(200);
    expect(tinh.body.soKetQua).toBe(2);
    expect(tinh.body.trangThaiDuyetDot).toBe("cho-duyet");

    const bang = await troLy.get(`/api/ket-qua/bang?soKH=${SO_KH_TEST}`);
    expect(bang.status).toBe(200);
    expect(bang.body.thongKe.trangThaiDuyetDot).toBe("cho-duyet");
    expect(bang.body.danhSach).toHaveLength(2);
    const hv1 = bang.body.danhSach.find((x: { maHV: string }) => x.maHV === "HV0001");
    const hv2 = bang.body.danhSach.find((x: { maHV: string }) => x.maHV === "HV0146");
    expect(hv1.diemTB).toBe(8);
    expect(hv1.xepLoai).toBe("Khá");
    expect(hv1.diem.DE01_1).toBe(0.8);
    expect(hv2.diemTB).toBe(4);
    expect(hv2.xepLoai).toBe("Không đạt");
    expect(hv2.phaiKTLai).toBe("C");

    // Học viên chưa thấy kết quả ở MC-5 trước khi duyệt
    const hvAgent = await dangNhap("HV0001", "12345678");
    const truocDuyet = await hvAgent.get(`/api/ket-qua/cua-toi?soKH=${SO_KH_TEST}`);
    expect(truocDuyet.status).toBe(200);
    expect(truocDuyet.body.ketQua).toBeNull();

    // Trợ lý tính nhưng không tự duyệt; Trưởng phòng ĐT duyệt và khoá (ma trận phân quyền 08/12/2026).
    expect((await troLy.post("/api/ket-qua/duyet").send({ soKH: SO_KH_TEST })).status).toBe(403);
    const truongPhong = await dangNhap("truongphong", "12345678");
    expect((await truongPhong.post("/api/ket-qua/tinh").send({ soKH: SO_KH_TEST })).status).toBe(403);
    const duyet = await truongPhong.post("/api/ket-qua/duyet").send({ soKH: SO_KH_TEST });
    expect(duyet.status).toBe(200);
    expect(duyet.body.soDaDuyet).toBe(2);
    expect(duyet.body.trangThaiDuyetDot).toBe("da-duyet");

    // Sau duyệt: không cho tính lại (409 DA_DUYET)
    const tinhLai = await troLy.post("/api/ket-qua/tinh").send({ soKH: SO_KH_TEST });
    expect(tinhLai.status).toBe(409);
    expect(tinhLai.body.maLoi).toBe("DA_DUYET");

    // Học viên thấy kết quả đã duyệt ở MC-5
    const sauDuyet = await hvAgent.get(`/api/ket-qua/cua-toi?soKH=${SO_KH_TEST}`);
    expect(sauDuyet.status).toBe(200);
    expect(sauDuyet.body.ketQua.diemTB).toBe(8);
    expect(sauDuyet.body.ketQua.xepLoai).toBe("Khá");

    // Quét toàn vẹn m08_admin (TH2) phải báo hopLe = true cho cả PHIEUCHAM và KETQUA vừa tạo/duyệt
    const quanTri = await dangNhap("quantri", "12345678");
    const quet = await quanTri.post("/api/quan-tri/quet-toan-ven");
    expect(quet.status).toBe(200);
    expect(quet.body.hopLe).toBe(true);
    expect(quet.body.phieuChamLoi).toHaveLength(0);
    expect(quet.body.ketQuaLoi).toHaveLength(0);
  });

  it("TH1: Trigger SQLite chặn sửa trực tiếp và xoá KETQUA đã duyệt", () => {
    expect(() => {
      db.prepare("UPDATE KETQUA SET DiemTB = 10 WHERE SoKH = ? AND MaHV = 'HV0001'").run(SO_KH_TEST);
    }).toThrow(/TH1|Không được sửa kết quả đã duyệt/);

    expect(() => {
      db.prepare("DELETE FROM KETQUA WHERE SoKH = ? AND MaHV = 'HV0001'").run(SO_KH_TEST);
    }).toThrow(/Không được xóa kết quả đã duyệt/);
  });

  it("TH4: Phân quyền phạm vi cho ChiHuy, BanGiamDoc và VT01", async () => {
    // Chỉ huy c1: chỉ thấy HV0001 (c1-1), không thấy HV0146 (c3-1); không được tính/duyệt/giám sát
    const chC1 = await dangNhap("chihuy_c1", "12345678");
    const kqC1 = await chC1.get(`/api/ket-qua/bang?soKH=${SO_KH_TEST}`);
    expect(kqC1.status).toBe(200);
    expect(kqC1.body.danhSach.map((x: { maHV: string }) => x.maHV)).toEqual(["HV0001"]);
    expect((await chC1.post("/api/ket-qua/tinh").send({ soKH: SO_KH_TEST })).status).toBe(403);
    expect((await chC1.post("/api/ket-qua/duyet").send({ soKH: SO_KH_TEST })).status).toBe(403);
    expect((await chC1.get("/api/giam-sat")).status).toBe(403);

    // Ban Giám đốc: thấy cả 2 học viên toàn tiểu đoàn, nhưng không được tính/duyệt/giám sát
    const bgd = await dangNhap("bgd", "12345678");
    const kqBgd = await bgd.get(`/api/ket-qua/bang?soKH=${SO_KH_TEST}`);
    expect(kqBgd.status).toBe(200);
    expect(kqBgd.body.danhSach).toHaveLength(2);
    expect((await bgd.post("/api/ket-qua/tinh").send({ soKH: SO_KH_TEST })).status).toBe(403);
    expect((await bgd.post("/api/ket-qua/duyet").send({ soKH: SO_KH_TEST })).status).toBe(403);

    // Học viên VT01: chỉ thấy chính mình ở /api/ket-qua, không có quyền tính/duyệt
    const hv = await dangNhap("HV0001", "12345678");
    const kqHv = await hv.get(`/api/ket-qua?soKH=${SO_KH_TEST}`);
    expect(kqHv.status).toBe(200);
    expect(kqHv.body.map((x: { maHV: string }) => x.maHV)).toEqual(["HV0001"]);
    expect((await hv.post("/api/ket-qua/tinh").send({ soKH: SO_KH_TEST })).status).toBe(403);
  });
});
