/**
 * PR-10: Phúc tra kết quả theo bảng quyết định R1–R4 (ẩn khi HTTT_PHAM_VI=thu-nghiem).
 * - R1: NgayNop <= KEHOACH.HanPhucTra
 * - R2: Học viên đã có KETQUA 'Đã duyệt' trong đợt
 * - R3: Các động tác đề nghị đều có điểm trong phiếu chấm chính thức (LanKT=1, Đã xác nhận)
 * - R4: Các động tác chưa từng được nộp đơn phúc tra hợp lệ trong đợt
 * - Vi phạm R1–R4 -> lưu DONPHUCTRA 'Không xem xét' + tự sinh PHIEUTRALOI 'Không xem xét'.
 * - Chấm lại (MB05): nếu 'Điều chỉnh' -> cập nhật PHIEUTRALOI trước rồi cập nhật KETQUA (hợp lệ qua trigger TH1) + MaKiemTra.
 */
import { Router, type RequestHandler } from "express";

import { ghiThayDoi, nowIso, todayIso } from "../../core/audit.js";
import { requireAuth } from "../../core/auth.js";
import { phamVi } from "../../core/config.js";
import { maKiemTraKetQua } from "../../core/crypto.js";
import type { Db } from "../../core/db.js";
import { getDb } from "../../core/db.js";
import { ApiError, duLieuSai, khongCoQuyen, khongTimThay } from "../../core/errors.js";

export const requireDayDu: RequestHandler = (_req, _res, next) => {
  if (phamVi() !== "day-du") {
    return next(new ApiError(404, "KHONG_TIM_THAY", "Chức năng chỉ bật khi HTTT_PHAM_VI=day-du"));
  }
  next();
};

function sinhMa(db: Db, bang: string, cot: string, tienTo: string): string {
  const row = db
    .prepare(`SELECT ${cot} AS ma FROM ${bang} WHERE ${cot} LIKE ? ORDER BY LENGTH(${cot}) DESC, ${cot} DESC LIMIT 1`)
    .get(`${tienTo}%`) as { ma: string } | undefined;
  const so = row ? Number(row.ma.slice(tienTo.length)) + 1 : 1;
  return `${tienTo}${String(Number.isFinite(so) ? so : Date.now()).padStart(4, "0")}`;
}

function timXepLoai(db: Db, diemTB: number): string {
  const ds = db
    .prepare("SELECT MaXL, DiemTu, DiemDen FROM XEPLOAI ORDER BY DiemTu DESC")
    .all() as Array<{ MaXL: string; DiemTu: number; DiemDen: number }>;
  for (const xl of ds) {
    if (diemTB >= xl.DiemTu && (diemTB < xl.DiemDen || (xl.DiemDen >= 10 && diemTB <= xl.DiemDen))) {
      return xl.MaXL;
    }
  }
  return ds[ds.length - 1]?.MaXL ?? "XL04";
}

