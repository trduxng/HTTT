/** Router M03 Kế hoạch kiểm tra (MC-1 — MB01 rút gọn). */
import { Router } from "express";

import { requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { duLieuSai } from "../../core/errors.js";
import { requireDayDu } from "../m05_result_appeal/phuc_tra.js";
import {
  capNhatChiTietGD2,
  capNhatKeHoach,
  chiTietKeHoach,
  danhSachKeHoach,
  taoKeHoach,
  type ChiTietGD2Input,
  type KeHoachInput,
  type PhanCongBanInput,
} from "./service.js";

function docPhanCong(raw: unknown): PhanCongBanInput[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw duLieuSai("Danh sách phân công bàn chấm không hợp lệ");
  return raw.map((x) => {
    const o = (x ?? {}) as Record<string, unknown>;
    return {
      maBan: typeof o.maBan === "string" ? o.maBan.trim() : "",
      maBai: typeof o.maBai === "string" ? o.maBai.trim() : "",
      maCBGiamKhao: typeof o.maCBGiamKhao === "string" && o.maCBGiamKhao.trim() ? o.maCBGiamKhao.trim() : null,
      maCBToTruong: typeof o.maCBToTruong === "string" && o.maCBToTruong.trim() ? o.maCBToTruong.trim() : null,
    };
  });
}

function docBodyKeHoach(body: unknown): KeHoachInput {
  const b = (body ?? {}) as Record<string, unknown>;
  return {
    soKH: typeof b.soKH === "string" ? b.soKH.trim() : "",
    namHoc: typeof b.namHoc === "string" ? b.namHoc.trim() : "",
    dotKT: Number(b.dotKT),
    tuNgay: typeof b.tuNgay === "string" ? b.tuNgay.trim() : "",
    denNgay: typeof b.denNgay === "string" ? b.denNgay.trim() : "",
    hanPhucTra: typeof b.hanPhucTra === "string" ? b.hanPhucTra.trim() : "",
    ngayLap: typeof b.ngayLap === "string" ? b.ngayLap.trim() : undefined,
    phanCongBan: docPhanCong(b.phanCongBan),
  };
}

export function m03Plan(): Router {
  const r = Router();

  r.get("/ke-hoach", requireAuth, requireQuyen("KEHOACH.XEM"), (_req, res) => {
    res.json(danhSachKeHoach(getDb()));
  });

  r.get("/ke-hoach/:soKH", requireAuth, requireQuyen("KEHOACH.XEM"), (req, res, next) => {
    try {
      res.json(chiTietKeHoach(getDb(), String(req.params.soKH)));
    } catch (e) {
      next(e);
    }
  });

  r.post("/ke-hoach", requireAuth, requireQuyen("KEHOACH.SUA"), (req, res, next) => {
    try {
      const kq = taoKeHoach(getDb(), req.nd!, docBodyKeHoach(req.body));
      res.status(201).json(kq);
    } catch (e) {
      next(e);
    }
  });

  r.put("/ke-hoach/:soKH", requireAuth, requireQuyen("KEHOACH.SUA"), (req, res, next) => {
    try {
      const body = docBodyKeHoach(req.body);
      const kq = capNhatKeHoach(getDb(), req.nd!, String(req.params.soKH), body);
      res.json(kq);
    } catch (e) {
      next(e);
    }
  });

  /** Mở rộng Giai đoạn 2: lưu LICHKIEMTRA, CHITIEU_HUANLUYEN, KEHOACH_LUYENTAP (ẩn 404 ở thu-nghiem). */
  r.put("/ke-hoach/:soKH/chi-tiet-gd2", requireDayDu, requireAuth, requireQuyen("KEHOACH.SUA"), (req, res, next) => {
    try {
      const b = (req.body ?? {}) as Record<string, unknown>;
      const input: ChiTietGD2Input = {};
      if (Array.isArray(b.lichKiemTra)) {
        input.lichKiemTra = b.lichKiemTra.map((x) => {
          const o = (x ?? {}) as Record<string, unknown>;
          return {
            maDV: typeof o.maDV === "string" ? o.maDV.trim() : "",
            ngayKT: typeof o.ngayKT === "string" ? o.ngayKT.trim() : "",
            buoi: typeof o.buoi === "string" ? o.buoi.trim() : "",
            maBai: typeof o.maBai === "string" ? o.maBai.trim() : "",
          };
        });
      }
      if (Array.isArray(b.chiTieu)) {
        input.chiTieu = b.chiTieu.map((x) => {
          const o = (x ?? {}) as Record<string, unknown>;
          return {
            maDV: typeof o.maDV === "string" ? o.maDV.trim() : "",
            tyLeDatKH: Number(o.tyLeDatKH),
            tyLeKhaGioiKH: Number(o.tyLeKhaGioiKH),
          };
        });
      }
      if (Array.isArray(b.keHoachLuyenTap)) {
        input.keHoachLuyenTap = b.keHoachLuyenTap.map((x) => {
          const o = (x ?? {}) as Record<string, unknown>;
          return {
            maDV: typeof o.maDV === "string" ? o.maDV.trim() : "",
            thang: typeof o.thang === "string" ? o.thang.trim() : "",
            soBuoiKH: Number(o.soBuoiKH),
            soLuotKH: Number(o.soLuotKH),
          };
        });
      }
      const kq = capNhatChiTietGD2(getDb(), req.nd!, String(req.params.soKH), input);
      res.json(kq);
    } catch (e) {
      next(e);
    }
  });

  return r;
}
