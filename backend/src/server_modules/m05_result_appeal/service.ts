/**
 * M05 Kết quả đợt (PR-07: MC-4 MB03 & MC-5).
 * - Mọi truy vấn đi qua applyScope (TH4). Không trả ngày sinh học viên.
 * - Tính ĐTB & xếp loại: chặn 409 khi còn phiếu 'Xung đột' hoặc đợt đã duyệt;
 *   sinh MaKiemTra SHA-256 chuẩn khớp hàm quét m08_admin (TH2).
 * - Duyệt kết quả: khoá kết quả (TrangThaiDuyet = 'Đã duyệt'), trigger DB chặn sửa trực tiếp (TH1).
 */
import { ghiThayDoi, todayIso } from "../../core/audit.js";
import { applyScope, type NguoiDungPhien } from "../../core/auth.js";
import { maKiemTraKetQua } from "../../core/crypto.js";
import type { Db } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";
import { banCuaDot } from "../m03_plan/service.js";
import { danhSachDot, dotMacDinh } from "../tong_quan/service.js";

export type DongTacRef = {
  maDT: string;
  maDe?: string;
  tenDe?: string;
  phan?: string;
  cauHoi?: string;
  thuTu: number;
  tenDT: string;
  diemToiDa: number;
};

export type ChiTietDongTacKQ = {
  maDT: string;
  thuTu: number;
  phan?: string;
  cauHoi?: string;
  tenDT: string;
  diemToiDa: number;
  diem: number | null;
  maLoi: string | null;
  tenLoi: string | null;
};

export type DongKetQua = {
  soKH: string;
  maHV: string;
  hoTen: string;
  maDV: string;
  tenDV: string;
  maDaiDoi: string;
  diemTB: number;
  maXL: string;
  xepLoai: string;
  phaiKTLai: string;
  trangThaiDuyet: string;
  ngayDuyet: string | null;
  maCBDuyet: string | null;
  soPhieu: string | null;
  maDe: string | null;
  tenDe: string | null;
  maBan: string | null;
  ngayCham: string | null;
  tenGiamKhao: string | null;
  tenToTruong: string | null;
  maMC: string | null;
  diem: Record<string, number | null>;
  chiTietDongTac: ChiTietDongTacKQ[];
};

export type TrangThaiDuyetDot = "chua-tinh" | "cho-duyet" | "da-duyet";

function docDanhMucDongTac(db: Db): DongTacRef[] {
  return db
    .prepare(
      `SELECT MaDT AS maDT, MaDe AS maDe, TenDe AS tenDe, Phan AS phan, CauHoi AS cauHoi,
              ThuTu AS thuTu, TenDT AS tenDT, DiemToiDa AS diemToiDa
         FROM DONGTAC ORDER BY MaDe, ThuTu`,
    )
    .all() as DongTacRef[];
}

function cotDongTacTongHop(dongTacs: DongTacRef[]): DongTacRef[] {
  const dsDe = new Set(dongTacs.map((d) => d.maDe || "DE01"));
  if (dsDe.size <= 1) return dongTacs;
  const maxThuTu = Math.max(4, ...dongTacs.map((d) => d.thuTu));
  const cols: DongTacRef[] = [];
  for (let i = 1; i <= maxThuTu; i++) {
    cols.push({ maDT: `M${i}`, thuTu: i, tenDT: `Mục ${i}`, diemToiDa: 10 });
  }
  return cols;
}

