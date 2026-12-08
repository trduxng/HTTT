/**
 * PR-12 (MC-8): Báo cáo tổng hợp MB08 (kết quả đợt) & MB09 (luyện tập tháng).
 * Ẩn khi HTTT_PHAM_VI=thu-nghiem (404). Mọi truy vấn đi qua applyScope.
 */
import { Router } from "express";

import { applyScope, requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { khongTimThay } from "../../core/errors.js";
import { requireDayDu } from "../m05_result_appeal/phuc_tra.js";
import { danhSachDot, dotMacDinh } from "../tong_quan/service.js";

export function baoCaoRouter(): Router {
  const r = Router();

  /** MB08: Báo cáo tổng hợp kết quả kiểm tra theo đơn vị + so sánh chỉ tiêu huấn luyện. */
  r.get("/bao-cao/mb08", requireDayDu, requireAuth, requireQuyen("BAOCAO.XEM"), (req, res, next) => {
    try {
      const db = getDb();
      const nd = req.nd!;
      const ds = danhSachDot(db);
      const soKHChon = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : undefined;
      const dot = soKHChon ? ds.find((d) => d.SoKH === soKHChon) : dotMacDinh(ds);
      if (!dot) throw khongTimThay("đợt kiểm tra");

      const sc = applyScope(nd, { maDV: "hv.MaDV", maHV: "hv.MaHV" }, "BAOCAO.XEM");

      const rows = db
        .prepare(
          `SELECT dd.MaDV AS maDV, dd.TenDV AS tenDV,
                  COUNT(DISTINCT hv.MaHV) AS quanSo,
                  COUNT(DISTINCT CASE WHEN ctd.TrangThai = 'Dự kiểm tra' THEN hv.MaHV END) AS duKT,
                  COUNT(DISTINCT CASE WHEN ctd.TrangThai = 'Kiểm tra bù' THEN hv.MaHV END) AS vang,
                  COUNT(DISTINCT CASE WHEN kq.MaHV IS NOT NULL THEN hv.MaHV END) AS daCoKetQua,
                  SUM(CASE WHEN kq.MaXL = 'XL01' THEN 1 ELSE 0 END) AS gioi,
                  SUM(CASE WHEN kq.MaXL = 'XL02' THEN 1 ELSE 0 END) AS kha,
                  SUM(CASE WHEN kq.MaXL = 'XL03' THEN 1 ELSE 0 END) AS dat,
                  SUM(CASE WHEN kq.MaXL = 'XL04' THEN 1 ELSE 0 END) AS khongDat,
                  ROUND(AVG(kq.DiemTB), 2) AS diemTBChung,
                  ct.TyLeDatKH AS tyLeDatKH,
                  ct.TyLeKhaGioiKH AS tyLeKhaGioiKH
             FROM HOCVIEN hv
             JOIN DONVI dv ON dv.MaDV = hv.MaDV
             JOIN DONVI dd ON dd.MaDV = CASE WHEN dv.CapDV = 'Lớp' THEN dv.MaDVCapTren ELSE dv.MaDV END
             LEFT JOIN DSDUKIEMTRA ds ON ds.SoKH = ? AND ds.MaDV = dd.MaDV
             LEFT JOIN CT_DSDUKIEMTRA ctd ON ctd.SoDS = ds.SoDS AND ctd.MaHV = hv.MaHV
             LEFT JOIN KETQUA kq ON kq.SoKH = ? AND kq.MaHV = hv.MaHV
             LEFT JOIN CHITIEU_HUANLUYEN ct ON ct.SoKH = ? AND ct.MaDV = dd.MaDV
            WHERE ${sc.where}
            GROUP BY dd.MaDV, dd.TenDV, ct.TyLeDatKH, ct.TyLeKhaGioiKH
            ORDER BY dd.MaDV`,
        )
        .all(dot.SoKH, dot.SoKH, dot.SoKH, ...sc.params) as Array<{
        maDV: string;
        tenDV: string;
        quanSo: number;
        duKT: number;
        vang: number;
        daCoKetQua: number;
        gioi: number;
        kha: number;
        dat: number;
        khongDat: number;
        diemTBChung: number | null;
        tyLeDatKH: number | null;
        tyLeKhaGioiKH: number | null;
      }>;

      const donVi = rows.map((x) => {
        const tong = x.daCoKetQua || 0;
        const soDat = (x.gioi ?? 0) + (x.kha ?? 0) + (x.dat ?? 0);
        const soKhaGioi = (x.gioi ?? 0) + (x.kha ?? 0);
        const tyLeDat = tong > 0 ? Math.round((soDat / tong) * 1000) / 10 : 0;
        const tyLeKhaGioi = tong > 0 ? Math.round((soKhaGioi / tong) * 1000) / 10 : 0;
        return {
          ...x,
          tyLeDat,
          tyLeKhaGioi,
          datChiTieu: x.tyLeDatKH !== null ? tyLeDat >= x.tyLeDatKH : null,
        };
      });

      const tongQuanSo = donVi.reduce((s, d) => s + d.quanSo, 0);
      const tongVang = donVi.reduce((s, d) => s + d.vang, 0);
      const tongKQ = donVi.reduce((s, d) => s + d.daCoKetQua, 0);
      const tongDat = donVi.reduce((s, d) => s + d.gioi + d.kha + d.dat, 0);
      const tongKG = donVi.reduce((s, d) => s + d.gioi + d.kha, 0);

      // Mục II (MB08): Tình hình phúc tra của đợt theo phạm vi đơn vị.
      const ptRow = db
        .prepare(
          `SELECT COUNT(DISTINCT dpt.SoDon) AS soDonNhan,
                  COUNT(DISTINCT CASE WHEN dpt.TrangThai <> 'Không xem xét' THEN dpt.SoDon END) AS soDonHopLe,
                  COUNT(DISTINCT CASE WHEN dpt.TrangThai = 'Không xem xét' THEN dpt.SoDon END) AS soKhongXemXet,
                  COUNT(DISTINCT CASE WHEN dpt.TrangThai = 'Chờ phúc tra' THEN dpt.SoDon END) AS soChoPhucTra,
                  COUNT(DISTINCT CASE WHEN ptl.KetLuan = 'Giữ nguyên' THEN dpt.SoDon END) AS soGiuNguyen,
                  COUNT(DISTINCT CASE WHEN ptl.KetLuan = 'Điều chỉnh' THEN dpt.SoDon END) AS soDieuChinh
             FROM DONPHUCTRA dpt
             JOIN HOCVIEN hv ON hv.MaHV = dpt.MaHV
             LEFT JOIN PHIEUTRALOI ptl ON ptl.SoDon = dpt.SoDon
            WHERE dpt.SoKH = ? AND ${sc.where}`,
        )
        .get(dot.SoKH, ...sc.params) as {
        soDonNhan: number;
        soDonHopLe: number;
        soKhongXemXet: number;
        soChoPhucTra: number;
        soGiuNguyen: number;
        soDieuChinh: number;
      };

      res.json({
        mau: "MB08",
        dot: { soKH: dot.SoKH, namHoc: dot.NamHoc, dotKT: dot.DotKT, tuNgay: dot.TuNgay, denNgay: dot.DenNgay },
        dsDot: ds.map((d) => ({ soKH: d.SoKH, nhan: `${d.SoKH} · Đợt ${d.DotKT} năm học ${d.NamHoc}` })),
        tongHop: {
          tongQuanSo,
          tongVang,
          tongKQ,
          tyLeDat: tongKQ > 0 ? Math.round((tongDat / tongKQ) * 1000) / 10 : 0,
          tyLeKhaGioi: tongKQ > 0 ? Math.round((tongKG / tongKQ) * 1000) / 10 : 0,
        },
        donVi,
        phucTra: {
          soDonNhan: ptRow?.soDonNhan ?? 0,
          soDonHopLe: ptRow?.soDonHopLe ?? 0,
          soKhongXemXet: ptRow?.soKhongXemXet ?? 0,
          soChoPhucTra: ptRow?.soChoPhucTra ?? 0,
          soGiuNguyen: ptRow?.soGiuNguyen ?? 0,
          soDieuChinh: ptRow?.soDieuChinh ?? 0,
        },
      });
    } catch (e) {
      next(e);
    }
  });

  /** MB09: Báo cáo tổng hợp luyện tập theo tháng (YYYY-MM). */
  r.get("/bao-cao/mb09", requireDayDu, requireAuth, requireQuyen("BAOCAO.XEM"), (req, res, next) => {
    try {
      const db = getDb();
      const nd = req.nd!;
      const thangRaw = typeof req.query.thang === "string" && /^\d{4}-\d{2}$/.test(req.query.thang.trim())
        ? req.query.thang.trim()
        : new Date().toISOString().slice(0, 7);

      const sc = applyScope(nd, { maDV: "dd.MaDV" }, "BAOCAO.XEM");

      const donVi = db
        .prepare(
          `SELECT dd.MaDV AS maDV, dd.TenDV AS tenDV,
                  COALESCE(kh.SoBuoiKH, 0) AS soBuoiKH,
                  COALESCE(kh.SoLuotKH, 0) AS soLuotKH,
                  (SELECT COUNT(*) FROM PHIEUDANGKY pdk WHERE pdk.MaDV = dd.MaDV AND substr(pdk.NgayTap, 1, 7) = ?) AS soBuoiThucTe,
                  (SELECT COUNT(*) FROM CT_PHIEUDANGKY ct JOIN PHIEUDANGKY pdk ON pdk.SoPDK = ct.SoPDK
                    WHERE pdk.MaDV = dd.MaDV AND substr(pdk.NgayTap, 1, 7) = ?) AS soLuotThucTe,
                  (SELECT COUNT(*) FROM PHIEUNHANXET pnx JOIN PHIEUDANGKY pdk ON pdk.SoPDK = pnx.SoPDK
                    WHERE pdk.MaDV = dd.MaDV AND substr(pdk.NgayTap, 1, 7) = ? AND pnx.KetQuaSauBuoi = 'Đạt yêu cầu') AS soDatYeuCau,
                  (SELECT COUNT(*) FROM PHIEUNHANXET pnx JOIN PHIEUDANGKY pdk ON pdk.SoPDK = pnx.SoPDK
                    WHERE pdk.MaDV = dd.MaDV AND substr(pdk.NgayTap, 1, 7) = ?) AS tongNhanXet
             FROM DONVI dd
             LEFT JOIN KEHOACH_LUYENTAP kh ON kh.MaDV = dd.MaDV AND kh.Thang = ?
            WHERE dd.CapDV = 'Đại đội' AND ${sc.where}
            ORDER BY dd.MaDV`,
        )
        .all(thangRaw, thangRaw, thangRaw, thangRaw, thangRaw, ...sc.params) as Array<{
        maDV: string;
        tenDV: string;
        soBuoiKH: number;
        soLuotKH: number;
        soBuoiThucTe: number;
        soLuotThucTe: number;
        soDatYeuCau: number;
        tongNhanXet: number;
      }>;

      const loiThuongGap = db
        .prepare(
          `SELECT l.MaLoi AS maLoi, l.TenLoi AS tenLoi, dt.TenDT AS tenDT, COUNT(*) AS soLan
             FROM CT_PHIEUNHANXET ct
             JOIN PHIEUNHANXET pnx ON pnx.SoPNX = ct.SoPNX
             JOIN PHIEUDANGKY pdk ON pdk.SoPDK = pnx.SoPDK
             JOIN LOIDONGTAC l ON l.MaLoi = ct.MaLoi
             JOIN DONGTAC dt ON dt.MaDT = l.MaDT
            WHERE substr(pdk.NgayTap, 1, 7) = ?
            GROUP BY l.MaLoi, l.TenLoi, dt.TenDT
            ORDER BY soLan DESC
            LIMIT 10`,
        )
        .all(thangRaw);

      res.json({
        mau: "MB09",
        thang: thangRaw,
        donVi: donVi.map((d) => ({
          ...d,
          tyLeDatSauBuoi: d.tongNhanXet > 0 ? Math.round((d.soDatYeuCau / d.tongNhanXet) * 1000) / 10 : 0,
        })),
        loiThuongGap,
      });
    } catch (e) {
      next(e);
    }
  });

  return r;
}
