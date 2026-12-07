/** GET /api/tong-quan?soKH= : một lần gọi trả mọi ô đúng hồ sơ (mục 5A.5). */
import { Router } from "express";

import { requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { tongQuan } from "./service.js";

export function tongQuanRouter(): Router {
  const r = Router();
  r.get("/tong-quan", requireAuth, requireQuyen("TONGQUAN.XEM"), (req, res) => {
    const soKH = typeof req.query.soKH === "string" && req.query.soKH ? req.query.soKH : undefined;
    res.json(tongQuan(getDb(), req.nd!, soKH));
  });
  return r;
}
