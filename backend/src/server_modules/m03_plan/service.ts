/**
 * M03 Kế hoạch: MC-1 Đợt kiểm tra (MB01 rút gọn). Mục 5 (MC-1), 6A.4 PR-02.
 * Phân công giám khảo cho bàn làm thủ công như báo cáo (6A.1); MC-1 chỉ chọn bàn và bãi cho đợt.
 */
import { ghiThayDoi, nowIso, todayIso } from "../../core/audit.js";
import type { NguoiDungPhien } from "../../core/auth.js";
import type { Db } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";

export type DotInput = {
  soKH: string;
  namHoc: string;
  dotKT: number;
  tuNgay: string;
  denNgay: string;
  hanPhucTra: string;
  dsBan?: Array<{ maBan: string; maBai: string }>;
};

const NGAY = /^\d{4}-\d{2}-\d{2}$/;
const NAM_HOC = /^\d{4}-\d{4}$/;

export function kiemDot(b: unknown, taoMoi: boolean): DotInput {
  const x = (b ?? {}) as Record<string, unknown>;
  const s = (k: string) => (typeof x[k] === "string" ? (x[k] as string).trim() : "");
  const d: DotInput = {
    soKH: s("soKH"),
    namHoc: s("namHoc"),
    dotKT: Number(x.dotKT),
    tuNgay: s("tuNgay"),
    denNgay: s("denNgay"),
    hanPhucTra: s("hanPhucTra"),
    dsBan: Array.isArray(x.dsBan) ? (x.dsBan as Array<{ maBan: string; maBai: string }>) : undefined,
  };
  if (taoMoi && !/^[A-Z0-9]{3,20}$/.test(d.soKH)) throw duLieuSai("Số kế hoạch gồm 3–20 chữ in hoa hoặc số, ví dụ KH2602");
  if (!NAM_HOC.test(d.namHoc) || Number(d.namHoc.slice(5)) !== Number(d.namHoc.slice(0, 4)) + 1) throw duLieuSai("Năm học có dạng 2026-2027");
  if (!Number.isInteger(d.dotKT) || d.dotKT < 1 || d.dotKT > 9) throw duLieuSai("Đợt kiểm tra là số từ 1 đến 9");
  for (const [k, ten] of [["tuNgay", "Từ ngày"], ["denNgay", "Đến ngày"], ["hanPhucTra", "Hạn phúc tra"]] as const) {
    if (!NGAY.test(d[k]) || Number.isNaN(Date.parse(d[k]))) throw duLieuSai(`${ten} không hợp lệ`);
  }
  if (d.tuNgay > d.denNgay) throw duLieuSai("Từ ngày phải trước hoặc bằng đến ngày");
  if (d.denNgay > d.hanPhucTra) throw duLieuSai("Hạn phúc tra phải sau hoặc bằng ngày kết thúc kiểm tra");
  return d;
}

export function dsDot(db: Db) {
  return db
    .prepare(
      `SELECT kh.SoKH AS soKH, kh.NamHoc AS namHoc, kh.DotKT AS dotKT, kh.TuNgay AS tuNgay, kh.DenNgay AS denNgay,
              kh.HanPhucTra AS hanPhucTra, kh.NgayLap AS ngayLap,
              (SELECT COUNT(*) FROM PHIEUCHAM pc WHERE pc.SoKH = kh.SoKH) AS soPhieu,
              (SELECT COUNT(*) FROM KETQUA k WHERE k.SoKH = kh.SoKH) AS soKetQua
         FROM KEHOACH kh ORDER BY kh.TuNgay DESC`,
    )
    .all() as Array<{ soKH: string; soPhieu: number; soKetQua: number } & Record<string, unknown>>;
}

export function chiTietDot(db: Db, soKH: string) {
  const dot = db
    .prepare(
      `SELECT kh.SoKH AS soKH, kh.NamHoc AS namHoc, kh.DotKT AS dotKT, kh.TuNgay AS tuNgay, kh.DenNgay AS denNgay,
              kh.HanPhucTra AS hanPhucTra, kh.NgayLap AS ngayLap, cb.HoDem || ' ' || cb.Ten AS nguoiLap,
              (SELECT COUNT(*) FROM PHIEUCHAM pc WHERE pc.SoKH = kh.SoKH) AS soPhieu
         FROM KEHOACH kh JOIN CANBO cb ON cb.MaCB = kh.MaCBLap WHERE kh.SoKH = ?`,
    )
    .get(soKH) as ({ soPhieu: number } & Record<string, unknown>) | undefined;
  if (!dot) throw khongTimThay("đợt kiểm tra");
  return { ...dot, khoaSua: dot.soPhieu > 0, dsBan: dsBan(db), dsBai: dsBai(db) };
}

