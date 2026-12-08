/**
 * M05 Phúc tra (PR-10, giai đoạn 2). Ẩn khi HTTT_PHAM_VI=thu-nghiem: mọi đường dẫn /phuc-tra trả 404.
 */
import { Router, type RequestHandler } from "express";

import { requireAuth, requireQuyen } from "../../core/auth.js";
import { phamVi } from "../../core/config.js";
import { getDb } from "../../core/db.js";
import { khongCoQuyen, khongTimThay } from "../../core/errors.js";
import { inMB05 } from "./in_mb05.js";
import { chiTietDon, danhSachDon, giamKhaoPhucTra, lapPhieuTraLoi, nopDon, xetDon } from "./phuc_tra.js";

const chuoi = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);

/** Chế độ thử nghiệm: phần chỉ thiết kế trả 404 như chưa có. */
export const chiDayDu: RequestHandler = (_req, _res, next) => (phamVi() === "day-du" ? next() : next(khongTimThay("trang")));

/** Học viên (PHUCTRA.NOP) hoặc trợ lý (PHUCTRA.XET). */
const xemDon: RequestHandler = (req, _res, next) =>
  req.nd!.quyen.has("PHUCTRA.XET") || req.nd!.quyen.has("PHUCTRA.NOP") ? next() : next(khongCoQuyen());

export function m05PhucTra(): Router {
  const r = Router();
  r.use("/phuc-tra", chiDayDu);

  r.post("/phuc-tra/don", requireAuth, requireQuyen("PHUCTRA.NOP"), (req, res) => {
    res.status(201).json(nopDon(getDb(), req.nd!, req.body ?? {}));
  });

  r.get("/phuc-tra/don", requireAuth, xemDon, (req, res) => {
    res.json(danhSachDon(getDb(), req.nd!, { soKH: chuoi(req.query.soKH), trangThai: chuoi(req.query.trangThai) }));
  });

  r.get("/phuc-tra/don/:soDon", requireAuth, xemDon, (req, res) => {
    res.json(chiTietDon(getDb(), req.nd!, String(req.params.soDon)));
  });

  r.get("/phuc-tra/don/:soDon/giam-khao", requireAuth, requireQuyen("PHUCTRA.XET"), (req, res) => {
    res.json(giamKhaoPhucTra(getDb(), req.nd!, String(req.params.soDon)));
  });

  r.post("/phuc-tra/don/:soDon/xet", requireAuth, requireQuyen("PHUCTRA.XET"), (req, res) => {
    res.json(xetDon(getDb(), req.nd!, String(req.params.soDon), req.body?.xacNhanDonVi));
  });

  r.post("/phuc-tra/don/:soDon/phieu-tra-loi", requireAuth, requireQuyen("PHUCTRA.XET"), (req, res) => {
    res.status(201).json(lapPhieuTraLoi(getDb(), req.nd!, String(req.params.soDon), req.body ?? {}));
  });

  r.get("/phuc-tra/don/:soDon/in", requireAuth, xemDon, (req, res) => {
    res.type("html").send(inMB05(getDb(), req.nd!, String(req.params.soDon)));
  });

  return r;
}
