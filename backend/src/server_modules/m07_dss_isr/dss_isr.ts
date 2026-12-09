/**
 * PR-12 (MC-9): Bảng điều khiển DSS (QD1–QD6, CANHBAO) + ISR-I (PHANTICH_TONGHOP) + ISR-R (DOICHUNG 5% + > 2σ).
 * Ẩn khi HTTT_PHAM_VI=thu-nghiem (404).
 */
import { Router } from "express";

import { ghiThayDoi, nowIso, todayIso } from "../../core/audit.js";
import { requireAuth, requireQuyen } from "../../core/auth.js";
import type { Db } from "../../core/db.js";
import { getDb } from "../../core/db.js";
import { duLieuSai, khongTimThay } from "../../core/errors.js";
import { requireDayDu } from "../m05_result_appeal/phuc_tra.js";
import { danhSachDot, dotMacDinh } from "../tong_quan/service.js";

function meanStd(values: number[]): { mean: number; std: number } {
  if (values.length === 0) return { mean: 0, std: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((s, x) => s + (x - mean) ** 2, 0) / values.length;
  return { mean, std: Math.sqrt(variance) };
}

function dongBoPhanTichTongHop(db: Db, soKH: string) {
  const rows = db
    .prepare(
      `SELECT CASE WHEN dv.CapDV = 'Lớp' THEN dv.MaDVCapTren ELSE dv.MaDV END AS maDV,
              ct.MaDT AS maDT,
              COUNT(*) AS soLuot,
              SUM(CASE WHEN ct.Diem >= (dt.DiemToiDa * 0.5) THEN 1 ELSE 0 END) AS soDat,
              SUM(CASE WHEN ct.MaLoi IS NOT NULL THEN 1 ELSE 0 END) AS soLoi
         FROM CT_PHIEUCHAM ct
         JOIN DONGTAC dt ON dt.MaDT = ct.MaDT
         JOIN PHIEUCHAM pc ON pc.SoPhieu = ct.SoPhieu
         JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV
         JOIN DONVI dv ON dv.MaDV = hv.MaDV
        WHERE pc.SoKH = ? AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận'
        GROUP BY 1, ct.MaDT`,
    )
    .all(soKH) as Array<{ maDV: string; maDT: string; soLuot: number; soDat: number; soLoi: number }>;

  const ts = nowIso();
  const stmtUpsert = db.prepare(
    `INSERT INTO PHANTICH_TONGHOP (MaPT, Ky, MaDV, MaDT, SoLuot, TyLeDat, SoLoi, ThoiDiemTinh)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(MaPT) DO UPDATE SET
       SoLuot = excluded.SoLuot,
       TyLeDat = excluded.TyLeDat,
       SoLoi = excluded.SoLoi,
       ThoiDiemTinh = excluded.ThoiDiemTinh`,
  );

  db.transaction(() => {
    for (const r of rows) {
      const maPT = `${soKH}_${r.maDV}_${r.maDT}`;
      const tyLeDat = r.soLuot > 0 ? Math.round((r.soDat / r.soLuot) * 1000) / 10 : 0;
      stmtUpsert.run(maPT, soKH, r.maDV, r.maDT, r.soLuot, tyLeDat, r.soLoi, ts);
    }
  })();

  return db
    .prepare(
      `SELECT dt.MaDT AS maDT, dt.ThuTu AS thuTu, dt.TenDT AS tenDT,
              COALESCE(SUM(pt.SoLuot), 0) AS soLuot,
              COALESCE(SUM(pt.SoLoi), 0) AS soLoi,
              ROUND(AVG(pt.TyLeDat), 1) AS tyLeDatTB
         FROM DONGTAC dt
         LEFT JOIN PHANTICH_TONGHOP pt ON pt.MaDT = dt.MaDT AND pt.Ky = ?
        GROUP BY dt.MaDT, dt.ThuTu, dt.TenDT
        ORDER BY dt.ThuTu`,
    )
    .all(soKH) as Array<{ maDT: string; thuTu: number; tenDT: string; soLuot: number; soLoi: number; tyLeDatTB: number | null }>;
}

function damBaoQuyTacCanhBao(db: Db): void {
  const n = (db.prepare("SELECT COUNT(*) AS n FROM QUYTAC_CANHBAO").get() as { n: number }).n;
  if (n > 0) return;
  const ins = db.prepare("INSERT INTO QUYTAC_CANHBAO (MaQT, TenQT, ChiSo, Nguong, MucDo, NguoiNhan) VALUES (?,?,?,?,?,?)");
  ins.run("QT01", "Tỷ lệ đạt đơn vị thấp hơn chỉ tiêu", "TyLeDatDV", 85, "Đỏ", "Ban Quân huấn");
  ins.run("QT02", "Động tác có tỷ lệ lỗi cao", "TyLeLoiDT", 25, "Vàng", "Khoa QSC");
  ins.run("QT03", "Lệch điểm trung bình giữa các giám khảo > 2σ", "LechGK", 2, "Vàng", "Trưởng phòng ĐT");
}

function ghiCanhBaoNeuChuaCo(db: Db, maQT: string, doiTuong: string, giaTri: number): void {
  const tonTai = db
    .prepare("SELECT 1 FROM CANHBAO WHERE MaQT = ? AND DoiTuong = ? AND TrangThai = 'Mới' LIMIT 1")
    .get(maQT, doiTuong);
  if (tonTai) return;
  const maCB = `CB_${maQT}_${doiTuong.replace(/[^a-zA-Z0-9]/g, "")}_${Date.now().toString(36).slice(-4)}`;
  db.prepare(
    `INSERT INTO CANHBAO (MaCanhBao, MaQT, DoiTuong, GiaTri, ThoiDiem, TrangThai)
     VALUES (?, ?, ?, ?, ?, 'Mới')`,
  ).run(maCB, maQT, doiTuong, giaTri, nowIso());
}

export function dssIsrRouter(): Router {
  const r = Router();

  /** Tổng hợp DSS (QD1–QD6, CANHBAO) + ISR-I (PHANTICH_TONGHOP) + ISR-R (DOICHUNG). */
  r.get("/dss/tong-hop", requireDayDu, requireAuth, requireQuyen("DSS.XEM"), (req, res, next) => {
    try {
      const db = getDb();
      damBaoQuyTacCanhBao(db);
      const ds = danhSachDot(db);
      const soKHChon = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : undefined;
      const dot = soKHChon ? ds.find((d) => d.SoKH === soKHChon) : dotMacDinh(ds);
      if (!dot) throw khongTimThay("đợt kiểm tra");
      const soKH = dot.SoKH;

      // ISR-I: Đồng bộ PHANTICH_TONGHOP
      const phanTichDongTac = dongBoPhanTichTongHop(db, soKH);

      // QD1: So sánh tỷ lệ đạt đơn vị với CHITIEU_HUANLUYEN (mặc định 85%)
      const dvRows = db
        .prepare(
          `SELECT dd.MaDV AS maDV, dd.TenDV AS tenDV,
                  COUNT(kq.MaHV) AS tong,
                  SUM(CASE WHEN kq.MaXL <> 'XL04' THEN 1 ELSE 0 END) AS soDat,
                  COALESCE(ct.TyLeDatKH, 85) AS chiTieuDat
             FROM DONVI dd
             LEFT JOIN DONVI lop ON lop.MaDVCapTren = dd.MaDV
             LEFT JOIN HOCVIEN hv ON hv.MaDV = lop.MaDV
             LEFT JOIN KETQUA kq ON kq.SoKH = ? AND kq.MaHV = hv.MaHV
             LEFT JOIN CHITIEU_HUANLUYEN ct ON ct.SoKH = ? AND ct.MaDV = dd.MaDV
            WHERE dd.CapDV = 'Đại đội'
            GROUP BY dd.MaDV, dd.TenDV, ct.TyLeDatKH
            ORDER BY dd.MaDV`,
        )
        .all(soKH, soKH) as Array<{ maDV: string; tenDV: string; tong: number; soDat: number; chiTieuDat: number }>;

      const qd1 = dvRows.map((d) => {
        const tyLeDat = d.tong > 0 ? Math.round((d.soDat / d.tong) * 1000) / 10 : null;
        const thapHonChiTieu = tyLeDat !== null && tyLeDat < d.chiTieuDat;
        if (thapHonChiTieu) ghiCanhBaoNeuChuaCo(db, "QT01", `${soKH}:${d.maDV}`, tyLeDat);
        return { ...d, tyLeDat, thapHonChiTieu };
      });

      // QD2: Động tác yếu nhất / lỗi nhiều nhất
      const qd2 = [...phanTichDongTac]
        .filter((x) => x.soLuot > 0)
        .map((x) => {
          const tyLeLoi = Math.round((x.soLoi / x.soLuot) * 1000) / 10;
          if (tyLeLoi > 25) ghiCanhBaoNeuChuaCo(db, "QT02", `${soKH}:${x.maDT}`, tyLeLoi);
          return { ...x, tyLeLoi };
        })
        .sort((a, b) => b.tyLeLoi - a.tyLeLoi);

      // QD3: Học viên ưu tiên luyện tập = 3*(Không đạt) + 2*(Số lỗi) + 1*(Số động tác < 5)
      const qd3 = db
        .prepare(
          `SELECT hv.MaHV AS maHV, hv.HoDem || ' ' || hv.Ten AS hoTen, hv.MaDV AS maDV,
                  kq.DiemTB AS diemTB, kq.MaXL AS maXL,
                  SUM(CASE WHEN ct.MaLoi IS NOT NULL THEN 1 ELSE 0 END) AS soLoi,
                  SUM(CASE WHEN ct.Diem < (dt.DiemToiDa * 0.5) THEN 1 ELSE 0 END) AS soDuoi5,
                  (CASE WHEN kq.MaXL = 'XL04' THEN 3 ELSE 0 END
                    + 2 * SUM(CASE WHEN ct.MaLoi IS NOT NULL THEN 1 ELSE 0 END)
                    + SUM(CASE WHEN ct.Diem < (dt.DiemToiDa * 0.5) THEN 1 ELSE 0 END)) AS diemUuTien
             FROM KETQUA kq
             JOIN HOCVIEN hv ON hv.MaHV = kq.MaHV
             LEFT JOIN PHIEUCHAM pc ON pc.SoKH = kq.SoKH AND pc.MaHV = kq.MaHV AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận'
             LEFT JOIN CT_PHIEUCHAM ct ON ct.SoPhieu = pc.SoPhieu
             LEFT JOIN DONGTAC dt ON dt.MaDT = ct.MaDT
            WHERE kq.SoKH = ?
            GROUP BY hv.MaHV, hv.HoDem, hv.Ten, hv.MaDV, kq.DiemTB, kq.MaXL
            HAVING diemUuTien > 0
            ORDER BY diemUuTien DESC, kq.DiemTB ASC
            LIMIT 15`,
        )
        .all(soKH);

      // QD4: Lệch độ nghiêm giữa các giám khảo
      const gkRows = db
        .prepare(
          `SELECT pc.MaCB AS maCB, cb.HoDem || ' ' || cb.Ten AS hoTen,
                  COUNT(DISTINCT pc.SoPhieu) AS soPhieu,
                  ROUND(AVG(ct.Diem), 2) AS diemTB
             FROM PHIEUCHAM pc
             JOIN CT_PHIEUCHAM ct ON ct.SoPhieu = pc.SoPhieu
             JOIN CANBO cb ON cb.MaCB = pc.MaCB
            WHERE pc.SoKH = ? AND pc.TrangThai = 'Đã xác nhận'
            GROUP BY pc.MaCB, cb.HoDem, cb.Ten
            ORDER BY diemTB ASC`,
        )
        .all(soKH) as Array<{ maCB: string; hoTen: string; soPhieu: number; diemTB: number }>;
      const gkStat = meanStd(gkRows.map((g) => g.diemTB));
      const qd4 = gkRows.map((g) => {
        const zScore = gkStat.std > 0 ? Math.round(((g.diemTB - gkStat.mean) / gkStat.std) * 100) / 100 : 0;
        if (Math.abs(zScore) > 2) ghiCanhBaoNeuChuaCo(db, "QT03", `${soKH}:${g.maCB}`, zScore);
        return { ...g, zScore, lechCao: Math.abs(zScore) > 2 };
      });

      // QD5: So sánh kế hoạch luyện tập tháng hiện tại
      const thang = dot.TuNgay.slice(0, 7);
      const qd5 = db
        .prepare(
          `SELECT kh.MaDV AS maDV, dv.TenDV AS tenDV, kh.Thang AS thang, kh.SoBuoiKH AS soBuoiKH, kh.SoLuotKH AS soLuotKH,
                  (SELECT COUNT(*) FROM PHIEUDANGKY p WHERE p.MaDV = kh.MaDV AND substr(p.NgayTap, 1, 7) = kh.Thang) AS soBuoiThucTe
             FROM KEHOACH_LUYENTAP kh
             JOIN DONVI dv ON dv.MaDV = kh.MaDV
            WHERE kh.Thang = ?
            ORDER BY kh.MaDV`,
        )
        .all(thang);

      // QD6: Khuyến nghị tổng hợp
      const khuyenNghi: string[] = [];
      for (const d of qd1.filter((x) => x.thapHonChiTieu)) {
        khuyenNghi.push(`Tăng cường luyện tập cho ${d.tenDV}: tỷ lệ đạt ${d.tyLeDat}% thấp hơn chỉ tiêu ${d.chiTieuDat}%.`);
      }
      if (qd2[0] && qd2[0].soLoi > 0) {
        khuyenNghi.push(`Tập trung sửa lỗi động tác "${qd2[0].tenDT}" (tỷ lệ lỗi ${qd2[0].tyLeLoi}%).`);
      }
      if (qd4.some((g) => g.lechCao)) {
        khuyenNghi.push("Tổ chức đối chứng ngẫu nhiên các bàn chấm có độ lệch điểm giám khảo > 2σ.");
      }

      const canhBao = db
        .prepare(
          `SELECT cb.MaCanhBao AS maCanhBao, cb.MaQT AS maQT, qt.TenQT AS tenQT, qt.MucDo AS mucDo,
                  cb.DoiTuong AS doiTuong, cb.GiaTri AS giaTri, cb.ThoiDiem AS thoiDiem,
                  cb.TrangThai AS trangThai, cb.QuyetDinh AS quyetDinh
             FROM CANHBAO cb
             JOIN QUYTAC_CANHBAO qt ON qt.MaQT = cb.MaQT
            ORDER BY cb.TrangThai = 'Mới' DESC, cb.ThoiDiem DESC
            LIMIT 50`,
        )
        .all();

      const doiChung = db
        .prepare(
          `SELECT dc.MaDC AS maDC, dc.SoPhieu AS soPhieu, pc.MaHV AS maHV,
                  hv.HoDem || ' ' || hv.Ten AS hoTenHV, pc.MaBan AS maBan,
                  dc.LyDoChon AS lyDoChon, dc.NgayDoiChung AS ngayDoiChung,
                  cb.HoDem || ' ' || cb.Ten AS tenCBDoiChung
             FROM DOICHUNG dc
             JOIN PHIEUCHAM pc ON pc.SoPhieu = dc.SoPhieu
             JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV
             JOIN CANBO cb ON cb.MaCB = dc.MaCBDoiChung
            WHERE pc.SoKH = ?
            ORDER BY dc.NgayDoiChung DESC, dc.MaDC DESC`,
        )
        .all(soKH);

      res.json({
        dot: { soKH: dot.SoKH, namHoc: dot.NamHoc, dotKT: dot.DotKT },
        dsDot: ds.map((d) => ({ soKH: d.SoKH, nhan: `${d.SoKH} · Đợt ${d.DotKT} năm học ${d.NamHoc}` })),
        phanTichDongTac,
        qd: { qd1, qd2, qd3, qd4, qd5, qd6: khuyenNghi },
        canhBao,
        doiChung,
      });
    } catch (e) {
      next(e);
    }
  });

  /** Đánh dấu xử lý cảnh báo DSS kèm quyết định. */
  r.post("/dss/canh-bao/:maCanhBao/xu-ly", requireDayDu, requireAuth, requireQuyen("DSS.XULY"), (req, res, next) => {
    try {
      const db = getDb();
      const nd = req.nd!;
      const maCanhBao = String(req.params.maCanhBao);
      const quyetDinh = typeof req.body?.quyetDinh === "string" ? req.body.quyetDinh.trim() : "";
      if (!quyetDinh) throw duLieuSai("Cần nhập quyết định xử lý cảnh báo");

      const cb = db.prepare("SELECT MaCanhBao, TrangThai FROM CANHBAO WHERE MaCanhBao = ?").get(maCanhBao) as
        | { MaCanhBao: string; TrangThai: string }
        | undefined;
      if (!cb) throw khongTimThay("cảnh báo");

      db.transaction(() => {
        db.prepare("UPDATE CANHBAO SET TrangThai = 'Đã xử lý', MaCBXuLy = ?, QuyetDinh = ? WHERE MaCanhBao = ?").run(
          nd.maCB ?? null,
          quyetDinh,
          maCanhBao,
        );
        ghiThayDoi(db, "CANHBAO", maCanhBao, "TrangThai", cb.TrangThai, "Đã xử lý", nd.maND, quyetDinh);
      })();

      res.json({ ok: true, maCanhBao, trangThai: "Đã xử lý", quyetDinh });
    } catch (e) {
      next(e);
    }
  });

  /** ISR-R: Lấy mẫu đối chứng 5% + mọi phiếu có ĐTB lệch > 2σ. */
  r.post("/dss/doi-chung/lay-mau", requireDayDu, requireAuth, requireQuyen("DSS.DOICHUNG"), (req, res, next) => {
    try {
      const db = getDb();
      const nd = req.nd!;
      const soKH = typeof req.body?.soKH === "string" ? req.body.soKH.trim() : "";
      if (!soKH) throw duLieuSai("Thiếu số kế hoạch đợt kiểm tra");
      const kh = db.prepare("SELECT SoKH FROM KEHOACH WHERE SoKH = ?").get(soKH);
      if (!kh) throw khongTimThay("đợt kiểm tra");

      const phieus = db
        .prepare(
          `SELECT pc.SoPhieu, pc.MaHV, AVG(ct.Diem) AS diemTB
             FROM PHIEUCHAM pc
             JOIN CT_PHIEUCHAM ct ON ct.SoPhieu = pc.SoPhieu
            WHERE pc.SoKH = ? AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận'
            GROUP BY pc.SoPhieu, pc.MaHV
            ORDER BY pc.SoPhieu`,
        )
        .all(soKH) as Array<{ SoPhieu: string; MaHV: string; diemTB: number }>;

      if (phieus.length === 0) throw duLieuSai(`Chưa có phiếu chấm đã xác nhận trong đợt ${soKH}`);

      const daCoSet = new Set(
        (db.prepare("SELECT SoPhieu FROM DOICHUNG").all() as Array<{ SoPhieu: string }>).map((x) => x.SoPhieu),
      );

      const { mean, std } = meanStd(phieus.map((p) => p.diemTB));
      const chon = new Map<string, string>();

      // 1. Mọi phiếu có ĐTB lệch > 2σ
      if (std > 0) {
        for (const p of phieus) {
          if (!daCoSet.has(p.SoPhieu) && Math.abs(p.diemTB - mean) > 2 * std) {
            chon.set(p.SoPhieu, `Lệch > 2σ (ĐTB ${p.diemTB.toFixed(2)} so với TB ${mean.toFixed(2)})`);
          }
        }
      }

      // 2. Lấy mẫu tối thiểu 5% tổng phiếu (ít nhất 1 phiếu nếu còn phiếu chưa đối chứng)
      const mucTieu = Math.max(1, Math.ceil(phieus.length * 0.05));
      for (const p of phieus) {
        if (chon.size >= mucTieu) break;
        if (!daCoSet.has(p.SoPhieu) && !chon.has(p.SoPhieu)) {
          chon.set(p.SoPhieu, "Mẫu ngẫu nhiên 5%");
        }
      }

      const maCBDoiChung =
        nd.maCB ?? (db.prepare("SELECT MaCB FROM CANBO ORDER BY MaCB LIMIT 1").get() as { MaCB: string }).MaCB;
      const ngay = todayIso();
      const stmtCT = db.prepare("SELECT MaDT, Diem FROM CT_PHIEUCHAM WHERE SoPhieu = ?");
      const insDC = db.prepare(
        "INSERT INTO DOICHUNG (MaDC, SoPhieu, MaCBDoiChung, LyDoChon, NgayDoiChung) VALUES (?, ?, ?, ?, ?)",
      );
      const insCTDC = db.prepare("INSERT INTO CT_DOICHUNG (MaDC, MaDT, DiemLan1, DiemGK) VALUES (?, ?, ?, ?)");

      const danhSachMoi: Array<{ maDC: string; soPhieu: string; lyDoChon: string }> = [];
      let idx = (db.prepare("SELECT COUNT(*) AS n FROM DOICHUNG").get() as { n: number }).n;

      db.transaction(() => {
        for (const [soPhieu, lyDoChon] of chon.entries()) {
          idx++;
          const maDC = `DC${String(idx).padStart(4, "0")}`;
          insDC.run(maDC, soPhieu, maCBDoiChung, lyDoChon, ngay);
          const cts = stmtCT.all(soPhieu) as Array<{ MaDT: string; Diem: number }>;
          for (const c of cts) insCTDC.run(maDC, c.MaDT, c.Diem, c.Diem);
          danhSachMoi.push({ maDC, soPhieu, lyDoChon });
        }
        if (danhSachMoi.length > 0) {
          ghiThayDoi(
            db,
            "DOICHUNG",
            soKH,
            "LayMauISR_R",
            null,
            `soMau=${danhSachMoi.length}`,
            nd.maND,
            "Chọn mẫu đối chứng ISR-R (5% + lệch > 2σ)",
          );
        }
      })();

      res.status(201).json({
        soKH,
        tongPhieu: phieus.length,
        trungBinh: Math.round(mean * 100) / 100,
        doLechChuan: Math.round(std * 100) / 100,
        soMauMoi: danhSachMoi.length,
        danhSach: danhSachMoi,
      });
    } catch (e) {
      next(e);
    }
  });

  return r;
}
