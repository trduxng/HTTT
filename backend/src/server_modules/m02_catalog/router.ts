/** Router M02 Danh mục (MC-0 Thẻ 1). */
import { Router } from "express";

import { requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { duLieuSai } from "../../core/errors.js";
import { laLoaiDanhMuc, suaDanhMuc, thamChieuDanhMuc, themDanhMuc, xemDanhMuc } from "./service.js";

export function m02Catalog(): Router {
  const r = Router();

  r.get("/danh-muc/tham-chieu", requireAuth, requireQuyen("DANHMUC.XEM"), (_req, res) => {
    res.json(thamChieuDanhMuc(getDb()));
  });

  r.get("/danh-muc/:loai", requireAuth, requireQuyen("DANHMUC.XEM"), (req, res, next) => {
    try {
      const loai = String(req.params.loai);
      if (!laLoaiDanhMuc(loai)) throw duLieuSai("Loại danh mục không hợp lệ");
      const q = typeof req.query.q === "string" ? req.query.q : undefined;
      const maDV = typeof req.query.maDV === "string" ? req.query.maDV : undefined;
      res.json({ loai, danhSach: xemDanhMuc(getDb(), req.nd!, loai, { q, maDV }) });
    } catch (e) {
      next(e);
    }
  });

  r.post("/danh-muc/:loai", requireAuth, requireQuyen("DANHMUC.SUA"), (req, res, next) => {
    try {
      const loai = String(req.params.loai);
      if (!laLoaiDanhMuc(loai)) throw duLieuSai("Loại danh mục không hợp lệ");
      const kq = themDanhMuc(getDb(), req.nd!, loai, (req.body ?? {}) as Record<string, unknown>);
      res.status(201).json(kq);
    } catch (e) {
      next(e);
    }
  });

  r.put("/danh-muc/:loai/:ma", requireAuth, requireQuyen("DANHMUC.SUA"), (req, res, next) => {
    try {
      const loai = String(req.params.loai);
      if (!laLoaiDanhMuc(loai)) throw duLieuSai("Loại danh mục không hợp lệ");
      const kq = suaDanhMuc(getDb(), req.nd!, loai, String(req.params.ma), (req.body ?? {}) as Record<string, unknown>);
      res.json(kq);
    } catch (e) {
      next(e);
    }
  });

  return r;
}
