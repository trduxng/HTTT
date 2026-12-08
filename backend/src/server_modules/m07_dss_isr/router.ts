/** Router M07 Giám sát bàn chấm (PR-06 MC-3). */
import { Router } from "express";

import { requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { duLieuGiamSat, xuLyXungDot, type QuyetDinhXungDot } from "./giam_sat.js";

export function m07GiamSat(): Router {
  const r = Router();

  r.get("/giam-sat", requireAuth, requireQuyen("BANCHAM.GIAMSAT"), (req, res, next) => {
    try {
      const soKH = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : undefined;
      res.json(duLieuGiamSat(getDb(), soKH));
    } catch (e) {
      next(e);
    }
  });

  r.post("/giam-sat/xung-dot/:soPhieu/xu-ly", requireAuth, requireQuyen("BANCHAM.GIAMSAT"), (req, res, next) => {
    try {
      const body = (req.body ?? {}) as { quyetDinh?: unknown; lyDo?: unknown };
      const quyetDinh = String(body.quyetDinh ?? "") as QuyetDinhXungDot;
      const lyDo = typeof body.lyDo === "string" ? body.lyDo : undefined;
      res.json(xuLyXungDot(getDb(), req.nd!, String(req.params.soPhieu), quyetDinh, lyDo));
    } catch (e) {
      next(e);
    }
  });

  return r;
}
