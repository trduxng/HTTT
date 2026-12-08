/** API MC-1 Đợt kiểm tra (6A.4 PR-02). */
import { Router } from "express";

import { requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { inMB01 } from "./in_mb01.js";
import { chiTietDot, dsBai, dsBan, dsDot, kiemDot, suaDot, taoDot } from "./service.js";

export function m03KeHoach(): Router {
  const r = Router();
  r.get("/dot-kiem-tra", requireAuth, requireQuyen("KEHOACH.XEM"), (_req, res) => {
    const db = getDb();
    res.json({ dsDot: dsDot(db), dsBan: dsBan(db), dsBai: dsBai(db) });
  });
  r.get("/dot-kiem-tra/:soKH", requireAuth, requireQuyen("KEHOACH.XEM"), (req, res) => {
    res.json(chiTietDot(getDb(), String(req.params.soKH)));
  });
  r.get("/dot-kiem-tra/:soKH/in", requireAuth, requireQuyen("KEHOACH.XEM"), (req, res) => {
    res.type("html").send(inMB01(getDb(), String(req.params.soKH)));
  });
  r.post("/dot-kiem-tra", requireAuth, requireQuyen("KEHOACH.SUA"), (req, res) => {
    res.status(201).json(taoDot(getDb(), req.nd!, kiemDot(req.body, true)));
  });
  r.patch("/dot-kiem-tra/:soKH", requireAuth, requireQuyen("KEHOACH.SUA"), (req, res) => {
    const soKH = String(req.params.soKH);
    res.json(suaDot(getDb(), req.nd!, soKH, kiemDot({ ...req.body, soKH }, false)));
  });
  return r;
}
