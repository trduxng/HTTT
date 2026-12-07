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

  r.post("/ket-qua/tinh", requireAuth, requireQuyen("KETQUA.TINH"), (_req, _res, next) => {
    next(new ApiError(501, "CHUA_LAM", "Tính ĐTB và xếp loại làm ở PR-07"));
  });

  return r;
}
