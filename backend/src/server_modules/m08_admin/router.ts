/** Router M08 Quản trị hệ thống (MC-0 Thẻ 2 & Thẻ 3). Toàn bộ yêu cầu HETHONG.QUANTRI. */
import { Router } from "express";

import { kiemChuoiThayDoi } from "../../core/audit.js";
import { mayTram, requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import {
  capNhatNguoiDung,
  danhSachMinhChungHetHan,
  danhSachNguoiDung,
  danhSachSaoLuu,
  datLaiMatKhau,
  donMinhChungHetHan,
  duongDanSaoLuuAnToan,
  moKhoaNguoiDung,
  phucHoiSaoLuu,
  quetToanVen,
  taoNguoiDung,
  taoSaoLuu,
  thamChieuNguoiDung,
  xemNhatKyThayDoi,
  xemNhatKyTruyCap,
} from "./service.js";

export function m08Admin(): Router {
  const r = Router();
  const guard = [requireAuth, requireQuyen("HETHONG.QUANTRI")];

  r.get("/quan-tri/tham-chieu", ...guard, (_req, res) => {
    res.json(thamChieuNguoiDung(getDb()));
  });

  r.get("/quan-tri/nguoi-dung", ...guard, (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q : undefined;
    res.json({ danhSach: danhSachNguoiDung(getDb(), q) });
  });

  r.post("/quan-tri/nguoi-dung", ...guard, async (req, res, next) => {
    try {
      const kq = await taoNguoiDung(getDb(), req.nd!, (req.body ?? {}) as Record<string, unknown>);
      res.status(201).json(kq);
    } catch (e) {
      next(e);
    }
  });

  r.put("/quan-tri/nguoi-dung/:maND", ...guard, (req, res, next) => {
    try {
      res.json(capNhatNguoiDung(getDb(), req.nd!, String(req.params.maND), (req.body ?? {}) as Record<string, unknown>));
    } catch (e) {
      next(e);
    }
  });

  r.post("/quan-tri/nguoi-dung/:maND/mo-khoa", ...guard, (req, res, next) => {
    try {
      res.json(moKhoaNguoiDung(getDb(), req.nd!, String(req.params.maND), mayTram(req)));
    } catch (e) {
      next(e);
    }
  });

  r.post("/quan-tri/nguoi-dung/:maND/dat-lai-mat-khau", ...guard, async (req, res, next) => {
    try {
      const mk = typeof req.body?.matKhauMoi === "string" ? req.body.matKhauMoi : undefined;
      res.json(await datLaiMatKhau(getDb(), req.nd!, String(req.params.maND), mk));
    } catch (e) {
      next(e);
    }
  });

  r.get("/quan-tri/nhat-ky-truy-cap", ...guard, (req, res) => {
    res.json({
      danhSach: xemNhatKyTruyCap(getDb(), {
        ketQua: typeof req.query.ketQua === "string" ? req.query.ketQua : undefined,
        q: typeof req.query.q === "string" ? req.query.q : undefined,
        limit: typeof req.query.limit === "string" ? Number(req.query.limit) : undefined,
      }),
    });
  });

  r.get("/quan-tri/nhat-ky-thay-doi", ...guard, (req, res) => {
    res.json(
      xemNhatKyThayDoi(getDb(), {
        tenBang: typeof req.query.tenBang === "string" ? req.query.tenBang : undefined,
        q: typeof req.query.q === "string" ? req.query.q : undefined,
        limit: typeof req.query.limit === "string" ? Number(req.query.limit) : undefined,
      }),
    );
  });

  r.get("/quan-tri/kiem-tra-chuoi-nhat-ky", ...guard, (_req, res) => {
    res.json(kiemChuoiThayDoi(getDb()));
  });

  r.get("/quan-tri/sao-luu", ...guard, (_req, res) => {
    res.json({ danhSach: danhSachSaoLuu(getDb()) });
  });

  r.post("/quan-tri/sao-luu", ...guard, async (req, res, next) => {
    try {
      res.status(201).json(await taoSaoLuu(getDb(), req.nd!));
    } catch (e) {
      next(e);
    }
  });

  r.get("/quan-tri/sao-luu/:tenTep/tai", ...guard, (req, res, next) => {
    try {
      const tenTep = String(req.params.tenTep ?? "");
      const full = duongDanSaoLuuAnToan(getDb(), tenTep);
      res.download(full, tenTep);
    } catch (e) {
      next(e);
    }
  });

  r.post("/quan-tri/sao-luu/:tenTep/phuc-hoi", ...guard, async (req, res, next) => {
    try {
      const tenTep = String(req.params.tenTep ?? "");
      res.json(await phucHoiSaoLuu(getDb(), req.nd!, tenTep));
    } catch (e) {
      next(e);
    }
  });

  r.post("/quan-tri/quet-toan-ven", ...guard, (req, res) => {
    res.json(quetToanVen(getDb(), req.nd!, true));
  });

  r.get("/quan-tri/minh-chung-het-han", ...guard, (_req, res) => {
    const danhSach = danhSachMinhChungHetHan(getDb());
    res.json({ soLuong: danhSach.length, danhSach });
  });

  r.post("/quan-tri/don-minh-chung", ...guard, (req, res) => {
    res.json(donMinhChungHetHan(getDb(), req.nd!));
  });

  return r;
}
