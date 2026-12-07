/**
 * M05 Kết quả (khung PR-00): đọc KETQUA qua applyScope. Tính điểm, duyệt, in MB03 làm ở PR-07.
 */
import { Router } from "express";

import { applyScope, requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { ApiError } from "../../core/errors.js";

export function m05KetQua(): Router {
  const r = Router();

  r.get("/ket-qua", requireAuth, requireQuyen("KETQUA.XEM"), (req, res) => {
    const nd = req.nd!;
    const soKH = typeof req.query.soKH === "string" ? req.query.soKH : null;
    const sc = applyScope(nd, { maDV: "hv.MaDV", maHV: "kq.MaHV" }, "KETQUA.XEM");
    const rows = getDb()
      .prepare(
        `SELECT kq.SoKH AS soKH, kq.MaHV AS maHV, hv.HoDem || ' ' || hv.Ten AS hoTen, hv.MaDV AS maDV,
                kq.DiemTB AS diemTB, xl.TenXL AS xepLoai, kq.TrangThaiDuyet AS trangThaiDuyet
           FROM KETQUA kq JOIN HOCVIEN hv ON hv.MaHV = kq.MaHV JOIN XEPLOAI xl ON xl.MaXL = kq.MaXL
          WHERE ${sc.where} ${soKH ? "AND kq.SoKH = ?" : ""}
          ORDER BY kq.SoKH DESC, kq.MaHV`,
      )
      .all(...sc.params, ...(soKH ? [soKH] : []));
    res.json(rows);
  });

  /** MC-5 Kết quả của tôi: mã học viên lấy từ phiên, không nhận từ tham số. */
  r.get("/ket-qua/cua-toi", requireAuth, requireQuyen("KETQUA.XEM"), (req, res, next) => {
    const nd = req.nd!;
    if (!nd.maHV) return next(new ApiError(403, "KHONG_CO_QUYEN", "Chỉ tài khoản học viên có trang này"));
    const db = getDb();
    const dsDot = db
      .prepare(
        `SELECT kq.SoKH AS soKH, kh.NamHoc AS namHoc, kh.DotKT AS dotKT FROM KETQUA kq JOIN KEHOACH kh ON kh.SoKH = kq.SoKH
          WHERE kq.MaHV = ? AND kq.TrangThaiDuyet = 'Đã duyệt' ORDER BY kh.TuNgay DESC`,
      )
      .all(nd.maHV) as Array<{ soKH: string; namHoc: string; dotKT: number }>;
    const soKH = typeof req.query.soKH === "string" ? req.query.soKH : dsDot[0]?.soKH;
    const hv = db
      .prepare("SELECT hv.MaHV AS maHV, hv.HoDem || ' ' || hv.Ten AS hoTen, d.TenDV AS donVi FROM HOCVIEN hv JOIN DONVI d ON d.MaDV = hv.MaDV WHERE hv.MaHV = ?")
      .get(nd.maHV);
    if (!soKH || !dsDot.some((d) => d.soKH === soKH)) {
      res.json({ hocVien: hv, dsDot, ketQua: null });
      return;
    }
    // Chỉ kết quả đã duyệt mới hiện cho học viên.
    const ketQua = db
      .prepare(
        `SELECT kq.SoKH AS soKH, kq.DiemTB AS diemTB, xl.TenXL AS xepLoai, kq.PhaiKTLai AS phaiKTLai, kq.NgayDuyet AS ngayDuyet,
                pc.MaBan AS maBan, pc.NgayCham AS ngayCham, pc.SoPhieu AS soPhieu
           FROM KETQUA kq JOIN XEPLOAI xl ON xl.MaXL = kq.MaXL
           LEFT JOIN PHIEUCHAM pc ON pc.SoKH = kq.SoKH AND pc.MaHV = kq.MaHV AND pc.TrangThai = 'Đã xác nhận'
          WHERE kq.SoKH = ? AND kq.MaHV = ? ORDER BY pc.LanKT DESC LIMIT 1`,
      )
      .get(soKH, nd.maHV) as { soPhieu: string | null } & Record<string, unknown>;
    const dongTac = db
      .prepare(
        `SELECT dt.ThuTu AS thuTu, dt.TenDT AS tenDT, dt.DiemToiDa AS diemToiDa, ct.Diem AS diem, l.TenLoi AS loiChinh
           FROM DONGTAC dt LEFT JOIN CT_PHIEUCHAM ct ON ct.MaDT = dt.MaDT AND ct.SoPhieu = ?
           LEFT JOIN LOIDONGTAC l ON l.MaLoi = ct.MaLoi ORDER BY dt.ThuTu`,
      )
      .all(ketQua.soPhieu);
    const { soPhieu: _bo, ...kq } = ketQua;
    res.json({ hocVien: hv, dsDot, ketQua: { ...kq, dongTac } });
  });

  r.post("/ket-qua/tinh", requireAuth, requireQuyen("KETQUA.TINH"), (_req, _res, next) => {
    next(new ApiError(501, "CHUA_LAM", "Tính ĐTB và xếp loại làm ở PR-07"));
  });

  return r;
}
