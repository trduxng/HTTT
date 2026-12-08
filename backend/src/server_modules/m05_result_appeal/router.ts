/**
 * M05 Kết quả (PR-07: MC-4 MB03 & MC-5 Kết quả của tôi).
 * Mọi truy vấn đi qua applyScope (TH4).
 */
import { Router } from "express";

import { requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { ApiError } from "../../core/errors.js";
import { phucTraRouter } from "./phuc_tra.js";
import { bangKetQuaDot, danhSachKetQua, duyetKetQuaDot, tinhKetQuaDot } from "./service.js";

export function m05KetQua(): Router {
  const r = Router();
  r.use(phucTraRouter());

  /** Danh sách kết quả dạng mảng (kèm 7 cột điểm, soPhieu, maMC; lọc theo applyScope). */
  r.get("/ket-qua", requireAuth, requireQuyen("KETQUA.XEM"), (req, res, next) => {
    try {
      const soKH = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : null;
      const maDV = typeof req.query.maDV === "string" && req.query.maDV.trim() ? req.query.maDV.trim() : null;
      const q = typeof req.query.q === "string" && req.query.q.trim() ? req.query.q.trim() : null;
      res.json(danhSachKetQua(getDb(), req.nd!, { soKH, maDV, q }));
    } catch (e) {
      next(e);
    }
  });

  /** Dữ liệu đầy đủ cho màn MC-4 (dải trạng thái, danh sách đợt, đơn vị, 7 động tác, bảng kết quả). */
  r.get("/ket-qua/bang", requireAuth, requireQuyen("KETQUA.XEM"), (req, res, next) => {
    try {
      const soKH = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : null;
      const maDV = typeof req.query.maDV === "string" && req.query.maDV.trim() ? req.query.maDV.trim() : null;
      const q = typeof req.query.q === "string" && req.query.q.trim() ? req.query.q.trim() : null;
      res.json(bangKetQuaDot(getDb(), req.nd!, { soKH, maDV, q }));
    } catch (e) {
      next(e);
    }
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

  r.post("/ket-qua/tinh", requireAuth, requireQuyen("KETQUA.TINH"), (req, res, next) => {
    try {
      const soKH = typeof req.body?.soKH === "string" ? req.body.soKH : "";
      res.json(tinhKetQuaDot(getDb(), req.nd!, soKH));
    } catch (e) {
      next(e);
    }
  });

  r.post("/ket-qua/duyet", requireAuth, requireQuyen("KETQUA.DUYET"), (req, res, next) => {
    try {
      const soKH = typeof req.body?.soKH === "string" ? req.body.soKH : "";
      res.json(duyetKetQuaDot(getDb(), req.nd!, soKH));
    } catch (e) {
      next(e);
    }
  });

  return r;
}
