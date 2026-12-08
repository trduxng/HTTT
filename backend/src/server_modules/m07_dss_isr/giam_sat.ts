/**
 * MC-3 Giám sát bàn chấm (ISR-S rút gọn). Chỉ đọc: trạng thái bàn do tác vụ đồng bộ của Dũng ghi.
 * Mọi số liệu theo học viên đi qua applyScope.
 */
import { nowIso } from "../../core/audit.js";
import { applyScope, type NguoiDungPhien } from "../../core/auth.js";
import type { Db } from "../../core/db.js";
import { khongTimThay } from "../../core/errors.js";
import { danhSachDot, dotMacDinh } from "../tong_quan/service.js";

/**
 * Bật khi API giải quyết xung đột của Dũng (H3, `POST /api/sync/xung-dot/:soPhieu/giai-quyet`) đã gộp.
 * Trước đó bảng xung đột chỉ để xem.
 */
export const CO_API_XU_LY_XUNG_DOT = false;

export function giamSat(db: Db, nd: NguoiDungPhien, soKHChon?: string) {
  const ds = danhSachDot(db);
  const dot = soKHChon ? ds.find((d) => d.SoKH === soKHChon) : dotMacDinh(ds);
  if (!dot) throw khongTimThay("đợt kiểm tra");
  const soKH = dot.SoKH;
  const sc = applyScope(nd, { maDV: "hv.MaDV" });

  const ban = db
    .prepare(
      `SELECT b.MaBan AS maBan, b.MaBai AS maBai, bk.TenBai AS tenBai, b.TrangThai AS trangThai, b.LanDongBoCuoi AS lanDongBoCuoi,
              COALESCE((SELECT nk.SoLuotChoDongBo FROM NHATKY_BAN nk WHERE nk.MaBan = b.MaBan ORDER BY nk.ThoiDiem DESC LIMIT 1), 0) AS soChoDongBo,
              (SELECT COUNT(*) FROM PHIEUCHAM pc WHERE pc.MaBan = b.MaBan AND pc.SoKH = ?) AS soPhieu
         FROM BANCHAM b LEFT JOIN BAIKIEMTRA bk ON bk.MaBai = b.MaBai
        ORDER BY b.MaBan`,
    )
    .all(soKH) as Array<{ maBan: string; maBai: string; tenBai: string | null; trangThai: string; lanDongBoCuoi: string | null; soChoDongBo: number; soPhieu: number }>;

  const nhatKy = db
    .prepare("SELECT MaBan AS maBan, ThoiDiem AS thoiDiem, TrangThai AS trangThai, SoLuotChoDongBo AS soChoDongBo FROM NHATKY_BAN ORDER BY ThoiDiem DESC LIMIT 50")
    .all() as Array<{ maBan: string; thoiDiem: string; trangThai: string; soChoDongBo: number }>;

  // Tiến độ theo đại đội: đã chấm = học viên có phiếu lần 1 đã xác nhận; mẫu số = học viên "Dự kiểm tra" trong danh sách đợt.
  const tienDoDaiDoi = db
    .prepare(
      `SELECT dd.MaDV AS maDV, dd.TenDV AS tenDV, COUNT(*) AS quanSo,
              SUM(EXISTS (SELECT 1 FROM CT_DSDUKIEMTRA ct JOIN DSDUKIEMTRA d ON d.SoDS = ct.SoDS
                           WHERE d.SoKH = ? AND ct.MaHV = hv.MaHV AND ct.TrangThai = 'Dự kiểm tra')) AS duKiemTra,
              SUM(EXISTS (SELECT 1 FROM PHIEUCHAM pc WHERE pc.SoKH = ? AND pc.MaHV = hv.MaHV AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận')) AS daCham,
              SUM(EXISTS (SELECT 1 FROM PHIEUCHAM pc WHERE pc.SoKH = ? AND pc.MaHV = hv.MaHV AND pc.TrangThai = 'Chưa xác nhận')) AS choXacNhan
         FROM HOCVIEN hv JOIN DONVI dv ON dv.MaDV = hv.MaDV
         JOIN DONVI dd ON dd.MaDV = CASE WHEN dv.CapDV = 'Lớp' THEN dv.MaDVCapTren ELSE dv.MaDV END
        WHERE ${sc.where}
        GROUP BY dd.MaDV ORDER BY dd.MaDV`,
    )
    .all(soKH, soKH, soKH, ...sc.params) as Array<{ maDV: string; tenDV: string; quanSo: number; duKiemTra: number; daCham: number; choXacNhan: number }>;

  // Phiếu xung đột: trạng thái 'Xung đột' (sau migration 015 của Dũng) hoặc hai phiếu cùng (học viên, lần) trước khi có 015.
  const xungDot = db
    .prepare(
      `SELECT pc.SoPhieu AS soPhieu, pc.MaHV AS maHV, hv.HoDem || ' ' || hv.Ten AS hoTen, hv.MaDV AS maDV, pc.LanKT AS lanKT,
              pc.MaBan AS maBan, pc.TrangThai AS trangThai, pc.ThoiDiemXacNhan AS thoiDiemXacNhan,
              cb.HoDem || ' ' || cb.Ten AS giamKhao,
              (SELECT ROUND(AVG(ct.Diem), 2) FROM CT_PHIEUCHAM ct WHERE ct.SoPhieu = pc.SoPhieu) AS diemTB
         FROM PHIEUCHAM pc JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV LEFT JOIN CANBO cb ON cb.MaCB = pc.MaCB
        WHERE pc.SoKH = ? AND ${sc.where}
          AND (pc.TrangThai = 'Xung đột'
               OR (SELECT COUNT(*) FROM PHIEUCHAM x WHERE x.SoKH = pc.SoKH AND x.MaHV = pc.MaHV AND x.LanKT = pc.LanKT) > 1)
        ORDER BY pc.MaHV, pc.LanKT, COALESCE(pc.ThoiDiemXacNhan, '9999')`,
    )
    .all(soKH, ...sc.params) as Array<{
    soPhieu: string; maHV: string; hoTen: string; maDV: string; lanKT: number; maBan: string | null; trangThai: string;
    thoiDiemXacNhan: string | null; giamKhao: string | null; diemTB: number | null;
  }>;

  const dem = (tt: string) => ban.filter((b) => b.trangThai === tt).length;
  return {
    dot: { soKH, tuNgay: dot.TuNgay, denNgay: dot.DenNgay },
    dsDot: ds.map((d) => ({ soKH: d.SoKH, nhan: `${d.SoKH} · Đợt ${d.DotKT} năm học ${d.NamHoc}` })),
    tomTat: {
      tongBan: ban.length,
      trucTuyen: dem("Trực tuyến"),
      ngoaiTuyen: dem("Ngoại tuyến"),
      matKetNoi: dem("Mất kết nối"),
      hong: dem("Hỏng"),
      choDongBo: ban.reduce((s, b) => s + b.soChoDongBo, 0),
      xungDot: xungDot.length,
    },
    ban,
    nhatKy,
    tienDoDaiDoi,
    xungDot,
    coTheXuLyXungDot: CO_API_XU_LY_XUNG_DOT,
    capNhatLuc: nowIso(),
  };
}