export function danhSachKetQua(
  db: Db,
  nd: NguoiDungPhien,
  opts: { soKH?: string | null; maDV?: string | null; q?: string | null } = {},
): DongKetQua[] {
  const sc = applyScope(nd, { maDV: "hv.MaDV", maHV: "kq.MaHV" }, "KETQUA.XEM");
  const where: string[] = [sc.where];
  const params: unknown[] = [...sc.params];

  if (opts.soKH?.trim()) {
    where.push("kq.SoKH = ?");
    params.push(opts.soKH.trim());
  }
  if (opts.maDV?.trim()) {
    where.push("(hv.MaDV = ? OR dv.MaDVCapTren = ?)");
    params.push(opts.maDV.trim(), opts.maDV.trim());
  }
  if (opts.q?.trim()) {
    const kw = `%${opts.q.trim().toLowerCase()}%`;
    where.push("(LOWER(kq.MaHV) LIKE ? OR LOWER(hv.HoDem || ' ' || hv.Ten) LIKE ?)");
    params.push(kw, kw);
  }

  const rows = db
    .prepare(
      `SELECT kq.SoKH, kq.MaHV, hv.HoDem || ' ' || hv.Ten AS HoTen,
              hv.MaDV, dv.TenDV,
              CASE WHEN dv.CapDV = 'Lớp' THEN dv.MaDVCapTren ELSE dv.MaDV END AS MaDaiDoi,
              kq.DiemTB, kq.MaXL, xl.TenXL, kq.PhaiKTLai, kq.TrangThaiDuyet, kq.NgayDuyet, kq.MaCBDuyet,
              pc.SoPhieu, pc.MaDe, pc.MaBan, pc.NgayCham,
              gk.HoDem || ' ' || gk.Ten AS TenGK,
              tt.HoDem || ' ' || tt.Ten AS TenTT,
              mc.MaMC
         FROM KETQUA kq
         JOIN HOCVIEN hv ON hv.MaHV = kq.MaHV
         JOIN DONVI dv ON dv.MaDV = hv.MaDV
         JOIN XEPLOAI xl ON xl.MaXL = kq.MaXL
         LEFT JOIN PHIEUCHAM pc ON pc.SoKH = kq.SoKH AND pc.MaHV = kq.MaHV AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận'
         LEFT JOIN CANBO gk ON gk.MaCB = pc.MaCB
         LEFT JOIN CANBO tt ON tt.MaCB = pc.MaCBXacNhan
         LEFT JOIN MINHCHUNG mc ON mc.SoPhieu = pc.SoPhieu
        WHERE ${where.join(" AND ")}
        ORDER BY kq.SoKH DESC, kq.MaHV`,
    )
    .all(...params) as Array<{
    SoKH: string;
    MaHV: string;
    HoTen: string;
    MaDV: string;
    TenDV: string;
    MaDaiDoi: string;
    DiemTB: number;
    MaXL: string;
    TenXL: string;
    PhaiKTLai: string;
    TrangThaiDuyet: string;
    NgayDuyet: string | null;
    MaCBDuyet: string | null;
    SoPhieu: string | null;
    MaDe: string | null;
    MaBan: string | null;
    NgayCham: string | null;
    TenGK: string | null;
    TenTT: string | null;
    MaMC: string | null;
  }>;

  const dongTacs = docDanhMucDongTac(db);
  const soPhieus = [...new Set(rows.map((r) => r.SoPhieu).filter((s): s is string => !!s))];
  const ctMap = new Map<string, Map<string, { diem: number; maLoi: string | null; tenLoi: string | null }>>();

  if (soPhieus.length > 0) {
    const placeholders = soPhieus.map(() => "?").join(",");
    const cts = db
      .prepare(
        `SELECT ct.SoPhieu, ct.MaDT, ct.Diem, ct.MaLoi, l.TenLoi
           FROM CT_PHIEUCHAM ct
           LEFT JOIN LOIDONGTAC l ON l.MaLoi = ct.MaLoi
          WHERE ct.SoPhieu IN (${placeholders})`,
      )
      .all(...soPhieus) as Array<{ SoPhieu: string; MaDT: string; Diem: number; MaLoi: string | null; TenLoi: string | null }>;

    for (const c of cts) {
      let m = ctMap.get(c.SoPhieu);
      if (!m) {
        m = new Map();
        ctMap.set(c.SoPhieu, m);
      }
      m.set(c.MaDT, { diem: c.Diem, maLoi: c.MaLoi, tenLoi: c.TenLoi });
    }
  }

  const dtById = new Map(dongTacs.map((d) => [d.maDT, d]));

  return rows.map((r) => {
    const ctPhieu = r.SoPhieu ? ctMap.get(r.SoPhieu) : undefined;
    let maDeThucTe = r.MaDe ?? null;
    if (!maDeThucTe && ctPhieu && ctPhieu.size > 0) {
      const firstKey = ctPhieu.keys().next().value;
      if (firstKey) maDeThucTe = dtById.get(firstKey)?.maDe ?? null;
    }
    const dsTheoDe = maDeThucTe ? dongTacs.filter((d) => d.maDe === maDeThucTe) : dongTacs;
    const mucCuaHV = dsTheoDe.length > 0 ? dsTheoDe : dongTacs;
    const tenDe = mucCuaHV[0]?.tenDe ?? maDeThucTe ?? null;

    const diem: Record<string, number | null> = {};
    const chiTietDongTac: ChiTietDongTacKQ[] = mucCuaHV.map((dt) => {
      const hit = ctPhieu?.get(dt.maDT);
      diem[dt.maDT] = hit ? hit.diem : null;
      diem[`M${dt.thuTu}`] = hit ? hit.diem : null;
      return {
        maDT: dt.maDT,
        thuTu: dt.thuTu,
        phan: dt.phan,
        cauHoi: dt.cauHoi,
        tenDT: dt.tenDT,
        diemToiDa: dt.diemToiDa,
        diem: hit ? hit.diem : null,
        maLoi: hit?.maLoi ?? null,
        tenLoi: hit?.tenLoi ?? null,
      };
    });

    return {
      soKH: r.SoKH,
      maHV: r.MaHV,
      hoTen: r.HoTen,
      maDV: r.MaDV,
      tenDV: r.TenDV,
      maDaiDoi: r.MaDaiDoi,
      diemTB: r.DiemTB,
      maXL: r.MaXL,
      xepLoai: r.TenXL,
      phaiKTLai: r.PhaiKTLai,
      trangThaiDuyet: r.TrangThaiDuyet,
      ngayDuyet: r.NgayDuyet,
      maCBDuyet: r.MaCBDuyet,
      soPhieu: r.SoPhieu,
      maDe: maDeThucTe,
      tenDe,
      maBan: r.MaBan,
      ngayCham: r.NgayCham,
      tenGiamKhao: r.TenGK,
      tenToTruong: r.TenTT,
      maMC: r.MaMC,
      diem,
      chiTietDongTac,
    };
  });
}