export const dsBan = (db: Db) =>
  db.prepare("SELECT b.MaBan AS maBan, b.MaBai AS maBai, k.TenBai AS tenBai FROM BANCHAM b JOIN BAIKIEMTRA k ON k.MaBai = b.MaBai ORDER BY b.MaBan").all() as Array<{ maBan: string; maBai: string; tenBai: string }>;
export const dsBai = (db: Db) =>
  db.prepare("SELECT MaBai AS maBai, TenBai AS tenBai, DiaDiem AS diaDiem, SoBanChuKhao AS soBan FROM BAIKIEMTRA ORDER BY MaBai").all();

/** Gán bãi cho bàn (BANCHAM.MaBai), ghi NHATKY_THAYDOI mỗi thay đổi. */
function capNhatBan(db: Db, nd: NguoiDungPhien, soKH: string, ds: DotInput["dsBan"]): void {
  if (!ds) return;
  const banCu = new Map(dsBan(db).map((b) => [b.maBan, b.maBai]));
  const baiCo = new Set((dsBai(db) as Array<{ maBai: string }>).map((b) => b.maBai));
  for (const b of ds) {
    if (!banCu.has(b.maBan)) throw duLieuSai(`Không có bàn ${b.maBan}`);
    if (!baiCo.has(b.maBai)) throw duLieuSai(`Không có bãi ${b.maBai}`);
    if (banCu.get(b.maBan) !== b.maBai) {
      db.prepare("UPDATE BANCHAM SET MaBai = ? WHERE MaBan = ?").run(b.maBai, b.maBan);
      ghiThayDoi(db, "BANCHAM", b.maBan, "MaBai", banCu.get(b.maBan), b.maBai, nd.maND, soKH);
    }
  }
}

function loiSqlite(e: unknown): never {
  const m = (e as { code?: string; message?: string }) ?? {};
  if (m.code === "SQLITE_CONSTRAINT_UNIQUE" || m.code === "SQLITE_CONSTRAINT_PRIMARYKEY") {
    throw new ApiError(409, "TRUNG_DOT", "Đã có đợt kiểm tra trùng số kế hoạch hoặc trùng năm học và đợt");
  }
  if (m.code === "SQLITE_CONSTRAINT_CHECK") throw duLieuSai("Ngày phải theo thứ tự: từ ngày ≤ đến ngày ≤ hạn phúc tra");
  throw e;
}

export function taoDot(db: Db, nd: NguoiDungPhien, d: DotInput) {
  if (!nd.maCB) throw new ApiError(403, "KHONG_CO_QUYEN", "Chỉ tài khoản cán bộ được lập đợt");
  try {
    db.transaction(() => {
      db.prepare(
        `INSERT INTO KEHOACH (SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap, NguoiTao, ThoiDiemTao)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
      ).run(d.soKH, todayIso(), d.namHoc, d.dotKT, d.tuNgay, d.denNgay, d.hanPhucTra, nd.maCB, nd.maND, nowIso());
      ghiThayDoi(db, "KEHOACH", d.soKH, "*", null, `${d.namHoc} đợt ${d.dotKT}: ${d.tuNgay} → ${d.denNgay}, hạn ${d.hanPhucTra}`, nd.maND, "Lập đợt");
      capNhatBan(db, nd, d.soKH, d.dsBan);
    })();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    loiSqlite(e);
  }
  return chiTietDot(db, d.soKH);
}

export function suaDot(db: Db, nd: NguoiDungPhien, soKH: string, d: DotInput) {
  const cu = db.prepare("SELECT NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra FROM KEHOACH WHERE SoKH = ?").get(soKH) as Record<string, string | number> | undefined;
  if (!cu) throw khongTimThay("đợt kiểm tra");
  const soPhieu = (db.prepare("SELECT COUNT(*) n FROM PHIEUCHAM WHERE SoKH = ?").get(soKH) as { n: number }).n;
  if (soPhieu > 0) throw new ApiError(409, "DA_CO_PHIEU", "Đợt đã có phiếu chấm, không sửa được kế hoạch");
  const moi: Record<string, string | number> = { NamHoc: d.namHoc, DotKT: d.dotKT, TuNgay: d.tuNgay, DenNgay: d.denNgay, HanPhucTra: d.hanPhucTra };
  try {
    db.transaction(() => {
      db.prepare(
        "UPDATE KEHOACH SET NamHoc = ?, DotKT = ?, TuNgay = ?, DenNgay = ?, HanPhucTra = ?, NguoiSua = ?, ThoiDiemSua = ? WHERE SoKH = ?",
      ).run(d.namHoc, d.dotKT, d.tuNgay, d.denNgay, d.hanPhucTra, nd.maND, nowIso(), soKH);
      for (const k of Object.keys(moi)) if (String(cu[k]) !== String(moi[k])) ghiThayDoi(db, "KEHOACH", soKH, k, cu[k], moi[k], nd.maND, "Sửa đợt");
      capNhatBan(db, nd, soKH, d.dsBan);
    })();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    loiSqlite(e);
  }
  return chiTietDot(db, soKH);
}
