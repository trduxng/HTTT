/**
 * Mô đun M06: Luyện tập điều lệnh (MB06 Đăng ký luyện tập & MB07 Phiếu nhận xét lỗi động tác).
 * Giai đoạn 2: chỉ kích hoạt khi HTTT_PHAM_VI=day-du; ở chế độ thu-nghiem mọi route trả 404 KHONG_TIM_THAY.
 */
import { Router, type RequestHandler } from "express";

import { ghiThayDoi, todayIso } from "../../core/audit.js";
import { applyScope, requireAuth, requireQuyen } from "../../core/auth.js";
import { phamVi } from "../../core/config.js";
import { getDb } from "../../core/db.js";
import { ApiError, duLieuSai, khongCoQuyen, khongTimThay } from "../../core/errors.js";

const BUOI_HOP_LE = new Set(["Sáng", "Chiều"]);
const KET_QUA_HOP_LE = new Set(["Đạt yêu cầu", "Cần luyện tập tiếp"]);
const MUC_DO_HOP_LE = new Set(["Nhẹ", "Trung bình", "Nặng"]);

/** Scope Guard: ẩn toàn bộ API Giai đoạn 2 khi HTTT_PHAM_VI !== 'day-du'. */
const yeuCauDayDu: RequestHandler = (_req, _res, next) => {
  if (phamVi() !== "day-du") {
    return next(new ApiError(404, "KHONG_TIM_THAY", "Chức năng chỉ bật khi HTTT_PHAM_VI=day-du"));
  }
  next();
};

/** Kiểm tra người dùng có ít nhất 1 quyền trong danh sách. */
function coItNhatMotQuyen(...maQuyen: string[]): RequestHandler {
  return (req, _res, next) => {
    const nd = req.nd;
    if (!nd) return next(new ApiError(401, "HET_PHIEN", "Chưa đăng nhập"));
    if (maQuyen.some((q) => nd.quyen.has(q))) return next();
    return next(khongCoQuyen());
  };
}