export function bangKetQuaDot(
  db: Db,
  nd: NguoiDungPhien,
  opts: { soKH?: string | null; maDV?: string | null; q?: string | null } = {},
) {
  const ds = danhSachDot(db);
  const dot = opts.soKH ? ds.find((d) => d.SoKH === opts.soKH) : dotMacDinh(ds);
  if (!dot) throw khongTimThay("đợt kiểm tra");
  const soKH = dot.SoKH;

  const sc = applyScope(nd, { maDV: "hv.MaDV", maHV: "hv.MaHV" }, "KETQUA.XEM");

  const tongDuKiemTra = (
    db
      .prepare(
        `SELECT COUNT(*) AS n
           FROM CT_DSDUKIEMTRA ct
           JOIN DSDUKIEMTRA d ON d.SoDS = ct.SoDS
           JOIN HOCVIEN hv ON hv.MaHV = ct.MaHV
          WHERE d.SoKH = ? AND ct.TrangThai = 'Dự kiểm tra' AND ${sc.where}`,
      )
      .get(soKH, ...sc.params) as { n: number }
  ).n;

  const daDongBo = (
    db
      .prepare(
        `SELECT COUNT(DISTINCT pc.MaHV) AS n
           FROM PHIEUCHAM pc
           JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV
          WHERE pc.SoKH = ? AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận' AND ${sc.where}`,
      )
      .get(soKH, ...sc.params) as { n: number }
  ).n;

  const xungDot = (
    db
      .prepare(
        `SELECT COUNT(*) AS n
           FROM PHIEUCHAM pc
           JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV
          WHERE pc.SoKH = ? AND pc.TrangThai = 'Xung đột' AND ${sc.where}`,
      )
      .get(soKH, ...sc.params) as { n: number }
  ).n;

  const kqStats = db
    .prepare(
      `SELECT COUNT(*) AS tong, SUM(kq.TrangThaiDuyet = 'Đã duyệt') AS daDuyet
         FROM KETQUA kq
         JOIN HOCVIEN hv ON hv.MaHV = kq.MaHV
        WHERE kq.SoKH = ? AND ${sc.where}`,
    )
    .get(soKH, ...sc.params) as { tong: number; daDuyet: number | null };

  const soKetQua = kqStats.tong ?? 0;
  const soDaDuyet = kqStats.daDuyet ?? 0;
  const trangThaiDuyetDot: TrangThaiDuyetDot =
    soKetQua === 0 ? "chua-tinh" : soDaDuyet >= soKetQua ? "da-duyet" : "cho-duyet";

  const dsDonVi = db
    .prepare(
      `SELECT DISTINCT dd.MaDV AS maDV, dd.TenDV AS tenDV
         FROM HOCVIEN hv
         JOIN DONVI dv ON dv.MaDV = hv.MaDV
         JOIN DONVI dd ON dd.MaDV = CASE WHEN dv.CapDV = 'Lớp' THEN dv.MaDVCapTren ELSE dv.MaDV END
        WHERE ${sc.where}
        ORDER BY dd.MaDV`,
    )
    .all(...sc.params) as Array<{ maDV: string; tenDV: string }>;

  return {
    dot: {
      soKH: dot.SoKH,
      namHoc: dot.NamHoc,
      dotKT: dot.DotKT,
      tuNgay: dot.TuNgay,
      denNgay: dot.DenNgay,
      hanPhucTra: dot.HanPhucTra,
    },
    dsDot: ds.map((d) => ({ soKH: d.SoKH, nhan: `${d.SoKH} · Đợt ${d.DotKT} năm học ${d.NamHoc}` })),
    dsDonVi,
    dongTac: cotDongTacTongHop(docDanhMucDongTac(db)),
    thongKe: {
      tongDuKiemTra,
      daDongBo,
      chuaCham: Math.max(tongDuKiemTra - daDongBo, 0),
      xungDot,
      soKetQua,
      soDaDuyet,
      trangThaiDuyetDot,
    },
    danhSach: danhSachKetQua(db, nd, { soKH, maDV: opts.maDV, q: opts.q }),
  };
}

