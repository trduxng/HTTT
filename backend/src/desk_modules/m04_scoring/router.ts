/**
 * Mô đun M04 (phần máy chủ — MC-2 Danh sách dự kiểm tra MB02 & Xuất gói danh mục cho bàn chấm).
 * - Chỉ huy đơn vị (DANHSACH.LAP): lập/sửa danh sách đơn vị mình (lọc qua applyScope).
 * - Trợ lý Ban Quân huấn (DANHSACH.CHOT): đối chiếu quân số 6 đại đội, trả lại hoặc chốt, xuất gói JSON.
 * - Gói danh mục tuân thủ 100% contracts/goi-danh-muc.schema.json, tuyệt đối không chứa ngày sinh học viên.
 */
import { Router } from "express";

import { ghiThayDoi, ghiTruyCap, todayIso } from "../../core/audit.js";
import { applyScope, mayTram, requireAuth, requireMotTrong, requireQuyen } from "../../core/auth.js";
import { sha256 } from "../../core/crypto.js";
import { getDb, type Db } from "../../core/db.js";
import { duLieuSai, khongCoQuyen, khongTimThay } from "../../core/errors.js";
import { layKhoaKy } from "../chu_ky.js";
import { canonicalJson } from "../canonical.js";
import { hocVienCuaBan, phanChiaCacBan } from "./phan_ban.js";

type TrangThaiDanhSach = "Chưa gửi" | "Chờ đối chiếu" | "Sai lệch" | "Trả lại" | "Đã chốt";

type KeHoachRow = {
  SoKH: string;
  NgayLap: string;
  NamHoc: string;
  DotKT: number;
  TuNgay: string;
  DenNgay: string;
  HanPhucTra: string;
};

type DaiDoiRow = {
  MaDV: string;
  TenDV: string;
};

type DsRow = {
  SoDS: string;
  SoKH: string;
  MaDV: string;
  NgayLap: string;
  QuanSo: number;
  NguoiLap: string;
};

type NhatKyTrangThaiRow = {
  GiaTriMoi: string | null;
  CanCu: string | null;
  ThoiDiem: string;
};

function layDotMacDinh(db: Db, soKH?: string): KeHoachRow {
  const row = soKH
    ? (db
        .prepare("SELECT SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra FROM KEHOACH WHERE SoKH = ?")
        .get(soKH) as KeHoachRow | undefined)
    : (db
        .prepare("SELECT SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra FROM KEHOACH ORDER BY NgayLap DESC, SoKH DESC LIMIT 1")
        .get() as KeHoachRow | undefined);
  if (!row) throw khongTimThay("đợt kiểm tra");
  return row;
}

