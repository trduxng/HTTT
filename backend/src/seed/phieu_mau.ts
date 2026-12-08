/**
 * Phiếu chấm mẫu để Tổng quan chạy được trước khi có luồng đồng bộ của Dũng (PR-05):
 *  - KH2502 (đợt trước, đã xong): danh sách đủ 6 đại đội, 450 phiếu đã xác nhận, KETQUA đã duyệt.
 *  - KH2601 (đợt hiện tại, đang chấm): danh sách c1, c2, c3, c5 khớp quân số, c4 sai lệch, c6 chưa gửi;
 *    c1 chấm xong, c2 và c3 đang chấm; BAN04 mất kết nối.
 * Ghi PHIEUCHAM ở trạng thái 'Chưa xác nhận', ghi đủ CT_PHIEUCHAM rồi mới chuyển 'Đã xác nhận'
 * (đúng thứ tự mục 7 kế hoạch, chạy được cả sau migration 013).
 */
import fs from "node:fs";
import path from "node:path";

import { BACKEND_DIR } from "../core/config.js";
import { maKiemTraKetQua, maKiemTraPhieu, sha256 } from "../core/crypto.js";
import type { Db } from "../core/db.js";
import { DAI_DOI, DONG_TAC, DOT_HIEN_TAI, XEP_LOAI } from "./danh_muc.js";
import { taoRng, type Rng } from "./rng.js";

// Ảnh PNG 1x1 tối giản hợp lệ làm minh chứng mẫu cho 10 phiếu đầu mỗi đợt khi seed trên đĩa thật.
const ANH_MAU_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=",
  "base64",
);
const BAM_ANH_MAU = sha256(ANH_MAU_PNG);

export const DOT_TRUOC = "KH2502";

type HV = { MaHV: string; MaDV: string; DaiDoi: string };

const GIAM_KHAO: Record<string, [string, string]> = { BAN01: ["CB101", "CB201"], BAN02: ["CB102", "CB202"], BAN03: ["CB103", "CB203"], BAN04: ["CB104", "CB204"] };
const BAI: Record<string, string> = { BAN01: "BAI01", BAN02: "BAI01", BAN03: "BAI02", BAN04: "BAI02" };

function diemNgauNhien(rng: Rng, nen: number): number {
  const d = nen + (rng.next() - 0.5) * 2;
  return Math.max(2, Math.min(10, Math.round(d * 2) / 2));
}

function xepLoai(diemTB: number): string {
  for (const [ma, , tu, den] of XEP_LOAI) if (diemTB >= tu && (diemTB < den || (den === 10 && diemTB <= 10))) return ma;
  return "XL04";
}