function timXepLoai(
  dsXepLoai: Array<{ MaXL: string; DiemTu: number; DiemDen: number }>,
  diemTB: number,
): string {
  for (const xl of dsXepLoai) {
    if (diemTB >= xl.DiemTu && (diemTB < xl.DiemDen || (xl.DiemDen >= 10 && diemTB <= xl.DiemDen))) {
      return xl.MaXL;
    }
  }
  return dsXepLoai[dsXepLoai.length - 1]?.MaXL ?? "XL04";
}

/** Số phiếu chưa về máy chủ của đợt (xem tinhKetQuaDot). */
export function demChoDongBo(db: Db, soKH: string): number {
  const chuaDB = (db.prepare("SELECT COUNT(*) n FROM PHIEUCHAM WHERE SoKH = ? AND DaDongBo = 0").get(soKH) as { n: number }).n;
  const dot = db.prepare("SELECT TuNgay, DenNgay FROM KEHOACH WHERE SoKH = ?").get(soKH) as { TuNgay: string; DenNgay: string } | undefined;
  const hom = todayIso();
  if (!dot || hom < dot.TuNgay || hom > dot.DenNgay) return chuaDB;
  // Chỉ xét các bàn được phân công cho đợt này (có giám khảo, hoặc đã có phiếu của đợt),
  // và chỉ lấy tín hiệu gửi từ ngày bắt đầu đợt: bàn của đợt khác hoặc tín hiệu cũ không chặn việc tính điểm.
  const dsBan = [...banCuaDot(db, soKH)];
  if (dsBan.length === 0) return chuaDB;
  const banCho = (db
    .prepare(
      `SELECT COALESCE(SUM(nk.SoLuotChoDongBo), 0) n
         FROM NHATKY_BAN nk
        WHERE nk.ThoiDiem = (SELECT MAX(x.ThoiDiem) FROM NHATKY_BAN x WHERE x.MaBan = nk.MaBan)
          AND substr(nk.ThoiDiem, 1, 10) >= ?
          AND nk.MaBan IN (${dsBan.map(() => "?").join(",")})`,
    )
    .get(dot.TuNgay, ...dsBan) as { n: number }).n;
  return chuaDB + banCho;
}

