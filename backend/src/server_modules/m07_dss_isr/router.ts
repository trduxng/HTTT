/** M07 phần giám sát (ISR-S): GET /api/giam-sat?soKH= (chỉ đọc). */
import { Router } from "express";

import { requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { giamSat } from "./giam_sat.js";

export function m07GiamSat(): Router {
  const r = Router();
  r.get("/giam-sat", requireAuth, requireQuyen("BANCHAM.GIAMSAT"), (req, res) => {
    const soKH = typeof req.query.soKH === "string" && req.query.soKH ? req.query.soKH : undefined;
    res.json(giamSat(getDb(), req.nd!, soKH));
  });
  return r;
}