function demQuanSoThucTe(db: Db, maDaiDoi: string): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS n
         FROM HOCVIEN h
         JOIN DONVI d ON d.MaDV = h.MaDV
        WHERE d.MaDV = ? OR d.MaDVCapTren = ?`,
    )
    .get(maDaiDoi, maDaiDoi) as { n: number };
  return row.n;
}

function trangThaiMoiNhatNhatKy(db: Db, soDS: string): NhatKyTrangThaiRow | undefined {
  return db
    .prepare(
      `SELECT GiaTriMoi, CanCu, ThoiDiem
         FROM NHATKY_THAYDOI
        WHERE TenBang = 'DSDUKIEMTRA' AND KhoaBanGhi = ? AND TenTruong = 'TrangThai'
        ORDER BY MaTD DESC LIMIT 1`,
    )
    .get(soDS) as NhatKyTrangThaiRow | undefined;
}

function tinhTrangThaiDaiDoi(
  db: Db,
  ds: DsRow | undefined,
  quanSoThucTe: number,
  soDongCT: number,
): { trangThai: TrangThaiDanhSach; ghiChuTraLai: string | null } {
  if (!ds) return { trangThai: "Chưa gửi", ghiChuTraLai: null };
  const nk = trangThaiMoiNhatNhatKy(db, ds.SoDS);
  if (nk?.GiaTriMoi === "Trả lại") {
    return { trangThai: "Trả lại", ghiChuTraLai: nk.CanCu ?? null };
  }
  if (soDongCT !== quanSoThucTe || ds.QuanSo !== quanSoThucTe) {
    return { trangThai: "Sai lệch", ghiChuTraLai: null };
  }
  if (nk?.GiaTriMoi === "Đã chốt") {
    return { trangThai: "Đã chốt", ghiChuTraLai: null };
  }
  return { trangThai: "Chờ đối chiếu", ghiChuTraLai: null };
}

function kiemTraPhamViDaiDoi(db: Db, maDV: string, dsDonVi: string[] | null): DaiDoiRow {
  const dv = db
    .prepare("SELECT MaDV, TenDV FROM DONVI WHERE MaDV = ? AND CapDV = 'Đại đội'")
    .get(maDV) as DaiDoiRow | undefined;
  if (!dv) throw khongTimThay("đại đội");
  if (dsDonVi && !dsDonVi.includes(maDV)) {
    throw khongCoQuyen();
  }
  return dv;
}

export function m04ScoringRouter(): Router {
  const r = Router();

  /** Danh sách đợt kiểm tra và bàn chấm phục vụ chọn đợt trên MC-2. */
  r.get("/danh-sach/dot", requireAuth, requireMotTrong("DANHSACH.LAP", "DANHSACH.XEM", "DANHSACH.CHOT"), (_req, res, next) => {
    try {
      const db = getDb();
      const dot = db
        .prepare("SELECT SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra FROM KEHOACH ORDER BY NgayLap DESC, SoKH DESC")
        .all() as KeHoachRow[];
      const banCham = db
        .prepare(
          `SELECT b.MaBan, b.MaBai, b.TrangThai, b.LanDongBoCuoi, k.TenBai, k.DiaDiem
             FROM BANCHAM b
             JOIN BAIKIEMTRA k ON k.MaBai = b.MaBai
            ORDER BY b.MaBan`,
        )
        .all() as Array<{
        MaBan: string;
        MaBai: string;
        TrangThai: string;
        LanDongBoCuoi: string | null;
        TenBai: string;
        DiaDiem: string;
      }>;
      res.json({
        dot: dot.map((d) => ({
          soKH: d.SoKH,
          ngayLap: d.NgayLap,
          namHoc: d.NamHoc,
          dotKT: d.DotKT,
          tuNgay: d.TuNgay,
          denNgay: d.DenNgay,
          hanPhucTra: d.HanPhucTra,
        })),
        banCham: banCham.map((b) => ({
          maBan: b.MaBan,
          maBai: b.MaBai,
          tenBai: b.TenBai,
          diaDiem: b.DiaDiem,
          trangThai: b.TrangThai,
          lanDongBoCuoi: b.LanDongBoCuoi,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  /** Tổng hợp danh sách dự kiểm tra theo các đại đội trong phạm vi quyền. */
  r.get("/danh-sach", requireAuth, requireMotTrong("DANHSACH.LAP", "DANHSACH.XEM", "DANHSACH.CHOT"), (req, res, next) => {
    try {
      const db = getDb();
      const soKHParam = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : undefined;
      const keHoach = layDotMacDinh(db, soKHParam);
      const scope = applyScope(req.nd!, { maDV: "d.MaDV" });

      const daiDois = db
        .prepare(`SELECT d.MaDV, d.TenDV FROM DONVI d WHERE d.CapDV = 'Đại đội' AND (${scope.where}) ORDER BY d.MaDV`)
        .all(...scope.params) as DaiDoiRow[];

      const ketQua = daiDois.map((dd) => {
        const quanSoThucTe = demQuanSoThucTe(db, dd.MaDV);
        const ds = db
          .prepare("SELECT SoDS, SoKH, MaDV, NgayLap, QuanSo, NguoiLap FROM DSDUKIEMTRA WHERE SoKH = ? AND MaDV = ?")
          .get(keHoach.SoKH, dd.MaDV) as DsRow | undefined;

        let soDuKiemTra = 0;
        let soKiemTraBu = 0;
        let soDongCT = 0;
        if (ds) {
          const stats = db
            .prepare(
              `SELECT
                 COUNT(*) AS tong,
                 SUM(CASE WHEN TrangThai = 'Dự kiểm tra' THEN 1 ELSE 0 END) AS duKT,
                 SUM(CASE WHEN TrangThai = 'Kiểm tra bù' THEN 1 ELSE 0 END) AS ktBu
               FROM CT_DSDUKIEMTRA
               WHERE SoDS = ?`,
            )
            .get(ds.SoDS) as { tong: number; duKT: number | null; ktBu: number | null };
          soDongCT = stats.tong;
          soDuKiemTra = stats.duKT ?? 0;
          soKiemTraBu = stats.ktBu ?? 0;
        }
        const { trangThai, ghiChuTraLai } = tinhTrangThaiDaiDoi(db, ds, quanSoThucTe, soDongCT);
        return {
          maDV: dd.MaDV,
          tenDV: dd.TenDV,
          soDS: ds?.SoDS ?? null,
          ngayLap: ds?.NgayLap ?? null,
          quanSoThucTe,
          quanSoKhaiBao: ds?.QuanSo ?? 0,
          soDongChiTiet: soDongCT,
          soDuKiemTra,
          soKiemTraBu,
          trangThai,
          ghiChuTraLai,
        };
      });

      const daChotTatCa = ketQua.length > 0 && ketQua.every((item) => item.trangThai === "Đã chốt");
      res.json({
        soKH: keHoach.SoKH,
        keHoach: {
          soKH: keHoach.SoKH,
          namHoc: keHoach.NamHoc,
          dotKT: keHoach.DotKT,
          tuNgay: keHoach.TuNgay,
          denNgay: keHoach.DenNgay,
          hanPhucTra: keHoach.HanPhucTra,
        },
        daiDoi: ketQua,
        daChotTatCa,
      });
    } catch (err) {
      next(err);
    }
  });

  /** Chi tiết danh sách học viên của một đại đội (tự động nạp từ HOCVIEN, không trả ngày sinh). */
  r.get("/danh-sach/:maDV", requireAuth, requireMotTrong("DANHSACH.LAP", "DANHSACH.XEM", "DANHSACH.CHOT"), (req, res, next) => {
    try {
      const db = getDb();
      const maDV = String(req.params.maDV ?? "").trim();
      const dd = kiemTraPhamViDaiDoi(db, maDV, req.nd!.dsDonVi);
      const soKHParam = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : undefined;
      const keHoach = layDotMacDinh(db, soKHParam);

      const ds = db
        .prepare("SELECT SoDS, SoKH, MaDV, NgayLap, QuanSo, NguoiLap FROM DSDUKIEMTRA WHERE SoKH = ? AND MaDV = ?")
        .get(keHoach.SoKH, dd.MaDV) as DsRow | undefined;

      const rows = db
        .prepare(
          `SELECT h.MaHV, h.HoDem, h.Ten, h.MaDV, d.TenDV AS TenLop, cb.TenCapBac, ng.TenNganh,
                  ct.TrangThai AS CtTrangThai, ct.LyDoVang
             FROM HOCVIEN h
             JOIN DONVI d ON d.MaDV = h.MaDV
             JOIN DM_CAPBAC cb ON cb.MaCapBac = h.MaCapBac
             JOIN DM_NGANH ng ON ng.MaNganh = h.MaNganh
             LEFT JOIN CT_DSDUKIEMTRA ct ON ct.SoDS = ? AND ct.MaHV = h.MaHV
            WHERE d.MaDV = ? OR d.MaDVCapTren = ?
            ORDER BY h.MaHV`,
        )
        .all(ds?.SoDS ?? "", dd.MaDV, dd.MaDV) as Array<{
        MaHV: string;
        HoDem: string;
        Ten: string;
        MaDV: string;
        TenLop: string;
        TenCapBac: string;
        TenNganh: string;
        CtTrangThai: string | null;
        LyDoVang: string | null;
      }>;

      const soDongCT = ds
        ? (db.prepare("SELECT COUNT(*) AS n FROM CT_DSDUKIEMTRA WHERE SoDS = ?").get(ds.SoDS) as { n: number }).n
        : 0;
      const { trangThai, ghiChuTraLai } = tinhTrangThaiDaiDoi(db, ds, rows.length, soDongCT);

      res.json({
        soKH: keHoach.SoKH,
        maDV: dd.MaDV,
        tenDV: dd.TenDV,
        soDS: ds?.SoDS ?? null,
        trangThai,
        ghiChuTraLai,
        quanSoThucTe: rows.length,
        hocVien: rows.map((r) => ({
          maHV: r.MaHV,
          hoTen: `${r.HoDem} ${r.Ten}`,
          maDV: r.MaDV,
          tenLop: r.TenLop,
          tenCapBac: r.TenCapBac,
          tenNganh: r.TenNganh,
          trangThai: (r.CtTrangThai as "Dự kiểm tra" | "Kiểm tra bù" | null) ?? "Dự kiểm tra",
          lyDoVang: r.LyDoVang ?? "",
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  /** Lưu danh sách dự kiểm tra (Chỉ huy đơn vị hoặc Trợ lý). */
  r.put("/danh-sach/:maDV", requireAuth, requireQuyen("DANHSACH.LAP"), (req, res, next) => {
    try {
      const db = getDb();
      const maDV = String(req.params.maDV ?? "").trim();
      const dd = kiemTraPhamViDaiDoi(db, maDV, req.nd!.dsDonVi);
      const body = req.body as {
        soKH?: string;
        hocVien?: Array<{ maHV?: string; trangThai?: string; lyDoVang?: string | null }>;
      };

      const keHoach = layDotMacDinh(db, body.soKH?.trim() || undefined);
      if (!Array.isArray(body.hocVien) || body.hocVien.length === 0) {
        throw duLieuSai("Danh sách học viên không được rỗng");
      }

      const hvHopLeRows = db
        .prepare(
          `SELECT h.MaHV
             FROM HOCVIEN h
             JOIN DONVI d ON d.MaDV = h.MaDV
            WHERE d.MaDV = ? OR d.MaDVCapTren = ?`,
        )
        .all(dd.MaDV, dd.MaDV) as Array<{ MaHV: string }>;
      const hvHopLeSet = new Set(hvHopLeRows.map((x) => x.MaHV));

      const daThay = new Set<string>();
      const danhSachChuan: Array<{ maHV: string; trangThai: "Dự kiểm tra" | "Kiểm tra bù"; lyDoVang: string | null }> = [];
      for (const item of body.hocVien) {
        const maHV = String(item.maHV ?? "").trim();
        if (!maHV || !hvHopLeSet.has(maHV)) {
          throw duLieuSai(`Học viên ${maHV || "(trống)"} không thuộc ${dd.TenDV}`);
        }
        if (daThay.has(maHV)) {
          throw duLieuSai(`Học viên ${maHV} bị trùng trong danh sách`);
        }
        daThay.add(maHV);
        const tt = item.trangThai === "Kiểm tra bù" ? "Kiểm tra bù" : "Dự kiểm tra";
        const lyDo = item.lyDoVang?.trim() ?? "";
        if (tt === "Kiểm tra bù" && lyDo.length === 0) {
          throw duLieuSai(`Học viên ${maHV} vắng (Kiểm tra bù) phải có lý do vắng`);
        }
        danhSachChuan.push({ maHV, trangThai: tt, lyDoVang: tt === "Kiểm tra bù" ? lyDo : null });
      }

      const existing = db
        .prepare("SELECT SoDS, SoKH, MaDV, NgayLap, QuanSo, NguoiLap FROM DSDUKIEMTRA WHERE SoKH = ? AND MaDV = ?")
        .get(keHoach.SoKH, dd.MaDV) as DsRow | undefined;

      if (existing) {
        const nk = trangThaiMoiNhatNhatKy(db, existing.SoDS);
        if (nk?.GiaTriMoi === "Đã chốt" && !req.nd!.quyen.has("DANHSACH.CHOT")) {
          throw duLieuSai("Danh sách đã được trợ lý chốt, không thể chỉnh sửa");
        }
      }

      const soDS = existing?.SoDS ?? `DS${keHoach.SoKH.replace(/^KH/i, "")}-${dd.MaDV}`;
      const ngayLap = todayIso();
      const nguoiLap = req.nd!.maCB ?? req.nd!.maND;

      db.transaction(() => {
        if (existing) {
          db.prepare("UPDATE DSDUKIEMTRA SET NgayLap = ?, QuanSo = ?, NguoiLap = ? WHERE SoDS = ?").run(
            ngayLap,
            danhSachChuan.length,
            nguoiLap,
            soDS,
          );
          db.prepare("DELETE FROM CT_DSDUKIEMTRA WHERE SoDS = ?").run(soDS);
        } else {
          db.prepare("INSERT INTO DSDUKIEMTRA (SoDS, SoKH, MaDV, NgayLap, QuanSo, NguoiLap) VALUES (?,?,?,?,?,?)").run(
            soDS,
            keHoach.SoKH,
            dd.MaDV,
            ngayLap,
            danhSachChuan.length,
            nguoiLap,
          );
        }

        const insCT = db.prepare("INSERT INTO CT_DSDUKIEMTRA (SoDS, MaHV, TrangThai, LyDoVang) VALUES (?,?,?,?)");
        for (const h of danhSachChuan) {
          insCT.run(soDS, h.maHV, h.trangThai, h.lyDoVang);
        }

        ghiThayDoi(db, "DSDUKIEMTRA", soDS, "TrangThai", existing ? "Cập nhật" : null, "Chờ đối chiếu", req.nd!.maND, null);
      })();

      res.json({
        soDS,
        soKH: keHoach.SoKH,
        maDV: dd.MaDV,
        quanSo: danhSachChuan.length,
        soDuKiemTra: danhSachChuan.filter((x) => x.trangThai === "Dự kiểm tra").length,
        soKiemTraBu: danhSachChuan.filter((x) => x.trangThai === "Kiểm tra bù").length,
        trangThai: danhSachChuan.length === hvHopLeRows.length ? "Chờ đối chiếu" : "Sai lệch",
      });
    } catch (err) {
      next(err);
    }
  });

  /** Trợ lý chốt danh sách một đại đội sau khi đối chiếu quân số. */
  r.post("/danh-sach/:maDV/chot", requireAuth, requireQuyen("DANHSACH.CHOT"), (req, res, next) => {
    try {
      const db = getDb();
      const maDV = String(req.params.maDV ?? "").trim();
      const dd = kiemTraPhamViDaiDoi(db, maDV, req.nd!.dsDonVi);
      const body = (req.body ?? {}) as { soKH?: string };
      const keHoach = layDotMacDinh(db, body.soKH?.trim() || undefined);

      const ds = db
        .prepare("SELECT SoDS, SoKH, MaDV, NgayLap, QuanSo, NguoiLap FROM DSDUKIEMTRA WHERE SoKH = ? AND MaDV = ?")
        .get(keHoach.SoKH, dd.MaDV) as DsRow | undefined;
      if (!ds) throw duLieuSai(`${dd.TenDV} chưa gửi danh sách dự kiểm tra`);

      const quanSoThucTe = demQuanSoThucTe(db, dd.MaDV);
      const soDongCT = (db.prepare("SELECT COUNT(*) AS n FROM CT_DSDUKIEMTRA WHERE SoDS = ?").get(ds.SoDS) as { n: number }).n;
      if (soDongCT !== quanSoThucTe || ds.QuanSo !== quanSoThucTe) {
        throw duLieuSai(
          `Quân số sai lệch: danh sách có ${soDongCT} học viên (khai báo ${ds.QuanSo}), thực tế ${dd.TenDV} có ${quanSoThucTe} học viên`,
        );
      }

      db.transaction(() => {
        ghiThayDoi(db, "DSDUKIEMTRA", ds.SoDS, "TrangThai", "Chờ đối chiếu", "Đã chốt", req.nd!.maND, "Đối chiếu khớp quân số");
      })();

      res.json({ soDS: ds.SoDS, maDV: dd.MaDV, trangThai: "Đã chốt" });
    } catch (err) {
      next(err);
    }
  });

  /** Trợ lý trả lại danh sách cho chỉ huy đơn vị kèm ghi chú. */
  r.post("/danh-sach/:maDV/tra-lai", requireAuth, requireQuyen("DANHSACH.CHOT"), (req, res, next) => {
    try {
      const db = getDb();
      const maDV = String(req.params.maDV ?? "").trim();
      const dd = kiemTraPhamViDaiDoi(db, maDV, req.nd!.dsDonVi);
      const body = (req.body ?? {}) as { soKH?: string; ghiChu?: string };
      const ghiChu = body.ghiChu?.trim() ?? "";
      if (!ghiChu) throw duLieuSai("Vui lòng nhập ghi chú lý do trả lại");

      const keHoach = layDotMacDinh(db, body.soKH?.trim() || undefined);
      const ds = db
        .prepare("SELECT SoDS FROM DSDUKIEMTRA WHERE SoKH = ? AND MaDV = ?")
        .get(keHoach.SoKH, dd.MaDV) as { SoDS: string } | undefined;
      if (!ds) throw duLieuSai(`${dd.TenDV} chưa gửi danh sách để trả lại`);

      db.transaction(() => {
        ghiThayDoi(db, "DSDUKIEMTRA", ds.SoDS, "TrangThai", "Chờ đối chiếu", "Trả lại", req.nd!.maND, ghiChu);
      })();

      res.json({ soDS: ds.SoDS, maDV: dd.MaDV, trangThai: "Trả lại", ghiChuTraLai: ghiChu });
    } catch (err) {
      next(err);
    }
  });

  /** Xem trước cách chia học viên cho từng bàn chấm của đợt (hộp thoại Xuất gói). */
  r.get("/desk/package-preview", requireAuth, requireQuyen("DANHSACH.CHOT"), (req, res, next) => {
    try {
      const db = getDb();
      const soKHParam = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : undefined;
      const keHoach = layDotMacDinh(db, soKHParam);
      res.json({ soKH: keHoach.SoKH, ...phanChiaCacBan(db, keHoach.SoKH) });
    } catch (err) {
      next(err);
    }
  });

  /**
   * Xuất gói danh mục cho bàn chấm đúng 100% contracts/goi-danh-muc.schema.json.
   * TUYỆT ĐỐI KHÔNG chứa ngày sinh hoặc NgaySinhMaHoa của học viên.
   */
  r.get("/desk/package/:maBan", requireAuth, requireQuyen("DANHSACH.CHOT"), (req, res, next) => {
    try {
      const db = getDb();
      const maBan = String(req.params.maBan ?? "").trim();
      const soKHParam = typeof req.query.soKH === "string" && req.query.soKH.trim() ? req.query.soKH.trim() : undefined;

      const ban = db
        .prepare("SELECT MaBan, MaBai FROM BANCHAM WHERE MaBan = ?")
        .get(maBan) as { MaBan: string; MaBai: string } | undefined;
      if (!ban) throw khongTimThay(`bàn chấm ${maBan}`);

      const keHoach = layDotMacDinh(db, soKHParam);
      const today = todayIso();

      const giamKhaoRows = db
        .prepare(
          `SELECT cb.MaCB, cb.HoDem, cb.Ten, nd.MatKhauBam, nd.Muoi, nv.HoSo
             FROM NGUOIDUNG nd
             JOIN NGUOIDUNG_VAITRO nv ON nv.MaND = nd.MaND
             JOIN CANBO cb ON cb.MaCB = nd.MaCB
            WHERE nv.MaVT = 'VT02'
              AND nd.TrangThai = 'Hoạt động'
              AND nv.TuNgay <= ?
              AND (nv.DenNgay IS NULL OR nv.DenNgay = '' OR nv.DenNgay >= ?)
            ORDER BY cb.MaCB`,
        )
        .all(today, today) as Array<{
        MaCB: string;
        HoDem: string;
        Ten: string;
        MatKhauBam: string;
        Muoi: string;
        HoSo: string;
      }>;

      const dongTacRows = db
        .prepare(
          `SELECT MaDT, MaDe, TenDe, Phan, CauHoi, TenDT, KhauLenh, YeuCauKyThuat, DiemToiDa, ThuTu
             FROM DONGTAC
            ORDER BY MaDe ASC, ThuTu ASC`,
        )
        .all() as Array<{
        MaDT: string;
        MaDe: string;
        TenDe: string;
        Phan: string;
        CauHoi: string;
        TenDT: string;
        KhauLenh: string;
        YeuCauKyThuat: string;
        DiemToiDa: number;
        ThuTu: number;
      }>;

      const deMap = new Map<
        string,
        {
          maDe: string;
          tenDe: string;
          cau1: string;
          cau2: string;
          muc: Array<{
            maDT: string;
            phan: string;
            tenDT: string;
            khauLenh: string;
            yeuCauKyThuat: string;
            diemToiDa: number;
            thuTu: number;
          }>;
        }
      >();
      for (const dt of dongTacRows) {
        let de = deMap.get(dt.MaDe);
        if (!de) {
          de = { maDe: dt.MaDe, tenDe: dt.TenDe || dt.MaDe, cau1: "", cau2: "", muc: [] };
          deMap.set(dt.MaDe, de);
        }
        if (dt.Phan === "Câu 1" && !de.cau1 && dt.CauHoi) de.cau1 = dt.CauHoi;
        if (dt.Phan === "Câu 2" && !de.cau2 && dt.CauHoi) de.cau2 = dt.CauHoi;
        de.muc.push({
          maDT: dt.MaDT,
          phan: dt.Phan,
          tenDT: dt.TenDT,
          khauLenh: dt.KhauLenh,
          yeuCauKyThuat: dt.YeuCauKyThuat,
          diemToiDa: dt.DiemToiDa,
          thuTu: dt.ThuTu,
        });
      }

      const loiRows = db
        .prepare("SELECT MaLoi, MaDT, TenLoi FROM LOIDONGTAC ORDER BY MaLoi ASC")
        .all() as Array<{ MaLoi: string; MaDT: string; TenLoi: string }>;

      // Chỉ học viên của các đại đội kiểm tra tại bãi đặt bàn này (theo lịch kiểm tra của đợt).
      const { phanChia, hocVien: hocVienRows } = hocVienCuaBan(db, keHoach.SoKH, ban.MaBan);

      const payloadKhongMaBam = {
        phienBan: "1.0",
        soKH: keHoach.SoKH,
        maBan: ban.MaBan,
        maBai: phanChia.maBai,
        giamKhao: giamKhaoRows.map((g) => ({
          maCB: g.MaCB,
          hoTen: `${g.HoDem} ${g.Ten}`,
          matKhauBam: g.MatKhauBam,
          muoi: g.Muoi,
          laToTruong: g.HoSo === "ToTruong",
        })),
        deThi: [...deMap.values()],
        dongTac: dongTacRows.map((dt) => ({
          maDT: dt.MaDT,
          maDe: dt.MaDe,
          tenDe: dt.TenDe,
          phan: dt.Phan,
          cauHoi: dt.CauHoi,
          tenDT: dt.TenDT,
          khauLenh: dt.KhauLenh,
          yeuCauKyThuat: dt.YeuCauKyThuat,
          diemToiDa: dt.DiemToiDa,
          thuTu: dt.ThuTu,
        })),
        loi: loiRows.map((l) => ({
          maLoi: l.MaLoi,
          maDT: l.MaDT,
          tenLoi: l.TenLoi,
        })),
        hocVien: hocVienRows.map((hv) => ({
          maHV: hv.MaHV,
          hoTenChe: `${hv.HoDem} ${hv.Ten}`,
          maDV: hv.MaDV,
        })),
        taoLuc: new Date().toISOString(),
        // Migration 018: khoá ký HMAC riêng của bàn, dùng ký lô đồng bộ và tín hiệu bàn.
        khoaKy: layKhoaKy(db, ban.MaBan, true)!,
      };

      const maBam = sha256(canonicalJson(payloadKhongMaBam));
      ghiTruyCap(db, req.nd!.maND, mayTram(req), `XUAT_GOI_${ban.MaBan}`, "Thành công");

      res.json({ ...payloadKhongMaBam, maBam });
    } catch (err) {
      next(err);
    }
  });

  return r;
}