export function tinhKetQuaDot(db: Db, nd: NguoiDungPhien, soKH: string) {
  const maKH = soKH.trim();
  if (!maKH) throw duLieuSai("Thiếu số kế hoạch đợt kiểm tra");

  const kh = db.prepare("SELECT SoKH FROM KEHOACH WHERE SoKH = ?").get(maKH) as { SoKH: string } | undefined;
  if (!kh) throw khongTimThay("đợt kiểm tra");

  const soXungDot = (
    db.prepare("SELECT COUNT(*) AS n FROM PHIEUCHAM WHERE SoKH = ? AND TrangThai = 'Xung đột'").get(maKH) as { n: number }
  ).n;
  if (soXungDot > 0) {
    throw new ApiError(
      409,
      "CON_XUNG_DOT",
      `Còn ${soXungDot} phiếu xung đột chưa xử lý trong đợt ${maKH}, không thể tính điểm`,
    );
  }

  // Còn phiếu chưa về máy chủ: phiếu đánh dấu chưa đồng bộ, hoặc bàn báo còn lượt chờ gửi ở tín hiệu mới nhất
  // (chỉ tính khi đợt đang diễn ra). Tính lúc này sẽ thiếu học viên.
  const choDongBo = demChoDongBo(db, maKH);
  if (choDongBo > 0) {
    throw new ApiError(409, "CHO_DONG_BO", `Còn ${choDongBo} phiếu chờ bàn chấm gửi về máy chủ, chưa tính điểm được`);
  }

  const soDaDuyet = (
    db.prepare("SELECT COUNT(*) AS n FROM KETQUA WHERE SoKH = ? AND TrangThaiDuyet = 'Đã duyệt'").get(maKH) as { n: number }
  ).n;
  if (soDaDuyet > 0) {
    throw new ApiError(
      409,
      "DA_DUYET",
      `Kết quả đợt ${maKH} đã được duyệt và khoá, không thể tính lại`,
    );
  }

  const phieus = db
    .prepare(
      `SELECT SoPhieu, MaHV
         FROM PHIEUCHAM
        WHERE SoKH = ? AND LanKT = 1 AND TrangThai = 'Đã xác nhận'
        ORDER BY MaHV`,
    )
    .all(maKH) as Array<{ SoPhieu: string; MaHV: string }>;

  if (phieus.length === 0) {
    throw duLieuSai(`Chưa có phiếu chấm đã xác nhận nào trong đợt ${maKH}`);
  }

  const dsXepLoai = db
    .prepare("SELECT MaXL, DiemTu, DiemDen FROM XEPLOAI ORDER BY DiemTu DESC")
    .all() as Array<{ MaXL: string; DiemTu: number; DiemDen: number }>;

  const stmtCT = db.prepare(
    "SELECT ct.Diem, dt.DiemToiDa FROM CT_PHIEUCHAM ct JOIN DONGTAC dt ON dt.MaDT = ct.MaDT WHERE ct.SoPhieu = ?",
  );
  const stmtUpsert = db.prepare(
    `INSERT INTO KETQUA (SoKH, MaHV, DiemTB, MaXL, PhaiKTLai, NgayDuyet, TrangThaiDuyet, MaCBDuyet, MaKiemTra)
     VALUES (?, ?, ?, ?, ?, NULL, 'Chờ duyệt', NULL, ?)
     ON CONFLICT(SoKH, MaHV) DO UPDATE SET
       DiemTB = excluded.DiemTB,
       MaXL = excluded.MaXL,
       PhaiKTLai = excluded.PhaiKTLai,
       NgayDuyet = NULL,
       TrangThaiDuyet = 'Chờ duyệt',
       MaCBDuyet = NULL,
       MaKiemTra = excluded.MaKiemTra`,
  );

  let soKetQua = 0;
  db.transaction(() => {
    for (const p of phieus) {
      const cts = stmtCT.all(p.SoPhieu) as Array<{ Diem: number; DiemToiDa: number }>;
      if (cts.length === 0) continue;
      const tong = cts.reduce((s, c) => s + c.Diem, 0);
      const tongMax = cts.reduce((s, c) => s + c.DiemToiDa, 0);
      const diemTB =
        tongMax > 0 && tongMax <= 10.01
          ? Math.round(tong * 100) / 100
          : Math.round((tong / cts.length) * 100) / 100;
      const maXL = timXepLoai(dsXepLoai, diemTB);
      const phaiKTLai = maXL === "XL04" ? "C" : "K";
      const maKiemTra = maKiemTraKetQua(maKH, p.MaHV, diemTB, maXL, phaiKTLai, "Chờ duyệt");
      stmtUpsert.run(maKH, p.MaHV, diemTB, maXL, phaiKTLai, maKiemTra);
      soKetQua++;
    }
    ghiThayDoi(
      db,
      "KETQUA",
      maKH,
      "TinhDiem",
      null,
      `soKetQua=${soKetQua}`,
      nd.maND,
      "Tính ĐTB và xếp loại đợt kiểm tra",
    );
  })();

  return { soKH: maKH, soKetQua, trangThaiDuyetDot: "cho-duyet" as TrangThaiDuyetDot };
}