export function seedPhieuMau(db: Db): { phieu: number; ketQua: number } {
  const rng = taoRng(2502);
  const hvs = db
    .prepare("SELECT h.MaHV, h.MaDV, d.MaDVCapTren AS DaiDoi FROM HOCVIEN h JOIN DONVI d ON d.MaDV = h.MaDV ORDER BY h.MaHV")
    .all() as HV[];
  const theoDaiDoi = (c: string) => hvs.filter((h) => h.DaiDoi === c);

  db.prepare(
    "INSERT INTO KEHOACH (SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap, NguoiTao, ThoiDiemTao) VALUES (?,?,?,?,?,?,?,?,?,?)",
  ).run(DOT_TRUOC, "2026-05-04", "2025-2026", 2, "2026-05-18", "2026-05-19", "2026-05-26", "CB001", "CB001", "2026-05-04 08:00:00");

  const insDS = db.prepare("INSERT INTO DSDUKIEMTRA (SoDS, SoKH, MaDV, NgayLap, QuanSo, NguoiLap) VALUES (?,?,?,?,?,?)");
  const insCT = db.prepare("INSERT INTO CT_DSDUKIEMTRA (SoDS, MaHV, TrangThai, LyDoVang) VALUES (?,?,?,?)");
  const insPC = db.prepare(
    `INSERT INTO PHIEUCHAM (SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai, MaBan, DaDongBo, NguoiTao, ThoiDiemTao)
     VALUES (?,?,?,1,?,?,?,'Chưa xác nhận',?,1,?,?)`,
  );
  const insCTPC = db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES (?,?,?,?)");
  const insMC = db.prepare(
    "INSERT INTO MINHCHUNG (MaMC, SoPhieu, DuongDan, ThoiDiemGhi, MaBamTep, MaKhoa, HanLuuTru) VALUES (?,?,?,?,?,?,?)",
  );
  const xacNhan = db.prepare("UPDATE PHIEUCHAM SET TrangThai = 'Đã xác nhận', MaCBXacNhan = ?, ThoiDiemXacNhan = ?, MaKiemTra = ? WHERE SoPhieu = ?");
  const luuAnhDia = Boolean(db.name && db.name !== ":memory:");
  const mcRoot = process.env.HTTT_MINHCHUNG_DIR ?? path.join(BACKEND_DIR, "data", "minhchung");
  const demMCDot: Record<string, number> = {};
  let soPhieu = 0;

  const cham = (soKH: string, hv: HV, maBan: string, ngay: string, gio: string, nen: number): number[] => {
    soPhieu++;
    const sp = `PC${soKH.slice(2)}-${String(soPhieu).padStart(5, "0")}`;
    const [gk, tt] = GIAM_KHAO[maBan]!;
    insPC.run(sp, soKH, hv.MaHV, gk, BAI[maBan], ngay, maBan, gk, `${ngay} ${gio}`);
    const nenHV = nen + (rng.next() + rng.next() + rng.next() - 1.5) * 3.4;
    const diem = DONG_TAC.map(() => diemNgauNhien(rng, nenHV));
    DONG_TAC.forEach(([maDT], i) => {
      const d = diem[i]!;
      insCTPC.run(sp, maDT, d, d < 7 ? `L${i + 1}${rng.int(1, 4)}` : null);
    });
    if (luuAnhDia && (demMCDot[soKH] ?? 0) < 10) {
      demMCDot[soKH] = (demMCDot[soKH] ?? 0) + 1;
      const tenTep = `${sp}_phieu_mau.png`;
      const dirDot = path.join(mcRoot, soKH);
      fs.mkdirSync(dirDot, { recursive: true });
      fs.writeFileSync(path.join(dirDot, tenTep), ANH_MAU_PNG);
      insMC.run(`MC-${sp}`, sp, path.posix.join("minhchung", soKH, tenTep), `${ngay} ${gio}`, BAM_ANH_MAU, "SHA256-LOCAL", "2027-12-31");
    }
    const mkt = maKiemTraPhieu(sp, soKH, hv.MaHV, 1, DONG_TAC.map(([maDT], i) => [maDT, diem[i]!]), "Đã xác nhận");
    xacNhan.run(tt, `${ngay} ${gio}`, mkt, sp);
    return diem;
  };

  // ---- KH2502: đợt trước, xong và đã duyệt ----
  const insKQ = db.prepare(
    `INSERT INTO KETQUA (SoKH, MaHV, DiemTB, MaXL, PhaiKTLai, NgayDuyet, TrangThaiDuyet, MaCBDuyet, MaKiemTra) VALUES (?,?,?,?,?,?,?,?,?)`,
  );
  let soKQ = 0;
  const nenDaiDoi: Record<string, number> = { c1: 7.6, c2: 7.2, c3: 6.9, c4: 7.4, c5: 6.6, c6: 7.0 };
  DAI_DOI.forEach((c, i) => {
    const ds = theoDaiDoi(c);
    const soDS = `DS2502-${c}`;
    insDS.run(soDS, DOT_TRUOC, c, "2026-05-11", ds.length, `CB01${i + 1}`);
    ds.forEach((hv, j) => {
      insCT.run(soDS, hv.MaHV, "Dự kiểm tra", null);
      const maBan = `BAN0${(i % 4) + 1}`;
      const ngay = i < 3 ? "2026-05-18" : "2026-05-19";
      const diem = cham(DOT_TRUOC, hv, maBan, ngay, `0${7 + Math.floor(j / 20)}:${String((j * 3) % 60).padStart(2, "0")}:00`, nenDaiDoi[c]!);
      const tb = Math.round((diem.reduce((a, b) => a + b, 0) / diem.length) * 100) / 100;
      const xl = xepLoai(tb);
      const phaiKT = xl === "XL04" ? "C" : "K";
      insKQ.run(DOT_TRUOC, hv.MaHV, tb, xl, phaiKT, "2026-05-21", "Đã duyệt", "CB002", maKiemTraKetQua(DOT_TRUOC, hv.MaHV, tb, xl, phaiKT, "Đã duyệt"));
      soKQ++;
    });
  });

  // ---- KH2601: đợt hiện tại, đang chấm ----
  const VANG: Record<string, number> = { c1: 2, c2: 3, c3: 1, c5: 2 };
  for (const c of ["c1", "c2", "c3", "c4", "c5"]) {
    const ds = theoDaiDoi(c);
    const soDS = `DS2601-${c}`;
    const i = DAI_DOI.indexOf(c as (typeof DAI_DOI)[number]);
    // c4 sai lệch: báo quân số đủ nhưng danh sách thiếu 2 học viên.
    const trongDS = c === "c4" ? ds.slice(0, ds.length - 2) : ds;
    insDS.run(soDS, DOT_HIEN_TAI, c, "2026-12-03", ds.length, `CB01${i + 1}`);
    trongDS.forEach((hv, j) => {
      const vang = j < (VANG[c] ?? 0);
      insCT.run(soDS, hv.MaHV, vang ? "Kiểm tra bù" : "Dự kiểm tra", vang ? "Nằm viện điều trị" : null);
    });
  }
  const daChamToi: Record<string, number> = { c1: Infinity, c2: 51, c3: 38 };
  const banCua: Record<string, string[]> = { c1: ["BAN01", "BAN02"], c2: ["BAN03"], c3: ["BAN04"] };
  for (const c of ["c1", "c2", "c3"]) {
    const ds = theoDaiDoi(c).slice(VANG[c] ?? 0);
    ds.slice(0, Math.min(ds.length, daChamToi[c]!)).forEach((hv, j) => {
      const ban = banCua[c]![j % banCua[c]!.length]!;
      const phut = 7 * 60 + Math.floor(j * 1.6);
      cham(DOT_HIEN_TAI, hv, ban, "2026-12-07", `${String(Math.floor(phut / 60)).padStart(2, "0")}:${String(phut % 60).padStart(2, "0")}:00`, nenDaiDoi[c]! + 0.3);
    });
  }

  const ban = db.prepare("UPDATE BANCHAM SET TrangThai = ?, LanDongBoCuoi = ? WHERE MaBan = ?");
  ban.run("Trực tuyến", "2026-12-07 09:41:00", "BAN01");
  ban.run("Trực tuyến", "2026-12-07 09:40:30", "BAN02");
  ban.run("Trực tuyến", "2026-12-07 09:41:10", "BAN03");
  ban.run("Mất kết nối", "2026-12-07 09:18:00", "BAN04");
  const nk = db.prepare("INSERT INTO NHATKY_BAN (MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo) VALUES (?,?,?,?)");
  nk.run("BAN01", "2026-12-07 09:41:00", "Trực tuyến", 0);
  nk.run("BAN02", "2026-12-07 09:40:30", "Trực tuyến", 0);
  nk.run("BAN03", "2026-12-07 09:41:10", "Trực tuyến", 1);
  nk.run("BAN04", "2026-12-07 09:18:00", "Trực tuyến", 0);
  nk.run("BAN04", "2026-12-07 09:21:00", "Mất kết nối", 6);

  return { phieu: soPhieu, ketQua: soKQ };
}
