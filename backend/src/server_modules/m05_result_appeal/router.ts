/**
 * M05 Kết quả (PR-07: MC-4 MB03 & MC-5 Kết quả của tôi).
 * Mọi truy vấn đi qua applyScope (TH4).
 */
import { Router } from "express";

import { ghiThayDoi, ghiTruyCap, nowIso } from "../../core/audit.js";
import { mayTram, requireAuth, requireQuyen } from "../../core/auth.js";
import { phamVi } from "../../core/config.js";
import { getDb } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";
import { phucTraRouter } from "./phuc_tra.js";
import { bangKetQuaDot, danhSachKetQua, duyetKetQuaDot, tinhKetQuaDot } from "./service.js";

export function m05KetQua(): Router {
  const r = Router();
  r.use(phucTraRouter());

  /** Danh sách kết quả dạng mảng (kèm 7 cột điểm, soPhieu, maMC; lọc theo applyScope). */
  r.get("/ket-qua", requireAuth, requireQuyen("KETQUA.XEM"), (req, res, next) => {
    try {
      const soKH = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : null;
      const maDV = typeof req.query.maDV === "string" && req.query.maDV.trim() ? req.query.maDV.trim() : null;
      const q = typeof req.query.q === "string" && req.query.q.trim() ? req.query.q.trim() : null;
      res.json(danhSachKetQua(getDb(), req.nd!, { soKH, maDV, q }));
    } catch (e) {
      next(e);
    }
  });

  /** Dữ liệu đầy đủ cho màn MC-4 (dải trạng thái, danh sách đợt, đơn vị, 7 động tác, bảng kết quả). */
  r.get("/ket-qua/bang", requireAuth, requireQuyen("KETQUA.XEM"), (req, res, next) => {
    try {
      const soKH = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : null;
      const maDV = typeof req.query.maDV === "string" && req.query.maDV.trim() ? req.query.maDV.trim() : null;
      const q = typeof req.query.q === "string" && req.query.q.trim() ? req.query.q.trim() : null;
      res.json(bangKetQuaDot(getDb(), req.nd!, { soKH, maDV, q }));
    } catch (e) {
      next(e);
    }
  });

  /** MC-5 Kết quả của tôi: mã học viên lấy từ phiên, không nhận từ tham số. */
  r.get("/ket-qua/cua-toi", requireAuth, requireQuyen("KETQUA.XEM"), (req, res, next) => {
    const nd = req.nd!;
    if (!nd.maHV) return next(new ApiError(403, "KHONG_CO_QUYEN", "Chỉ tài khoản học viên có trang này"));
    const db = getDb();
    const dsDot = db
      .prepare(
        `SELECT kq.SoKH AS soKH, kh.NamHoc AS namHoc, kh.DotKT AS dotKT FROM KETQUA kq JOIN KEHOACH kh ON kh.SoKH = kq.SoKH
          WHERE kq.MaHV = ? AND kq.TrangThaiDuyet = 'Đã duyệt' ORDER BY kh.TuNgay DESC`,
      )
      .all(nd.maHV) as Array<{ soKH: string; namHoc: string; dotKT: number }>;
    const soKH = typeof req.query.soKH === "string" ? req.query.soKH : dsDot[0]?.soKH;
    const hv = db
      .prepare("SELECT hv.MaHV AS maHV, hv.HoDem || ' ' || hv.Ten AS hoTen, d.TenDV AS donVi FROM HOCVIEN hv JOIN DONVI d ON d.MaDV = hv.MaDV WHERE hv.MaHV = ?")
      .get(nd.maHV);
    if (!soKH || !dsDot.some((d) => d.soKH === soKH)) {
      res.json({ hocVien: hv, dsDot, ketQua: null });
      return;
    }
    // Chỉ kết quả đã duyệt mới hiện cho học viên.
    const ketQua = db
      .prepare(
        `SELECT kq.SoKH AS soKH, kq.DiemTB AS diemTB, xl.TenXL AS xepLoai, kq.PhaiKTLai AS phaiKTLai, kq.NgayDuyet AS ngayDuyet,
                pc.MaBan AS maBan, pc.NgayCham AS ngayCham, pc.SoPhieu AS soPhieu, pc.MaDe AS maDe,
                COALESCE((SELECT TenDe FROM DONGTAC WHERE MaDe = pc.MaDe LIMIT 1), pc.MaDe) AS tenDe
           FROM KETQUA kq JOIN XEPLOAI xl ON xl.MaXL = kq.MaXL
           LEFT JOIN PHIEUCHAM pc ON pc.SoKH = kq.SoKH AND pc.MaHV = kq.MaHV AND pc.TrangThai = 'Đã xác nhận'
          WHERE kq.SoKH = ? AND kq.MaHV = ? ORDER BY pc.LanKT DESC LIMIT 1`,
      )
      .get(soKH, nd.maHV) as { soPhieu: string | null; maDe: string | null } & Record<string, unknown>;
    const dongTac = ketQua?.maDe
      ? db
          .prepare(
            `SELECT dt.MaDT AS maDT, dt.ThuTu AS thuTu, dt.Phan AS phan, dt.CauHoi AS cauHoi,
                    dt.TenDT AS tenDT, dt.DiemToiDa AS diemToiDa, ct.Diem AS diem, l.TenLoi AS loiChinh
               FROM DONGTAC dt LEFT JOIN CT_PHIEUCHAM ct ON ct.MaDT = dt.MaDT AND ct.SoPhieu = ?
               LEFT JOIN LOIDONGTAC l ON l.MaLoi = ct.MaLoi
              WHERE dt.MaDe = ?
              ORDER BY dt.ThuTu`,
          )
          .all(ketQua.soPhieu, ketQua.maDe)
      : ketQua?.soPhieu
        ? db
            .prepare(
              `SELECT dt.MaDT AS maDT, dt.ThuTu AS thuTu, dt.Phan AS phan, dt.CauHoi AS cauHoi,
                      dt.TenDT AS tenDT, dt.DiemToiDa AS diemToiDa, ct.Diem AS diem, l.TenLoi AS loiChinh
                 FROM CT_PHIEUCHAM ct
                 JOIN DONGTAC dt ON dt.MaDT = ct.MaDT
                 LEFT JOIN LOIDONGTAC l ON l.MaLoi = ct.MaLoi
                WHERE ct.SoPhieu = ?
                ORDER BY dt.ThuTu`,
            )
            .all(ketQua.soPhieu)
        : [];
    const kyNhanRow = db
      .prepare(
        `SELECT ThoiDiem FROM NHATKY_TRUYCAP
          WHERE MaND = ? AND HanhDong = ? AND KetQua = 'Thành công'
          ORDER BY MaNK DESC LIMIT 1`,
      )
      .get(nd.maND, `KY_NHAN_KQ_${soKH}`) as { ThoiDiem: string } | undefined;

    const phucTra =
      phamVi() === "day-du"
        ? db
            .prepare(
              `SELECT d.SoDon AS soDon, d.NgayNop AS ngayNop, d.TrangThai AS trangThai, d.LyDoKhongXet AS lyDoKhongXet,
                      ptl.SoPTL AS soPTL, ptl.NgayLap AS ngayLapPTL, ptl.KetLuan AS ketLuan
                 FROM DONPHUCTRA d
                 LEFT JOIN PHIEUTRALOI ptl ON ptl.SoDon = d.SoDon
                WHERE d.SoKH = ? AND d.MaHV = ?
                ORDER BY d.NgayNop DESC, d.SoDon DESC`,
            )
            .all(soKH, nd.maHV)
        : [];

    const { soPhieu: _bo, ...kq } = ketQua;
    res.json({
      hocVien: hv,
      dsDot,
      ketQua: {
        ...kq,
        dongTac,
        daKyNhan: !!kyNhanRow,
        thoiDiemKyNhan: kyNhanRow?.ThoiDiem ?? null,
        phucTra,
      },
    });
  });

  /** MC-5: Học viên xác nhận ký nhận kết quả kiểm tra đã duyệt. */
  r.post("/ket-qua/cua-toi/ky-nhan", requireAuth, requireQuyen("KETQUA.XEM"), (req, res, next) => {
    try {
      const nd = req.nd!;
      if (!nd.maHV) throw new ApiError(403, "KHONG_CO_QUYEN", "Chỉ tài khoản học viên được ký nhận kết quả");
      const soKH = typeof req.body?.soKH === "string" ? req.body.soKH.trim() : "";
      if (!soKH) throw duLieuSai("Thiếu số kế hoạch đợt kiểm tra");

      const db = getDb();
      const kq = db
        .prepare("SELECT TrangThaiDuyet FROM KETQUA WHERE SoKH = ? AND MaHV = ?")
        .get(soKH, nd.maHV) as { TrangThaiDuyet: string } | undefined;
      if (!kq || kq.TrangThaiDuyet !== "Đã duyệt") {
        throw khongTimThay("kết quả đã duyệt của học viên trong đợt này");
      }

      const hanhDong = `KY_NHAN_KQ_${soKH}`;
      const daCo = db
        .prepare("SELECT ThoiDiem FROM NHATKY_TRUYCAP WHERE MaND = ? AND HanhDong = ? AND KetQua = 'Thành công' ORDER BY MaNK DESC LIMIT 1")
        .get(nd.maND, hanhDong) as { ThoiDiem: string } | undefined;
      if (daCo) {
        res.json({ ok: true, daKyNhan: true, thoiDiemKyNhan: daCo.ThoiDiem });
        return;
      }

      const thoiDiem = nowIso();
      db.transaction(() => {
        ghiTruyCap(db, nd.maND, mayTram(req), hanhDong, "Thành công");
        ghiThayDoi(db, "KETQUA", `${soKH}:${nd.maHV}`, "KyNhan", "Chưa ký", "Đã ký nhận", nd.maND, "Học viên ký nhận kết quả");
      })();

      res.json({ ok: true, daKyNhan: true, thoiDiemKyNhan: thoiDiem });
    } catch (e) {
      next(e);
    }
  });

  r.post("/ket-qua/tinh", requireAuth, requireQuyen("KETQUA.TINH"), (req, res, next) => {
    try {
      const soKH = typeof req.body?.soKH === "string" ? req.body.soKH : "";
      res.json(tinhKetQuaDot(getDb(), req.nd!, soKH));
    } catch (e) {
      next(e);
    }
  });

  r.post("/ket-qua/duyet", requireAuth, requireQuyen("KETQUA.DUYET"), (req, res, next) => {
    try {
      const soKH = typeof req.body?.soKH === "string" ? req.body.soKH : "";
      res.json(duyetKetQuaDot(getDb(), req.nd!, soKH));
    } catch (e) {
      next(e);
    }
  });

  return r;
}