export function duyetKetQuaDot(db: Db, nd: NguoiDungPhien, soKH: string) {
  const maKH = soKH.trim();
  if (!maKH) throw duLieuSai("Thiếu số kế hoạch đợt kiểm tra");

  const kh = db.prepare("SELECT SoKH FROM KEHOACH WHERE SoKH = ?").get(maKH) as { SoKH: string } | undefined;
  if (!kh) throw khongTimThay("đợt kiểm tra");

  const soXungDot = (
    db.prepare("SELECT COUNT(*) AS n FROM PHIEUCHAM WHERE SoKH = ? AND TrangThai = 'Xung đột'").get(maKH) as { n: number }
  ).n;
  if (soXungDot > 0) {
    throw new ApiError(409, "CON_XUNG_DOT", `Còn ${soXungDot} phiếu xung đột chưa xử lý, không thể duyệt kết quả`);
  }

  const choDuyet = db
    .prepare(
      `SELECT SoKH, MaHV, DiemTB, MaXL, PhaiKTLai
         FROM KETQUA
        WHERE SoKH = ? AND TrangThaiDuyet = 'Chờ duyệt'`,
    )
    .all(maKH) as Array<{ SoKH: string; MaHV: string; DiemTB: number; MaXL: string; PhaiKTLai: string }>;

  if (choDuyet.length === 0) {
    const daDuyet = (
      db.prepare("SELECT COUNT(*) AS n FROM KETQUA WHERE SoKH = ? AND TrangThaiDuyet = 'Đã duyệt'").get(maKH) as { n: number }
    ).n;
    if (daDuyet > 0) {
      throw new ApiError(409, "DA_DUYET", `Kết quả đợt ${maKH} đã được duyệt trước đó`);
    }
    throw duLieuSai(`Chưa có kết quả tính điểm nào để duyệt cho đợt ${maKH}`);
  }

  const ngayDuyet = todayIso();
  const maCBDuyet = nd.maCB ?? null;
  const stmtUpd = db.prepare(
    `UPDATE KETQUA
        SET TrangThaiDuyet = 'Đã duyệt', NgayDuyet = ?, MaCBDuyet = ?, MaKiemTra = ?
      WHERE SoKH = ? AND MaHV = ?`,
  );

  db.transaction(() => {
    for (const r of choDuyet) {
      const mkt = maKiemTraKetQua(r.SoKH, r.MaHV, r.DiemTB, r.MaXL, r.PhaiKTLai, "Đã duyệt");
      stmtUpd.run(ngayDuyet, maCBDuyet, mkt, r.SoKH, r.MaHV);
    }
    ghiThayDoi(
      db,
      "KETQUA",
      maKH,
      "DuyetKetQua",
      "Chờ duyệt",
      `Đã duyệt (${choDuyet.length} học viên)`,
      nd.maND,
      "Duyệt kết quả đợt kiểm tra MB03",
    );
  })();

  return {
    soKH: maKH,
    soDaDuyet: choDuyet.length,
    ngayDuyet,
    trangThaiDuyetDot: "da-duyet" as TrangThaiDuyetDot,
  };
}
