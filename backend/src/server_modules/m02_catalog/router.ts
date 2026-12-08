/** M02 Danh mục: GET (DANHMUC.XEM), POST, PATCH (DANHMUC.SUA) /api/danh-muc/:loai. */
import { Router } from "express";

import { requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { suaDanhMuc, taoDanhMuc, xemDanhMuc } from "./danh_muc.js";

export function m02DanhMuc(): Router {
  const r = Router();
  r.get("/danh-muc/:loai", requireAuth, requireQuyen("DANHMUC.XEM"), (req, res) => {
    const q = typeof req.query.q === "string" && req.query.q.trim() ? req.query.q.trim() : undefined;
    res.json(xemDanhMuc(getDb(), req.nd!, String(req.params.loai), q));
  });
  r.post("/danh-muc/:loai", requireAuth, requireQuyen("DANHMUC.SUA"), (req, res) => {
    res.status(201).json(taoDanhMuc(getDb(), req.nd!, String(req.params.loai), req.body ?? {}));
  });
  r.patch("/danh-muc/:loai/:ma", requireAuth, requireQuyen("DANHMUC.SUA"), (req, res) => {
    res.json(suaDanhMuc(getDb(), req.nd!, String(req.params.loai), String(req.params.ma), req.body ?? {}));
  });
  return r;
}