export function phucTraRouter(): Router {
  const r = Router();

  /** Danh sách đơn phúc tra: VT01 chỉ thấy đơn của mình; PHUCTRA.XET / PHUCTRA.CHAMLAI thấy toàn bộ. */
  r.get("/phuc-tra", requireDayDu, requireAuth, (req, res, next) => {
    try {
      const nd = req.nd!;
      // Trợ lý (XET) và cấp xem (XEM) thấy toàn bộ; giám khảo (CHAMLAI) chỉ thấy đơn được giao cho mình; học viên thấy đơn của mình.
      const duocXemAll = nd.quyen.has("PHUCTRA.XET") || nd.quyen.has("PHUCTRA.XEM");
      const laGKPhucTra = !duocXemAll && nd.quyen.has("PHUCTRA.CHAMLAI") && !!nd.maCB;
      const laHV = nd.maVT === "VT01" && !!nd.maHV;
      if (!duocXemAll && !laGKPhucTra && !laHV) throw khongCoQuyen();

      const db = getDb();
      const soKH = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : null;
      const trangThai = typeof req.query.trangThai === "string" && req.query.trangThai.trim() ? req.query.trangThai.trim() : null;

      const where: string[] = ["1=1"];
      const params: unknown[] = [];
      if (laHV) {
        where.push("d.MaHV = ?");
        params.push(nd.maHV);
      }
      if (laGKPhucTra) {
        where.push("ptl.MaCBPhucTra = ?");
        params.push(nd.maCB);
      }
      if (soKH) {
        where.push("d.SoKH = ?");
        params.push(soKH);
      }
      if (trangThai) {
        where.push("d.TrangThai = ?");
        params.push(trangThai);
      }

      const dons = db
        .prepare(
          `SELECT d.SoDon, d.SoKH, d.MaHV, hv.HoDem || ' ' || hv.Ten AS HoTenHV, hv.MaDV, dv.TenDV,
                  d.NgayNop, d.XacNhanDonVi, d.TrangThai, d.LyDoKhongXet,
                  pc.SoPhieu, pc.MaCB AS MaCBLan1, cb1.HoDem || ' ' || cb1.Ten AS TenCBLan1,
                  mc.MaMC,
                  ptl.SoPTL, ptl.NgayLap AS NgayLapPTL, ptl.MaCBPhucTra, cb2.HoDem || ' ' || cb2.Ten AS TenCBPhucTra, ptl.KetLuan
             FROM DONPHUCTRA d
             JOIN HOCVIEN hv ON hv.MaHV = d.MaHV
             JOIN DONVI dv ON dv.MaDV = hv.MaDV
             LEFT JOIN PHIEUCHAM pc ON pc.SoKH = d.SoKH AND pc.MaHV = d.MaHV AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận'
             LEFT JOIN MINHCHUNG mc ON mc.SoPhieu = pc.SoPhieu
             LEFT JOIN CANBO cb1 ON cb1.MaCB = pc.MaCB
             LEFT JOIN PHIEUTRALOI ptl ON ptl.SoDon = d.SoDon
             LEFT JOIN CANBO cb2 ON cb2.MaCB = ptl.MaCBPhucTra
            WHERE ${where.join(" AND ")}
            ORDER BY d.NgayNop DESC, d.SoDon DESC`,
        )
        .all(...params) as Array<{
        SoDon: string;
        SoKH: string;
        MaHV: string;
        HoTenHV: string;
        MaDV: string;
        TenDV: string;
        NgayNop: string;
        XacNhanDonVi: string;
        TrangThai: string;
        LyDoKhongXet: string | null;
        SoPhieu: string | null;
        MaCBLan1: string | null;
        TenCBLan1: string | null;
        MaMC: string | null;
        SoPTL: string | null;
        NgayLapPTL: string | null;
        MaCBPhucTra: string | null;
        TenCBPhucTra: string | null;
        KetLuan: string | null;
      }>;

      const stmtCT = db.prepare(
        `SELECT ct.MaDT AS maDT, dt.ThuTu AS thuTu, dt.TenDT AS tenDT, dt.DiemToiDa AS diemToiDa,
                ct.LyDoDeNghi AS lyDoDeNghi,
                pcct.Diem AS diemCu,
                ptlct.DiemMoi AS diemMoi
           FROM CT_DONPHUCTRA ct
           JOIN DONGTAC dt ON dt.MaDT = ct.MaDT
           LEFT JOIN CT_PHIEUCHAM pcct ON pcct.SoPhieu = ? AND pcct.MaDT = ct.MaDT
           LEFT JOIN CT_PHIEUTRALOI ptlct ON ptlct.SoPTL = ? AND ptlct.MaDT = ct.MaDT
          WHERE ct.SoDon = ?
          ORDER BY dt.ThuTu`,
      );

      const dsGiamKhao = db
        .prepare(
          `SELECT DISTINCT cb.MaCB AS maCB, cb.HoDem || ' ' || cb.Ten AS hoTen
             FROM CANBO cb
             JOIN NGUOIDUNG nd ON nd.MaCB = cb.MaCB
             JOIN NGUOIDUNG_VAITRO nv ON nv.MaND = nd.MaND
            WHERE nv.MaVT = 'VT02'
            ORDER BY cb.MaCB`,
        )
        .all();

      const danhSach = dons.map((d) => ({
        soDon: d.SoDon,
        soKH: d.SoKH,
        maHV: d.MaHV,
        hoTenHV: d.HoTenHV,
        maDV: d.MaDV,
        tenDV: d.TenDV,
        ngayNop: d.NgayNop,
        xacNhanDonVi: d.XacNhanDonVi,
        trangThai: d.TrangThai,
        lyDoKhongXet: d.LyDoKhongXet,
        maCBLan1: d.MaCBLan1,
        tenCBLan1: d.TenCBLan1,
        maMC: d.MaMC,
        phieuTraLoi: d.SoPTL
          ? {
              soPTL: d.SoPTL,
              ngayLap: d.NgayLapPTL,
              maCBPhucTra: d.MaCBPhucTra,
              tenCBPhucTra: d.TenCBPhucTra,
              ketLuan: d.KetLuan,
            }
          : null,
        chiTiet: stmtCT.all(d.SoPhieu ?? "", d.SoPTL ?? "", d.SoDon),
      }));

      res.json({ danhSach, dsGiamKhao });
    } catch (e) {
      next(e);
    }
  });

  /** Học viên nộp đơn phúc tra — áp dụng bảng quyết định R1–R4. */
  r.post("/phuc-tra/don", requireDayDu, requireAuth, (req, res, next) => {
    try {
      const nd = req.nd!;
      if (!nd.maHV || (!nd.quyen.has("PHUCTRA.NOP") && nd.maVT !== "VT01")) {
        throw khongCoQuyen();
      }
      const db = getDb();
      const body = (req.body ?? {}) as {
        soKH?: unknown;
        ngayNop?: unknown;
        xacNhanDonVi?: unknown;
        chiTiet?: unknown;
      };
      const soKH = typeof body.soKH === "string" ? body.soKH.trim() : "";
      if (!soKH) throw duLieuSai("Thiếu số kế hoạch đợt kiểm tra");
      const kh = db.prepare("SELECT SoKH, HanPhucTra FROM KEHOACH WHERE SoKH = ?").get(soKH) as
        | { SoKH: string; HanPhucTra: string }
        | undefined;
      if (!kh) throw khongTimThay("đợt kiểm tra");

      if (!Array.isArray(body.chiTiet) || body.chiTiet.length === 0) {
        throw duLieuSai("Cần chọn ít nhất 1 động tác để đề nghị phúc tra");
      }
      const chiTiet = body.chiTiet.map((x) => {
        const o = (x ?? {}) as Record<string, unknown>;
        const maDT = typeof o.maDT === "string" ? o.maDT.trim() : "";
        const lyDoDeNghi = typeof o.lyDoDeNghi === "string" ? o.lyDoDeNghi.trim() : "";
        if (!maDT || !lyDoDeNghi) throw duLieuSai("Mỗi động tác phúc tra phải có mã động tác và lý do đề nghị");
        return { maDT, lyDoDeNghi };
      });

      // Ngày nộp luôn lấy theo đồng hồ máy chủ: nếu nhận từ yêu cầu, học viên tự ghi lùi ngày để vượt R1 (hạn phúc tra).
      const ngayNop = todayIso();
      const xacNhanDonVi = typeof body.xacNhanDonVi === "string" && body.xacNhanDonVi.trim() ? body.xacNhanDonVi.trim() : "Đã xác nhận đại đội";

      // Kiểm tra bảng quyết định R1–R4
      const lyDoViPham: string[] = [];

      // R1: Trong hạn phúc tra
      if (ngayNop > kh.HanPhucTra) {
        lyDoViPham.push(`R1: Quá hạn phúc tra (hạn ${kh.HanPhucTra}, nộp ${ngayNop})`);
      }

      // R2: Đã có kết quả được duyệt
      const kq = db
        .prepare("SELECT TrangThaiDuyet FROM KETQUA WHERE SoKH = ? AND MaHV = ?")
        .get(soKH, nd.maHV) as { TrangThaiDuyet: string } | undefined;
      if (!kq || kq.TrangThaiDuyet !== "Đã duyệt") {
        lyDoViPham.push("R2: Chưa có kết quả được duyệt cho đợt này");
      }

      // R3: Động tác có điểm trong phiếu chấm chính thức
      const pc = db
        .prepare(
          `SELECT SoPhieu FROM PHIEUCHAM
            WHERE SoKH = ? AND MaHV = ? AND LanKT = 1 AND TrangThai = 'Đã xác nhận'
            LIMIT 1`,
        )
        .get(soKH, nd.maHV) as { SoPhieu: string } | undefined;
      const diemSet = new Set(
        pc
          ? (db.prepare("SELECT MaDT FROM CT_PHIEUCHAM WHERE SoPhieu = ?").all(pc.SoPhieu) as Array<{ MaDT: string }>).map(
              (x) => x.MaDT,
            )
          : [],
      );
      for (const ct of chiTiet) {
        if (!diemSet.has(ct.maDT)) {
          lyDoViPham.push(`R3: Động tác ${ct.maDT} chưa có điểm trong phiếu chấm`);
        }
      }

      // R4: Chưa từng phúc tra động tác này trong đợt (đơn hợp lệ)
      const daPhucTra = new Set(
        (
          db
            .prepare(
              `SELECT ctd.MaDT
                 FROM CT_DONPHUCTRA ctd
                 JOIN DONPHUCTRA d ON d.SoDon = ctd.SoDon
                WHERE d.SoKH = ? AND d.MaHV = ? AND d.TrangThai <> 'Không xem xét'`,
            )
            .all(soKH, nd.maHV) as Array<{ MaDT: string }>
        ).map((x) => x.MaDT),
      );
      for (const ct of chiTiet) {
        if (daPhucTra.has(ct.maDT)) {
          lyDoViPham.push(`R4: Động tác ${ct.maDT} đã được đề nghị phúc tra trong đợt này`);
        }
      }

      const khongXemXet = lyDoViPham.length > 0;
      const trangThai = khongXemXet ? "Không xem xét" : "Chờ phúc tra";
      const lyDoKhongXet = khongXemXet ? lyDoViPham.join("; ") : null;

      const soDon = sinhMa(db, "DONPHUCTRA", "SoDon", "DPT");
      let soPTL: string | null = null;
      const ts = nowIso();

      db.transaction(() => {
        db.prepare(
          `INSERT INTO DONPHUCTRA (SoDon, SoKH, MaHV, NgayNop, XacNhanDonVi, TrangThai, LyDoKhongXet, NguoiTao, ThoiDiemTao)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(soDon, soKH, nd.maHV, ngayNop, xacNhanDonVi, trangThai, lyDoKhongXet, nd.maND, ts);

        const insCT = db.prepare("INSERT INTO CT_DONPHUCTRA (SoDon, MaDT, LyDoDeNghi) VALUES (?, ?, ?)");
        for (const ct of chiTiet) insCT.run(soDon, ct.maDT, ct.lyDoDeNghi);

        if (khongXemXet) {
          soPTL = sinhMa(db, "PHIEUTRALOI", "SoPTL", "PTL");
          db.prepare(
            `INSERT INTO PHIEUTRALOI (SoPTL, SoDon, NgayLap, MaCBPhucTra, KetLuan, NguoiTao, ThoiDiemTao)
             VALUES (?, ?, ?, NULL, 'Không xem xét', ?, ?)`,
          ).run(soPTL, soDon, todayIso(), nd.maND, ts);
        }

        ghiThayDoi(
          db,
          "DONPHUCTRA",
          soDon,
          "NopDon",
          null,
          `${trangThai} (${chiTiet.map((x) => x.maDT).join(",")})`,
          nd.maND,
          lyDoKhongXet ?? "Học viên nộp đơn phúc tra",
        );
      })();

      res.status(201).json({
        soDon,
        soKH,
        maHV: nd.maHV,
        trangThai,
        lyDoKhongXet,
        soPTL,
      });
    } catch (e) {
      next(e);
    }
  });

  /** Trợ lý phân công giám khảo chấm lại (bắt buộc khác giám khảo chấm lần 1). */
  r.post("/phuc-tra/:soDon/phan-cong", requireDayDu, requireAuth, (req, res, next) => {
    try {
      const nd = req.nd!;
      if (!nd.quyen.has("PHUCTRA.XET")) throw khongCoQuyen();
      const db = getDb();
      const soDon = String(req.params.soDon);
      const maCBPhucTra = typeof req.body?.maCBPhucTra === "string" ? req.body.maCBPhucTra.trim() : "";
      if (!maCBPhucTra) throw duLieuSai("Cần chọn giám khảo chấm lại");

      const don = db
        .prepare("SELECT SoDon, SoKH, MaHV, TrangThai FROM DONPHUCTRA WHERE SoDon = ?")
        .get(soDon) as { SoDon: string; SoKH: string; MaHV: string; TrangThai: string } | undefined;
      if (!don) throw khongTimThay("đơn phúc tra");
      if (don.TrangThai !== "Chờ phúc tra") {
        throw new ApiError(409, "TRANG_THAI_KHONG_HOP_LE", `Đơn ${soDon} đang ở trạng thái '${don.TrangThai}', không thể phân công`);
      }

      const cb = db.prepare("SELECT MaCB FROM CANBO WHERE MaCB = ?").get(maCBPhucTra);
      if (!cb) throw duLieuSai("Cán bộ giám khảo không tồn tại");

      const pc = db
        .prepare(
          `SELECT MaCB FROM PHIEUCHAM
            WHERE SoKH = ? AND MaHV = ? AND LanKT = 1 AND TrangThai = 'Đã xác nhận'
            LIMIT 1`,
        )
        .get(don.SoKH, don.MaHV) as { MaCB: string } | undefined;
      if (pc && pc.MaCB === maCBPhucTra) {
        throw duLieuSai("Giám khảo chấm lại phải khác giám khảo đã chấm lần 1");
      }

      const ts = nowIso();
      let soPTL = "";
      db.transaction(() => {
        const cur = db.prepare("SELECT SoPTL FROM PHIEUTRALOI WHERE SoDon = ?").get(soDon) as { SoPTL: string } | undefined;
        if (cur) {
          soPTL = cur.SoPTL;
          db.prepare("UPDATE PHIEUTRALOI SET MaCBPhucTra = ?, NguoiSua = ?, ThoiDiemSua = ? WHERE SoPTL = ?").run(
            maCBPhucTra,
            nd.maND,
            ts,
            soPTL,
          );
        } else {
          soPTL = sinhMa(db, "PHIEUTRALOI", "SoPTL", "PTL");
          db.prepare(
            `INSERT INTO PHIEUTRALOI (SoPTL, SoDon, NgayLap, MaCBPhucTra, KetLuan, NguoiTao, ThoiDiemTao)
             VALUES (?, ?, ?, ?, 'Giữ nguyên', ?, ?)`,
          ).run(soPTL, soDon, todayIso(), maCBPhucTra, nd.maND, ts);
        }
        ghiThayDoi(db, "PHIEUTRALOI", soPTL, "MaCBPhucTra", null, maCBPhucTra, nd.maND, `Phân công phúc tra đơn ${soDon}`);
      })();

      res.json({ ok: true, soDon, soPTL, maCBPhucTra });
    } catch (e) {
      next(e);
    }
  });

  /** Chấm lại phúc tra & lập MB05: cập nhật PHIEUTRALOI, DONPHUCTRA='Đã xử lý', nếu Điều chỉnh thì cập nhật KETQUA hợp lệ qua trigger TH1. */
  r.post("/phuc-tra/:soDon/cham-lai", requireDayDu, requireAuth, (req, res, next) => {
    try {
      const nd = req.nd!;
      if (!nd.quyen.has("PHUCTRA.CHAMLAI") && !nd.quyen.has("PHUCTRA.XET")) {
        throw khongCoQuyen();
      }
      const db = getDb();
      const soDon = String(req.params.soDon);
      const body = (req.body ?? {}) as { chiTiet?: unknown; maCBPhucTra?: unknown };
      if (!Array.isArray(body.chiTiet) || body.chiTiet.length === 0) {
        throw duLieuSai("Cần nhập điểm chấm lại cho các động tác trong đơn");
      }

      const don = db
        .prepare("SELECT SoDon, SoKH, MaHV, TrangThai FROM DONPHUCTRA WHERE SoDon = ?")
        .get(soDon) as { SoDon: string; SoKH: string; MaHV: string; TrangThai: string } | undefined;
      if (!don) throw khongTimThay("đơn phúc tra");
      if (don.TrangThai !== "Chờ phúc tra") {
        throw new ApiError(409, "TRANG_THAI_KHONG_HOP_LE", `Đơn ${soDon} đang ở trạng thái '${don.TrangThai}'`);
      }

      const pc = db
        .prepare(
          `SELECT SoPhieu, MaCB FROM PHIEUCHAM
            WHERE SoKH = ? AND MaHV = ? AND LanKT = 1 AND TrangThai = 'Đã xác nhận'
            LIMIT 1`,
        )
        .get(don.SoKH, don.MaHV) as { SoPhieu: string; MaCB: string } | undefined;
      if (!pc) throw duLieuSai("Không tìm thấy phiếu chấm gốc lần 1");

      const ptlCur = db
        .prepare("SELECT SoPTL, MaCBPhucTra FROM PHIEUTRALOI WHERE SoDon = ?")
        .get(soDon) as { SoPTL: string; MaCBPhucTra: string | null } | undefined;

      // Giám khảo (không có quyền xét) chỉ chấm lại đơn được giao cho chính mình.
      if (!nd.quyen.has("PHUCTRA.XET") && (!ptlCur?.MaCBPhucTra || ptlCur.MaCBPhucTra !== nd.maCB)) {
        throw khongCoQuyen();
      }
      const maCBPhucTra =
        (nd.quyen.has("PHUCTRA.XET") && typeof body.maCBPhucTra === "string" && body.maCBPhucTra.trim()) ||
        ptlCur?.MaCBPhucTra ||
        nd.maCB ||
        null;
      if (maCBPhucTra && maCBPhucTra === pc.MaCB) {
        throw duLieuSai("Giám khảo chấm lại không được trùng giám khảo chấm lần 1");
      }

      const ctDonSet = new Set(
        (db.prepare("SELECT MaDT FROM CT_DONPHUCTRA WHERE SoDon = ?").all(soDon) as Array<{ MaDT: string }>).map((x) => x.MaDT),
      );
      const maxDiemMap = new Map(
        (db.prepare("SELECT MaDT, DiemToiDa FROM DONGTAC").all() as Array<{ MaDT: string; DiemToiDa: number }>).map((x) => [
          x.MaDT,
          x.DiemToiDa,
        ]),
      );
      const ctPhieuRows = db
        .prepare("SELECT MaDT, Diem FROM CT_PHIEUCHAM WHERE SoPhieu = ?")
        .all(pc.SoPhieu) as Array<{ MaDT: string; Diem: number }>;
      const diemCuMap = new Map(ctPhieuRows.map((x) => [x.MaDT, x.Diem]));
      // Điểm đang có hiệu lực: đè bằng điểm sau phúc tra của các đơn khác đã "Điều chỉnh" trong cùng đợt.
      // Thiếu bước này thì đơn sau tính lại ĐTB từ phiếu lần 1 và làm mất điều chỉnh của đơn trước.
      const daDieuChinh = db
        .prepare(
          `SELECT ct.MaDT, ct.DiemMoi FROM CT_PHIEUTRALOI ct
             JOIN PHIEUTRALOI ptl ON ptl.SoPTL = ct.SoPTL
             JOIN DONPHUCTRA d ON d.SoDon = ptl.SoDon
            WHERE d.SoKH = ? AND d.MaHV = ? AND d.SoDon <> ? AND ptl.KetLuan = 'Điều chỉnh'
            ORDER BY ptl.NgayLap, ptl.SoPTL`,
        )
        .all(don.SoKH, don.MaHV, soDon) as Array<{ MaDT: string; DiemMoi: number }>;
      for (const x of daDieuChinh) diemCuMap.set(x.MaDT, x.DiemMoi);

      const dsChamLai: Array<{ maDT: string; diemCu: number; diemMoi: number }> = [];
      for (const item of body.chiTiet) {
        const o = (item ?? {}) as Record<string, unknown>;
        const maDT = typeof o.maDT === "string" ? o.maDT.trim() : "";
        const diemMoi = Number(o.diemMoi);
        if (!ctDonSet.has(maDT)) throw duLieuSai(`Động tác ${maDT} không nằm trong đơn phúc tra ${soDon}`);
        const maxD = maxDiemMap.get(maDT) ?? 10;
        if (!Number.isFinite(diemMoi) || diemMoi < 0 || diemMoi > maxD) {
          throw duLieuSai(`Điểm mới động tác ${maDT} phải nằm trong 0..${maxD}`);
        }
        const diemCu = diemCuMap.get(maDT);
        if (diemCu === undefined) throw duLieuSai(`Không tìm thấy điểm cũ cho động tác ${maDT}`);
        dsChamLai.push({ maDT, diemCu, diemMoi });
      }

      const coDieuChinh = dsChamLai.some((x) => x.diemMoi !== x.diemCu);
      const ketLuan: "Điều chỉnh" | "Giữ nguyên" = coDieuChinh ? "Điều chỉnh" : "Giữ nguyên";
      const ts = nowIso();
      let soPTL = ptlCur?.SoPTL ?? "";
      let diemTBMoi: number | null = null;
      let maXLMoi: string | null = null;

      db.transaction(() => {
        // 1. Lưu PHIEUTRALOI với KetLuan mới TRƯỚC khi cập nhật KETQUA (để trigger trg_block_update_ketqua_daduyet cho phép)
        if (ptlCur) {
          db.prepare(
            `UPDATE PHIEUTRALOI SET MaCBPhucTra = ?, KetLuan = ?, NguoiSua = ?, ThoiDiemSua = ? WHERE SoPTL = ?`,
          ).run(maCBPhucTra, ketLuan, nd.maND, ts, soPTL);
        } else {
          soPTL = sinhMa(db, "PHIEUTRALOI", "SoPTL", "PTL");
          db.prepare(
            `INSERT INTO PHIEUTRALOI (SoPTL, SoDon, NgayLap, MaCBPhucTra, KetLuan, NguoiTao, ThoiDiemTao)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          ).run(soPTL, soDon, todayIso(), maCBPhucTra, ketLuan, nd.maND, ts);
        }

        const insCTPTL = db.prepare(
          `INSERT INTO CT_PHIEUTRALOI (SoPTL, MaDT, DiemCu, DiemMoi) VALUES (?, ?, ?, ?)
           ON CONFLICT(SoPTL, MaDT) DO UPDATE SET DiemCu = excluded.DiemCu, DiemMoi = excluded.DiemMoi`,
        );
        for (const c of dsChamLai) insCTPTL.run(soPTL, c.maDT, c.diemCu, c.diemMoi);

        // 2. Đánh dấu đơn đã xử lý
        db.prepare("UPDATE DONPHUCTRA SET TrangThai = 'Đã xử lý', NguoiSua = ?, ThoiDiemSua = ? WHERE SoDon = ?").run(
          nd.maND,
          ts,
          soDon,
        );

        // 3. Nếu điều chỉnh -> tính lại DiemTB', MaXL', PhaiKTLai', MaKiemTra và cập nhật KETQUA
        if (coDieuChinh) {
          const diemSau = new Map(diemCuMap);
          for (const c of dsChamLai) diemSau.set(c.maDT, c.diemMoi);
          const vals = [...diemSau.values()];
          const tongMax = [...diemSau.keys()].reduce((s, k) => s + (maxDiemMap.get(k) ?? 0), 0);
          const tongDiem = vals.reduce((a, b) => a + b, 0);
          diemTBMoi =
            tongMax > 0 && tongMax <= 10.01
              ? Math.round(tongDiem * 100) / 100
              : Math.round((tongDiem / vals.length) * 100) / 100;
          maXLMoi = timXepLoai(db, diemTBMoi);
          const phaiKTLaiMoi = maXLMoi === "XL04" ? "C" : "K";

          const kqCu = db
            .prepare("SELECT DiemTB, MaXL, TrangThaiDuyet FROM KETQUA WHERE SoKH = ? AND MaHV = ?")
            .get(don.SoKH, don.MaHV) as { DiemTB: number; MaXL: string; TrangThaiDuyet: string } | undefined;

          if (kqCu) {
            const mkt = maKiemTraKetQua(don.SoKH, don.MaHV, diemTBMoi, maXLMoi, phaiKTLaiMoi, kqCu.TrangThaiDuyet);
            db.prepare(
              `UPDATE KETQUA SET DiemTB = ?, MaXL = ?, PhaiKTLai = ?, MaKiemTra = ? WHERE SoKH = ? AND MaHV = ?`,
            ).run(diemTBMoi, maXLMoi, phaiKTLaiMoi, mkt, don.SoKH, don.MaHV);

            ghiThayDoi(
              db,
              "KETQUA",
              `${don.SoKH}:${don.MaHV}`,
              "DiemTB",
              String(kqCu.DiemTB),
              String(diemTBMoi),
              nd.maND,
              `Điều chỉnh theo phiếu trả lời phúc tra ${soPTL}`,
            );
          }
        }

        ghiThayDoi(db, "DONPHUCTRA", soDon, "TrangThai", "Chờ phúc tra", `Đã xử lý (${ketLuan})`, nd.maND, `Lập ${soPTL}`);
      })();

      res.json({
        ok: true,
        soDon,
        soPTL,
        ketLuan,
        diemTBMoi,
        maXLMoi,
      });
    } catch (e) {
      next(e);
    }
  });

  return r;
}
