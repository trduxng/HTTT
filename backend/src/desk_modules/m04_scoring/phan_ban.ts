/**
 * Chia học viên dự kiểm tra cho từng bàn chấm của một đợt.
 *
 * Quy tắc (theo thiết kế LICHKIEMTRA – MB01): mỗi đại đội có một dòng lịch kiểm tra (ngày, buổi, bãi).
 * Bàn chấm đặt ở bãi nào (phân công bàn của đợt) thì nhận học viên của các đại đội kiểm tra tại bãi đó.
 * Các bàn cùng một bãi dùng chung danh sách; trùng phiếu giữa 2 bàn được xử lý ở bước đồng bộ (xung đột).
 * Đợt chưa có lịch kiểm tra: giữ cách cũ, mỗi bàn nhận toàn bộ học viên dự kiểm tra.
 */
import type { Db } from "../../core/db.js";
import { docPhanCongBan } from "../../server_modules/m03_plan/service.js";

export type HocVienGoi = { MaHV: string; HoDem: string; Ten: string; MaDV: string; MaDaiDoi: string };

export type LichDaiDoi = { maDV: string; tenDV: string; ngayKT: string; buoi: string; soHV: number };

export type PhanChiaBan = {
  maBan: string;
  maBai: string;
  tenBai: string;
  coLich: boolean;
  daiDoi: LichDaiDoi[];
  soHocVien: number;
};

/** Học viên "Dự kiểm tra" của đợt, kèm mã đại đội (lớp → đại đội cấp trên). */
function hocVienDuKiemTra(db: Db, soKH: string): HocVienGoi[] {
  return db
    .prepare(
      `SELECT h.MaHV, h.HoDem, h.Ten, h.MaDV,
              CASE WHEN dv.CapDV = 'Lớp' THEN dv.MaDVCapTren ELSE h.MaDV END AS MaDaiDoi
         FROM CT_DSDUKIEMTRA ct
         JOIN DSDUKIEMTRA ds ON ds.SoDS = ct.SoDS
         JOIN HOCVIEN h ON h.MaHV = ct.MaHV
         LEFT JOIN DONVI dv ON dv.MaDV = h.MaDV
        WHERE ds.SoKH = ? AND ct.TrangThai = 'Dự kiểm tra'
        ORDER BY h.MaHV ASC`,
    )
    .all(soKH) as HocVienGoi[];
}

function lichCuaDot(db: Db, soKH: string) {
  return db
    .prepare(
      `SELECT l.MaDV, d.TenDV, l.NgayKT, l.Buoi, l.MaBai
         FROM LICHKIEMTRA l JOIN DONVI d ON d.MaDV = l.MaDV
        WHERE l.SoKH = ?
        ORDER BY l.NgayKT, CASE l.Buoi WHEN 'Sáng' THEN 0 ELSE 1 END, l.MaDV`,
    )
    .all(soKH) as Array<{ MaDV: string; TenDV: string; NgayKT: string; Buoi: string; MaBai: string }>;
}

/** Học viên trong gói của một bàn và thông tin phân chia của bàn đó. */
export function hocVienCuaBan(db: Db, soKH: string, maBan: string): { phanChia: PhanChiaBan; hocVien: HocVienGoi[] } {
  const ban = docPhanCongBan(db, soKH).find((b) => b.maBan === maBan);
  if (!ban) throw new Error(`Không có bàn ${maBan}`);
  const tatCa = hocVienDuKiemTra(db, soKH);
  const lich = lichCuaDot(db, soKH);
  const demTheoDaiDoi = new Map<string, number>();
  for (const hv of tatCa) demTheoDaiDoi.set(hv.MaDaiDoi, (demTheoDaiDoi.get(hv.MaDaiDoi) ?? 0) + 1);

  if (lich.length === 0) {
    return {
      phanChia: { maBan, maBai: ban.maBai, tenBai: ban.tenBai, coLich: false, daiDoi: [], soHocVien: tatCa.length },
      hocVien: tatCa,
    };
  }
  const lichBai = lich.filter((l) => l.MaBai === ban.maBai);
  const dsDaiDoi = new Set(lichBai.map((l) => l.MaDV));
  const hocVien = tatCa.filter((hv) => dsDaiDoi.has(hv.MaDaiDoi));
  return {
    phanChia: {
      maBan,
      maBai: ban.maBai,
      tenBai: ban.tenBai,
      coLich: true,
      daiDoi: lichBai.map((l) => ({ maDV: l.MaDV, tenDV: l.TenDV, ngayKT: l.NgayKT, buoi: l.Buoi, soHV: demTheoDaiDoi.get(l.MaDV) ?? 0 })),
      soHocVien: hocVien.length,
    },
    hocVien,
  };
}

/** Phân chia của cả 4 bàn trong đợt (cho hộp thoại Xuất gói). */
export function phanChiaCacBan(db: Db, soKH: string): { coLich: boolean; ban: PhanChiaBan[]; daiDoiChuaCoBan: string[] } {
  const bans = docPhanCongBan(db, soKH);
  const ketQua = bans.map((b) => hocVienCuaBan(db, soKH, b.maBan).phanChia);
  const lich = lichCuaDot(db, soKH);
  const baiCoBan = new Set(bans.map((b) => b.maBai));
  return {
    coLich: lich.length > 0,
    ban: ketQua,
    daiDoiChuaCoBan: lich.filter((l) => !baiCoBan.has(l.MaBai)).map((l) => l.MaDV),
  };
}
