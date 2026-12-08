/**
 * M05 Kết quả: MC-4 (tính ĐTB, xếp loại, duyệt, xem phiếu gốc, in MB03) và MC-5 Kết quả của tôi.
 * Mọi truy vấn đọc theo applyScope.
 */
import { Router } from "express";

import { todayIso } from "../../core/audit.js";
import { requireAuth, requireQuyen } from "../../core/auth.js";
import { getDb } from "../../core/db.js";
import { phamVi } from "../../core/config.js";
import { ApiError } from "../../core/errors.js";
import { inMB03 } from "./in_mb03.js";
import { diemHieuLuc } from "./phuc_tra.js";
import { danhSach, duyetKetQua, phieuGoc, tinhKetQua, tomTat } from "./service.js";

const chuoi = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);

export function m05KetQua(): Router {
  const r = Router();

  /** Danh sách kết quả (mảng): lọc soKH, maDV (gồm lớp con), q (mã hoặc tên); kèm 7 điểm. */
  r.get("/ket-qua", requireAuth, requireQuyen("KETQUA.XEM"), (req, res) => {
    res.json(danhSach(getDb(), req.nd!, { soKH: chuoi(req.query.soKH), maDV: chuoi(req.query.maDV), q: chuoi(req.query.q) }));
  });

  /** Dải trạng thái MC-4 và bước của nút chính (tinh → duyet → in). */
  r.get("/ket-qua/tom-tat", requireAuth, requireQuyen("KETQUA.XEM"), (req, res) => {
    res.json(tomTat(getDb(), req.nd!, chuoi(req.query.soKH)));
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
                pc.MaBan AS maBan, pc.NgayCham AS ngayCham, pc.SoPhieu AS soPhieu
           FROM KETQUA kq JOIN XEPLOAI xl ON xl.MaXL = kq.MaXL
           LEFT JOIN PHIEUCHAM pc ON pc.SoKH = kq.SoKH AND pc.MaHV = kq.MaHV AND pc.TrangThai = 'Đã xác nhận'
          WHERE kq.SoKH = ? AND kq.MaHV = ? ORDER BY pc.LanKT DESC LIMIT 1`,
      )
      .get(soKH, nd.maHV) as { soPhieu: string | null } & Record<string, unknown>;
    const dongTac = db
      .prepare(
        `SELECT dt.MaDT AS maDT, dt.ThuTu AS thuTu, dt.TenDT AS tenDT, dt.DiemToiDa AS diemToiDa, ct.Diem AS diem, l.TenLoi AS loiChinh
           FROM DONGTAC dt LEFT JOIN CT_PHIEUCHAM ct ON ct.MaDT = dt.MaDT AND ct.SoPhieu = ?
           LEFT JOIN LOIDONGTAC l ON l.MaLoi = ct.MaLoi ORDER BY dt.ThuTu`,
      )
      .all(ketQua.soPhieu) as Array<{ maDT: string; diem: number | null } & Record<string, unknown>>;
    const { soPhieu: _bo, ...kq } = ketQua;
    if (phamVi() !== "day-du") {
      res.json({ hocVien: hv, dsDot, ketQua: { ...kq, dongTac: dongTac.map(({ maDT: _m, ...d }) => d) } });
      return;
    }
    // Bật day-du (PR-10): điểm sau phúc tra, trạng thái phúc tra từng động tác, hạn nộp đơn.
    const hieuLuc = diemHieuLuc(db, soKH, nd.maHV);
    const don = new Map(
      (db
        .prepare(
          `SELECT ct.MaDT, d.TrangThai, ptl.KetLuan FROM CT_DONPHUCTRA ct JOIN DONPHUCTRA d ON d.SoDon = ct.SoDon
             LEFT JOIN PHIEUTRALOI ptl ON ptl.SoDon = d.SoDon
            WHERE d.SoKH = ? AND d.MaHV = ? AND d.TrangThai IN ('Chờ phúc tra', 'Đã xử lý')`,
        )
        .all(soKH, nd.maHV) as Array<{ MaDT: string; TrangThai: string; KetLuan: string | null }>).map((r) => [r.MaDT, r]),
    );
    const han = (db.prepare("SELECT HanPhucTra FROM KEHOACH WHERE SoKH = ?").get(soKH) as { HanPhucTra: string }).HanPhucTra;
    const conHan = todayIso() <= han;
    res.json({
      hocVien: hv,
      dsDot,
      phucTra: { hanPhucTra: han, conHan },
      ketQua: {
        ...kq,
        dongTac: dongTac.map((d) => {
          const x = don.get(d.maDT);
          const moi = hieuLuc.get(d.maDT);
          return {
            ...d,
            diemSauPhucTra: moi !== undefined && moi !== d.diem ? moi : null,
            phucTra: x ? (x.TrangThai === "Đã xử lý" ? (x.KetLuan ?? "Đã xử lý") : "Chờ phúc tra") : null,
            coTheDeNghi: conHan && !x && d.diem !== null,
          };
        }),
      },
    });
  });

  r.post("/ket-qua/tinh", requireAuth, requireQuyen("KETQUA.TINH"), (req, res) => {
    res.json(tinhKetQua(getDb(), req.nd!, chuoi(req.body?.soKH) ?? ""));
  });

  r.post("/ket-qua/duyet", requireAuth, requireQuyen("KETQUA.TINH"), (req, res) => {
    res.json(duyetKetQua(getDb(), req.nd!, chuoi(req.body?.soKH) ?? ""));
  });

  r.get("/ket-qua/:soKH/in", requireAuth, requireQuyen("KETQUA.IN"), (req, res) => {
    const soKH = String(req.params.soKH);
    res.type("html").send(inMB03(getDb(), req.nd!, soKH, chuoi(req.query.maDV)));
  });

  r.get("/ket-qua/:soKH/:maHV/phieu", requireAuth, requireQuyen("KETQUA.XEM"), (req, res) => {
    res.json(phieuGoc(getDb(), req.nd!, String(req.params.soKH), String(req.params.maHV)));
  });

  return r;
}