export function m06TrainingRouter(): Router {
  const r = Router();
  r.use("/luyen-tap", yeuCauDayDu);

  /**
   * Danh mục phục vụ MC-7 (đại đội trong phạm vi, bãi tập, cán bộ hướng dẫn, lỗi động tác)
   * và danh sách gợi ý học viên ưu tiên theo công thức QD3:
   *   DiemUuTien = 3 * (KhongDat) + 2 * (LoiLap) + 1 * (SoDongTacDiemDuoi5).
   */
  r.get(
    "/luyen-tap/danh-muc",
    requireAuth,
    coItNhatMotQuyen("LUYENTAP.XEM", "LUYENTAP.DANGKY", "LUYENTAP.NHANXET"),
    (req, res, next) => {
      try {
        const db = getDb();
        const scopeDV = applyScope(req.nd!, { maDV: "d.MaDV" });
        const donVi = db
          .prepare(`SELECT d.MaDV, d.TenDV FROM DONVI d WHERE d.CapDV = 'Đại đội' AND (${scopeDV.where}) ORDER BY d.MaDV`)
          .all(...scopeDV.params) as Array<{ MaDV: string; TenDV: string }>;

        const baiKiemTra = db
          .prepare("SELECT MaBai, TenBai, DiaDiem FROM BAIKIEMTRA ORDER BY MaBai")
          .all() as Array<{ MaBai: string; TenBai: string; DiaDiem: string }>;

        const canBoHuongDan = db
          .prepare(
            `SELECT DISTINCT cb.MaCB, cb.HoDem || ' ' || cb.Ten AS HoTen, cb.ChucVu
               FROM CANBO cb
               JOIN NGUOIDUNG nd ON nd.MaCB = cb.MaCB
               JOIN NGUOIDUNG_VAITRO nv ON nv.MaND = nd.MaND
              WHERE nv.MaVT = 'VT02' AND nd.TrangThai = 'Hoạt động'
              ORDER BY cb.MaCB`,
          )
          .all() as Array<{ MaCB: string; HoTen: string; ChucVu: string }>;

        const loiDongTac = db
          .prepare(
            `SELECT l.MaLoi, l.MaDT, dt.TenDT, l.TenLoi
               FROM LOIDONGTAC l
               JOIN DONGTAC dt ON dt.MaDT = l.MaDT
              ORDER BY dt.ThuTu, l.MaLoi`,
          )
          .all() as Array<{ MaLoi: string; MaDT: string; TenDT: string; TenLoi: string }>;

        // Công thức QD3: 3*(Không đạt) + 2*(Lỗi lặp) + 1*(Số mục dưới 50% điểm tối đa)
        const scopeHV = applyScope(req.nd!, { maDV: "h.MaDV", maHV: "h.MaHV" });
        const goiYRows = db
          .prepare(
            `SELECT
               h.MaHV,
               h.HoDem || ' ' || h.Ten AS HoTen,
               h.MaDV,
               d.MaDVCapTren AS DaiDoi,
               COALESCE((SELECT COUNT(*) FROM KETQUA k WHERE k.MaHV = h.MaHV AND (k.MaXL = 'XL04' OR k.DiemTB < 5)), 0) AS KhongDat,
               COALESCE((
                 SELECT COUNT(*) FROM (
                   SELECT ct.MaLoi
                     FROM CT_PHIEUCHAM ct
                     JOIN PHIEUCHAM pc ON pc.SoPhieu = ct.SoPhieu
                    WHERE pc.MaHV = h.MaHV AND ct.MaLoi IS NOT NULL
                    GROUP BY ct.MaLoi
                   HAVING COUNT(*) >= 1
                 )
               ), 0) AS LoiLap,
               COALESCE((
                 SELECT COUNT(*)
                   FROM CT_PHIEUCHAM ct
                   JOIN PHIEUCHAM pc ON pc.SoPhieu = ct.SoPhieu
                   JOIN DONGTAC dt ON dt.MaDT = ct.MaDT
                  WHERE pc.MaHV = h.MaHV AND ct.Diem < (dt.DiemToiDa * 0.5)
               ), 0) AS DiemDuoi5
             FROM HOCVIEN h
             JOIN DONVI d ON d.MaDV = h.MaDV
             WHERE (${scopeHV.where})
             ORDER BY (3 * KhongDat + 2 * LoiLap + 1 * DiemDuoi5) DESC, h.MaHV ASC
             LIMIT 30`,
          )
          .all(...scopeHV.params) as Array<{
          MaHV: string;
          HoTen: string;
          MaDV: string;
          DaiDoi: string | null;
          KhongDat: number;
          LoiLap: number;
          DiemDuoi5: number;
        }>;

        res.json({
          donVi: donVi.map((d) => ({ maDV: d.MaDV, tenDV: d.TenDV })),
          baiKiemTra: baiKiemTra.map((b) => ({ maBai: b.MaBai, tenBai: b.TenBai, diaDiem: b.DiaDiem })),
          canBoHuongDan: canBoHuongDan.map((c) => ({ maCB: c.MaCB, hoTen: c.HoTen, chucVu: c.ChucVu })),
          loiDongTac: loiDongTac.map((l) => ({ maLoi: l.MaLoi, maDT: l.MaDT, tenDT: l.TenDT, tenLoi: l.TenLoi })),
          goiYUuTien: goiYRows.map((g) => ({
            maHV: g.MaHV,
            hoTen: g.HoTen,
            maDV: g.MaDV,
            daiDoi: g.DaiDoi,
            khongDat: g.KhongDat,
            loiLap: g.LoiLap,
            diemDuoi5: g.DiemDuoi5,
            diemUuTien: 3 * g.KhongDat + 2 * g.LoiLap + g.DiemDuoi5,
          })),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /** Danh sách phiếu đăng ký luyện tập (MB06), lọc theo phạm vi đơn vị. */
  r.get(
    "/luyen-tap/dang-ky",
    requireAuth,
    coItNhatMotQuyen("LUYENTAP.XEM", "LUYENTAP.DANGKY", "LUYENTAP.NHANXET"),
    (req, res, next) => {
      try {
        const db = getDb();
        const scope = applyScope(req.nd!, { maDV: "p.MaDV" });
        const rows = db
          .prepare(
            `SELECT p.SoPDK, p.MaDV, d.TenDV, p.NgayLap, p.NgayTap, p.Buoi, p.MaBai, b.TenBai,
                    p.MaCBHuongDan, cb.HoDem || ' ' || cb.Ten AS TenCBHuongDan
               FROM PHIEUDANGKY p
               JOIN DONVI d ON d.MaDV = p.MaDV
               JOIN BAIKIEMTRA b ON b.MaBai = p.MaBai
               JOIN CANBO cb ON cb.MaCB = p.MaCBHuongDan
              WHERE (${scope.where})
              ORDER BY p.NgayTap DESC, p.SoPDK DESC`,
          )
          .all(...scope.params) as Array<{
          SoPDK: string;
          MaDV: string;
          TenDV: string;
          NgayLap: string;
          NgayTap: string;
          Buoi: string;
          MaBai: string;
          TenBai: string;
          MaCBHuongDan: string;
          TenCBHuongDan: string;
        }>;

        const stmtCT = db.prepare(
          `SELECT ct.MaHV, h.HoDem || ' ' || h.Ten AS HoTen, h.MaDV, ct.GhiChu
             FROM CT_PHIEUDANGKY ct
             JOIN HOCVIEN h ON h.MaHV = ct.MaHV
            WHERE ct.SoPDK = ?
            ORDER BY ct.MaHV`,
        );

        res.json({
          phieuDangKy: rows.map((p) => {
            const ct = stmtCT.all(p.SoPDK) as Array<{ MaHV: string; HoTen: string; MaDV: string; GhiChu: string | null }>;
            return {
              soPDK: p.SoPDK,
              maDV: p.MaDV,
              tenDV: p.TenDV,
              ngayLap: p.NgayLap,
              ngayTap: p.NgayTap,
              buoi: p.Buoi,
              maBai: p.MaBai,
              tenBai: p.TenBai,
              maCBHuongDan: p.MaCBHuongDan,
              tenCBHuongDan: p.TenCBHuongDan,
              hocVien: ct.map((c) => ({ maHV: c.MaHV, hoTen: c.HoTen, maDV: c.MaDV, ghiChu: c.GhiChu ?? "" })),
            };
          }),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /** Lập phiếu đăng ký luyện tập (MB06). */
  r.post("/luyen-tap/dang-ky", requireAuth, requireQuyen("LUYENTAP.DANGKY"), (req, res, next) => {
    try {
      const db = getDb();
      const body = (req.body ?? {}) as {
        maDV?: string;
        ngayTap?: string;
        buoi?: string;
        maBai?: string;
        maCBHuongDan?: string;
        hocVien?: Array<{ maHV?: string; ghiChu?: string }>;
      };

      const maDV = body.maDV?.trim() ?? "";
      const ngayTap = body.ngayTap?.trim() ?? "";
      const buoi = body.buoi?.trim() ?? "";
      const maBai = body.maBai?.trim() ?? "";
      const maCBHuongDan = body.maCBHuongDan?.trim() ?? "";
      const ngayLap = todayIso();

      if (!maDV || !ngayTap || !BUOI_HOP_LE.has(buoi) || !maBai || !maCBHuongDan) {
        throw duLieuSai("Thiếu thông tin bắt buộc của phiếu đăng ký luyện tập (đơn vị, ngày tập, buổi, bãi, cán bộ hướng dẫn)");
      }
      if (ngayTap < ngayLap) {
        throw duLieuSai("Ngày tập không được nhỏ hơn ngày lập phiếu");
      }
      if (req.nd!.dsDonVi && !req.nd!.dsDonVi.includes(maDV)) {
        throw khongCoQuyen();
      }
      if (!Array.isArray(body.hocVien) || body.hocVien.length === 0) {
        throw duLieuSai("Cần chọn ít nhất 1 học viên tham gia buổi luyện tập");
      }

      const dv = db.prepare("SELECT MaDV FROM DONVI WHERE MaDV = ?").get(maDV);
      if (!dv) throw khongTimThay("đơn vị");
      const bai = db.prepare("SELECT MaBai FROM BAIKIEMTRA WHERE MaBai = ?").get(maBai);
      if (!bai) throw khongTimThay("bãi kiểm tra");
      const cb = db.prepare("SELECT MaCB FROM CANBO WHERE MaCB = ?").get(maCBHuongDan);
      if (!cb) throw khongTimThay("cán bộ hướng dẫn");

      const hvHopLe = new Set(
        (
          db
            .prepare(
              `SELECT h.MaHV FROM HOCVIEN h JOIN DONVI d ON d.MaDV = h.MaDV
                WHERE d.MaDV = ? OR d.MaDVCapTren = ?`,
            )
            .all(maDV, maDV) as Array<{ MaHV: string }>
        ).map((x) => x.MaHV),
      );

      const daThay = new Set<string>();
      const dsHV: Array<{ maHV: string; ghiChu: string | null }> = [];
      for (const h of body.hocVien) {
        const maHV = h.maHV?.trim() ?? "";
        if (!maHV || !hvHopLe.has(maHV)) {
          throw duLieuSai(`Học viên ${maHV || "(trống)"} không thuộc đơn vị ${maDV}`);
        }
        if (daThay.has(maHV)) continue;
        daThay.add(maHV);
        dsHV.push({ maHV, ghiChu: h.ghiChu?.trim() || null });
      }

      const countNow = (db.prepare("SELECT COUNT(*) AS n FROM PHIEUDANGKY").get() as { n: number }).n;
      const soPDK = `PDK${ngayLap.replace(/-/g, "").slice(2)}-${String(countNow + 1).padStart(4, "0")}`;

      db.transaction(() => {
        db.prepare(
          "INSERT INTO PHIEUDANGKY (SoPDK, MaDV, NgayLap, NgayTap, Buoi, MaBai, MaCBHuongDan) VALUES (?,?,?,?,?,?,?)",
        ).run(soPDK, maDV, ngayLap, ngayTap, buoi, maBai, maCBHuongDan);

        const insCT = db.prepare("INSERT INTO CT_PHIEUDANGKY (SoPDK, MaHV, GhiChu) VALUES (?,?,?)");
        for (const h of dsHV) {
          insCT.run(soPDK, h.maHV, h.ghiChu);
        }
        ghiThayDoi(db, "PHIEUDANGKY", soPDK, "SoHocVien", null, dsHV.length, req.nd!.maND, `Lập MB06 ${maDV}`);
      })();

      res.status(201).json({ soPDK, maDV, ngayLap, ngayTap, buoi, maBai, maCBHuongDan, soHocVien: dsHV.length });
    } catch (err) {
      next(err);
    }
  });

  /** Danh sách phiếu nhận xét lỗi động tác (MB07). */
  r.get(
    "/luyen-tap/nhan-xet",
    requireAuth,
    coItNhatMotQuyen("LUYENTAP.XEM", "LUYENTAP.NHANXET"),
    (req, res, next) => {
      try {
        const db = getDb();
        const scope = applyScope(req.nd!, { maDV: "pdk.MaDV", maHV: "pnx.MaHV" });
        const rows = db
          .prepare(
            `SELECT pnx.SoPNX, pnx.SoPDK, pnx.MaHV, h.HoDem || ' ' || h.Ten AS HoTenHV,
                    pnx.MaCB, cb.HoDem || ' ' || cb.Ten AS TenCB, pnx.NgayLap, pnx.KetQuaSauBuoi,
                    pdk.NgayTap, pdk.Buoi, pdk.MaDV
               FROM PHIEUNHANXET pnx
               JOIN PHIEUDANGKY pdk ON pdk.SoPDK = pnx.SoPDK
               JOIN HOCVIEN h ON h.MaHV = pnx.MaHV
               JOIN CANBO cb ON cb.MaCB = pnx.MaCB
              WHERE (${scope.where})
              ORDER BY pnx.NgayLap DESC, pnx.SoPNX DESC`,
          )
          .all(...scope.params) as Array<{
          SoPNX: string;
          SoPDK: string;
          MaHV: string;
          HoTenHV: string;
          MaCB: string;
          TenCB: string;
          NgayLap: string;
          KetQuaSauBuoi: string;
          NgayTap: string;
          Buoi: string;
          MaDV: string;
        }>;

        const stmtCT = db.prepare(
          `SELECT ct.MaLoi, l.TenLoi, dt.TenDT, ct.MucDo, ct.HuongKhacPhuc, ct.MoTaThem
             FROM CT_PHIEUNHANXET ct
             JOIN LOIDONGTAC l ON l.MaLoi = ct.MaLoi
             JOIN DONGTAC dt ON dt.MaDT = l.MaDT
            WHERE ct.SoPNX = ?
            ORDER BY dt.ThuTu, ct.MaLoi`,
        );

        res.json({
          phieuNhanXet: rows.map((r) => {
            const cts = stmtCT.all(r.SoPNX) as Array<{
              MaLoi: string;
              TenLoi: string;
              TenDT: string;
              MucDo: string;
              HuongKhacPhuc: string;
              MoTaThem: string | null;
            }>;
            return {
              soPNX: r.SoPNX,
              soPDK: r.SoPDK,
              maHV: r.MaHV,
              hoTenHV: r.HoTenHV,
              maCB: r.MaCB,
              tenCB: r.TenCB,
              ngayLap: r.NgayLap,
              ngayTap: r.NgayTap,
              buoi: r.Buoi,
              maDV: r.MaDV,
              ketQuaSauBuoi: r.KetQuaSauBuoi,
              chiTiet: cts.map((c) => ({
                maLoi: c.MaLoi,
                tenLoi: c.TenLoi,
                tenDT: c.TenDT,
                mucDo: c.MucDo,
                huongKhacPhuc: c.HuongKhacPhuc,
                moTaThem: c.MoTaThem ?? "",
              })),
            };
          }),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  /** Lập phiếu nhận xét lỗi động tác sau buổi luyện tập (MB07 — Khoa QSC). */
  r.post("/luyen-tap/nhan-xet", requireAuth, requireQuyen("LUYENTAP.NHANXET"), (req, res, next) => {
    try {
      const db = getDb();
      const body = (req.body ?? {}) as {
        soPDK?: string;
        maHV?: string;
        ketQuaSauBuoi?: string;
        chiTiet?: Array<{ maLoi?: string; mucDo?: string; huongKhacPhuc?: string; moTaThem?: string }>;
      };

      const soPDK = body.soPDK?.trim() ?? "";
      const maHV = body.maHV?.trim() ?? "";
      const ketQuaSauBuoi = body.ketQuaSauBuoi?.trim() ?? "";

      if (!soPDK || !maHV || !KET_QUA_HOP_LE.has(ketQuaSauBuoi)) {
        throw duLieuSai("Thiếu số phiếu đăng ký, mã học viên hoặc kết quả sau buổi tập không hợp lệ");
      }
      if (!Array.isArray(body.chiTiet) || body.chiTiet.length === 0) {
        throw duLieuSai("Phiếu nhận xét phải ghi ít nhất 1 lỗi động tác và hướng khắc phục");
      }

      const ctPdk = db
        .prepare("SELECT 1 FROM CT_PHIEUDANGKY WHERE SoPDK = ? AND MaHV = ?")
        .get(soPDK, maHV);
      if (!ctPdk) throw duLieuSai(`Học viên ${maHV} không có trong phiếu đăng ký ${soPDK}`);

      const maCB = req.nd!.maCB;
      if (!maCB) throw duLieuSai("Tài khoản không gắn mã cán bộ để lập phiếu nhận xét");

      const loiSet = new Set(
        (db.prepare("SELECT MaLoi FROM LOIDONGTAC").all() as Array<{ MaLoi: string }>).map((x) => x.MaLoi),
      );

      const seenLoi = new Set<string>();
      const dsCT: Array<{ maLoi: string; mucDo: string; huongKhacPhuc: string; moTaThem: string | null }> = [];
      for (const item of body.chiTiet) {
        const maLoi = item.maLoi?.trim() ?? "";
        const mucDo = item.mucDo?.trim() ?? "";
        const huong = item.huongKhacPhuc?.trim() ?? "";
        if (!maLoi || !loiSet.has(maLoi)) throw duLieuSai(`Mã lỗi không hợp lệ: ${maLoi}`);
        if (!MUC_DO_HOP_LE.has(mucDo)) throw duLieuSai(`Mức độ lỗi không hợp lệ: ${mucDo}`);
        if (!huong) throw duLieuSai(`Cần nhập hướng khắc phục cho lỗi ${maLoi}`);
        if (seenLoi.has(maLoi)) continue;
        seenLoi.add(maLoi);
        dsCT.push({ maLoi, mucDo, huongKhacPhuc: huong, moTaThem: item.moTaThem?.trim() || null });
      }

      const ngayLap = todayIso();
      const countNow = (db.prepare("SELECT COUNT(*) AS n FROM PHIEUNHANXET").get() as { n: number }).n;
      const soPNX = `PNX${ngayLap.replace(/-/g, "").slice(2)}-${String(countNow + 1).padStart(4, "0")}`;

      db.transaction(() => {
        db.prepare(
          "INSERT INTO PHIEUNHANXET (SoPNX, SoPDK, MaHV, MaCB, NgayLap, KetQuaSauBuoi) VALUES (?,?,?,?,?,?)",
        ).run(soPNX, soPDK, maHV, maCB, ngayLap, ketQuaSauBuoi);

        const insCT = db.prepare(
          "INSERT INTO CT_PHIEUNHANXET (SoPNX, MaLoi, MucDo, HuongKhacPhuc, MoTaThem) VALUES (?,?,?,?,?)",
        );
        for (const c of dsCT) {
          insCT.run(soPNX, c.maLoi, c.mucDo, c.huongKhacPhuc, c.moTaThem);
        }
        ghiThayDoi(db, "PHIEUNHANXET", soPNX, "KetQuaSauBuoi", null, ketQuaSauBuoi, req.nd!.maND, `Lập MB07 cho ${maHV}`);
      })();

      res.status(201).json({ soPNX, soPDK, maHV, maCB, ngayLap, ketQuaSauBuoi, soLoi: dsCT.length });
    } catch (err) {
      next(err);
    }
  });

  /** Học viên (VT01) xem phiếu nhận xét luyện tập MB07 của chính mình (MC-5 thẻ Luyện tập). */
  r.get("/luyen-tap/cua-toi", requireAuth, requireQuyen("LUYENTAP.XEM"), (req, res, next) => {
    try {
      const db = getDb();
      const maHV = req.nd!.maHV;
      if (!maHV) {
        res.json({ phieuNhanXet: [] });
        return;
      }

      const rows = db
        .prepare(
          `SELECT pnx.SoPNX, pnx.SoPDK, pnx.NgayLap, pnx.KetQuaSauBuoi,
                  cb.HoDem || ' ' || cb.Ten AS TenCB, pdk.NgayTap, pdk.Buoi, b.TenBai
             FROM PHIEUNHANXET pnx
             JOIN PHIEUDANGKY pdk ON pdk.SoPDK = pnx.SoPDK
             JOIN BAIKIEMTRA b ON b.MaBai = pdk.MaBai
             JOIN CANBO cb ON cb.MaCB = pnx.MaCB
            WHERE pnx.MaHV = ?
            ORDER BY pnx.NgayLap DESC, pnx.SoPNX DESC`,
        )
        .all(maHV) as Array<{
        SoPNX: string;
        SoPDK: string;
        NgayLap: string;
        KetQuaSauBuoi: string;
        TenCB: string;
        NgayTap: string;
        Buoi: string;
        TenBai: string;
      }>;

      const stmtCT = db.prepare(
        `SELECT ct.MaLoi, l.TenLoi, dt.TenDT, ct.MucDo, ct.HuongKhacPhuc, ct.MoTaThem
           FROM CT_PHIEUNHANXET ct
           JOIN LOIDONGTAC l ON l.MaLoi = ct.MaLoi
           JOIN DONGTAC dt ON dt.MaDT = l.MaDT
          WHERE ct.SoPNX = ?
          ORDER BY dt.ThuTu, ct.MaLoi`,
      );

      res.json({
        maHV,
        phieuNhanXet: rows.map((r) => {
          const cts = stmtCT.all(r.SoPNX) as Array<{
            MaLoi: string;
            TenLoi: string;
            TenDT: string;
            MucDo: string;
            HuongKhacPhuc: string;
            MoTaThem: string | null;
          }>;
          return {
            soPNX: r.SoPNX,
            soPDK: r.SoPDK,
            ngayLap: r.NgayLap,
            ngayTap: r.NgayTap,
            buoi: r.Buoi,
            tenBai: r.TenBai,
            tenCB: r.TenCB,
            ketQuaSauBuoi: r.KetQuaSauBuoi,
            chiTiet: cts.map((c) => ({
              maLoi: c.MaLoi,
              tenLoi: c.TenLoi,
              tenDT: c.TenDT,
              mucDo: c.MucDo,
              huongKhacPhuc: c.HuongKhacPhuc,
              moTaThem: c.MoTaThem ?? "",
            })),
          };
        }),
      });
    } catch (err) {
      next(err);
    }
  });

  return r;
}
