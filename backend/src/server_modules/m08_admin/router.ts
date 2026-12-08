/** M08 Quản trị: /api/quan-tri/* (HETHONG.QUANTRI, chỉ hồ sơ QuanTri). */
import { Router } from "express";

import { mayTram, requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { datLaiMatKhau, dsNguoiDung, dsSaoLuu, moKhoa, nhatKyThayDoi, nhatKyTruyCap, quetToanVen, saoLuu, suaNguoiDung, taoNguoiDung } from "./service.js";

const s = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);

export function m08QuanTri(): Router {
  const r = Router();
  r.use("/quan-tri", requireAuth, requireQuyen("HETHONG.QUANTRI"));

  r.get("/quan-tri/nguoi-dung", (req, res) => {
    res.json(dsNguoiDung(getDb(), { q: s(req.query.q), maVT: s(req.query.maVT) }));
  });
  r.post("/quan-tri/nguoi-dung", async (req, res) => {
    res.status(201).json(await taoNguoiDung(getDb(), req.nd!, req.body ?? {}));
  });
  r.patch("/quan-tri/nguoi-dung/:maND", (req, res) => {
    res.json(suaNguoiDung(getDb(), req.nd!, String(req.params.maND), req.body ?? {}));
  });
  r.post("/quan-tri/nguoi-dung/:maND/mo-khoa", (req, res) => {
    res.json(moKhoa(getDb(), req.nd!, String(req.params.maND)));
  });
  r.post("/quan-tri/nguoi-dung/:maND/dat-lai-mat-khau", async (req, res) => {
    res.json(await datLaiMatKhau(getDb(), req.nd!, String(req.params.maND)));
  });

  r.get("/quan-tri/nhat-ky-truy-cap", (req, res) => {
    res.json(
      nhatKyTruyCap(getDb(), {
        tu: s(req.query.tu), den: s(req.query.den), maND: s(req.query.maND), ketQua: s(req.query.ketQua),
        trang: Number(req.query.trang) || 1, coTrang: Number(req.query.coTrang) || 50,
      }),
    );
  });
  r.get("/quan-tri/nhat-ky-thay-doi", (_req, res) => {
    res.json(nhatKyThayDoi(getDb()));
  });

  r.post("/quan-tri/quet-toan-ven", (req, res) => {
    res.json(quetToanVen(getDb(), req.nd!, mayTram(req)));
  });
  r.get("/quan-tri/sao-luu", (_req, res) => {
    res.json(dsSaoLuu(getDb()));
  });
  r.post("/quan-tri/sao-luu", async (req, res) => {
    res.status(201).json(await saoLuu(getDb(), req.nd!, mayTram(req)));
  });
  // POST /quan-tri/minh-chung/don-dep: chờ xoaMinhChungHetHan() của Dũng (H4).
  return r;
}
