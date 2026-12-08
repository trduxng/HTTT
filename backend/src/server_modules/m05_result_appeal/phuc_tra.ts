/**
 * PR-10 Phúc tra (QT02, tiến trình 01.02.01 – 01.02.04 của báo cáo). Chỉ chạy khi HTTT_PHAM_VI=day-du; ở chế độ
 * thử nghiệm mọi đường dẫn /phuc-tra trả 404 (báo cáo: "mã nguồn có sẵn nhưng ẩn").
 *
 * - Học viên nộp đơn MB04 từ MC-5 (PHUCTRA.NOP, ChiCuaMinh): máy áp ngay bảng quyết định R1–R4.
 * - Trợ lý xét lại đơn (PHUCTRA.XET) và lập phiếu trả lời MB05 với điểm giám khảo phúc tra chấm lại.
 * - Điều chỉnh: ghi PHIEUTRALOI + CT_PHIEUTRALOI, đơn "Đã xử lý", rồi mới sửa KETQUA (thứ tự này để qua trigger 017),
 *   tất cả trong một giao dịch, có NHATKY_THAYDOI.
 *
 * Bảng quyết định (báo cáo, mục 01.02.01) và một điều kiện tiếp nhận của kế hoạch PR-10:
 *   R0  đơn chưa có xác nhận của chỉ huy đơn vị               → Không xem xét
 *   R1  ngày nộp > hạn phúc tra trên kế hoạch                   → Không xem xét (quá hạn)
 *   R2  động tác không có điểm trong kết quả đã công bố         → Không xem xét (không thuộc nội dung)
 *   R3  học viên đã phúc tra động tác này trong đợt             → Không xem xét (đã phúc tra)
 *   R4  qua cả ba điều kiện                                     → Chờ phúc tra
 */
import { ghiThayDoi, todayIso } from "../../core/audit.js";
import { applyScope, type NguoiDungPhien } from "../../core/auth.js";
import { maKiemTraKetQua } from "../../core/crypto.js";
import type { Db } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";
import { dsDongTac, lamTron2, timXepLoai } from "./service.js";

export const CHUA_XAC_NHAN = "Chưa xác nhận";

type Dot = { SoKH: string; HanPhucTra: string; TuNgay: string; DenNgay: string };
type Don = {
  SoDon: string; SoKH: string; MaHV: string; NgayNop: string; XacNhanDonVi: string; TrangThai: string; LyDoKhongXet: string | null;
};

export type KiemTraQuyTac = { ma: "R0" | "R1" | "R2" | "R3"; noiDung: string; dat: boolean; chiTiet?: string };

/* ---------------- Điểm đang có hiệu lực ---------------- */

/** Phiếu đã xác nhận dùng để tính kết quả (LanKT lớn nhất), kèm giám khảo lần chấm đó. */
function phieuTinh(db: Db, soKH: string, maHV: string) {
  return db
    .prepare(
      `SELECT SoPhieu, MaCB FROM PHIEUCHAM WHERE SoKH = ? AND MaHV = ? AND TrangThai = 'Đã xác nhận'
        ORDER BY LanKT DESC LIMIT 1`,
    )
    .get(soKH, maHV) as { SoPhieu: string; MaCB: string } | undefined;
}

/**
 * Điểm từng động tác đang có hiệu lực: điểm trên phiếu chấm, đè bằng DiemMoi của các phiếu trả lời "Điều chỉnh" trước đó
 * (CT_PHIEUCHAM đã khoá sau xác nhận nên điểm sau phúc tra chỉ nằm ở CT_PHIEUTRALOI).
 */
export function diemHieuLuc(db: Db, soKH: string, maHV: string): Map<string, number> {
  const p = phieuTinh(db, soKH, maHV);
  const m = new Map<string, number>();
  if (!p) return m;
  for (const r of db.prepare("SELECT MaDT, Diem FROM CT_PHIEUCHAM WHERE SoPhieu = ?").all(p.SoPhieu) as Array<{ MaDT: string; Diem: number }>) {
    m.set(r.MaDT, r.Diem);
  }
  const dc = db
    .prepare(
      `SELECT ct.MaDT, ct.DiemMoi FROM CT_PHIEUTRALOI ct JOIN PHIEUTRALOI ptl ON ptl.SoPTL = ct.SoPTL JOIN DONPHUCTRA d ON d.SoDon = ptl.SoDon
        WHERE d.SoKH = ? AND d.MaHV = ? AND ptl.KetLuan = 'Điều chỉnh' ORDER BY ptl.NgayLap, ptl.SoPTL`,
    )
    .all(soKH, maHV) as Array<{ MaDT: string; DiemMoi: number }>;
  for (const r of dc) m.set(r.MaDT, r.DiemMoi);
  return m;
}

/* ---------------- Bảng quyết định ---------------- */

/** Áp R0–R3 cho một đơn (đơn hiện tại không tính vào điều kiện "đã phúc tra"). */
export function apQuyTac(db: Db, don: Pick<Don, "SoDon" | "SoKH" | "MaHV" | "NgayNop" | "XacNhanDonVi">, maDTs: string[]) {
  const dot = db.prepare("SELECT SoKH, HanPhucTra, TuNgay, DenNgay FROM KEHOACH WHERE SoKH = ?").get(don.SoKH) as Dot | undefined;
  if (!dot) throw khongTimThay("đợt kiểm tra");
  const kq = db.prepare("SELECT TrangThaiDuyet FROM KETQUA WHERE SoKH = ? AND MaHV = ?").get(don.SoKH, don.MaHV) as
    | { TrangThaiDuyet: string } | undefined;
  const diem = kq?.TrangThaiDuyet === "Đã duyệt" ? diemHieuLuc(db, don.SoKH, don.MaHV) : new Map<string, number>();
  const khongCoDiem = maDTs.filter((dt) => !diem.has(dt));
  const daPhucTra = (db
    .prepare(
      `SELECT DISTINCT ct.MaDT FROM CT_DONPHUCTRA ct JOIN DONPHUCTRA d ON d.SoDon = ct.SoDon
        WHERE d.SoKH = ? AND d.MaHV = ? AND d.SoDon <> ? AND d.TrangThai IN ('Chờ phúc tra', 'Đã xử lý')`,
    )
    .all(don.SoKH, don.MaHV, don.SoDon) as Array<{ MaDT: string }>)
    .map((r) => r.MaDT)
    .filter((dt) => maDTs.includes(dt));

  const ds: KiemTraQuyTac[] = [
    {
      ma: "R0", noiDung: "Đơn có xác nhận của chỉ huy đơn vị",
      dat: !!don.XacNhanDonVi.trim() && don.XacNhanDonVi !== CHUA_XAC_NHAN,
    },
    {
      ma: "R1", noiDung: "Ngày nộp đơn không quá hạn phúc tra trên kế hoạch",
      dat: don.NgayNop <= dot.HanPhucTra, chiTiet: `Nộp ${don.NgayNop}, hạn ${dot.HanPhucTra}`,
    },
    {
      ma: "R2", noiDung: "Động tác đề nghị có điểm trong kết quả đã công bố",
      dat: khongCoDiem.length === 0, chiTiet: khongCoDiem.length ? `Không có điểm: ${khongCoDiem.join(", ")}` : undefined,
    },
    {
      ma: "R3", noiDung: "Học viên chưa phúc tra động tác này trong đợt",
      dat: daPhucTra.length === 0, chiTiet: daPhucTra.length ? `Đã phúc tra: ${daPhucTra.join(", ")}` : undefined,
    },
  ];
  const LY_DO: Record<KiemTraQuyTac["ma"], string> = {
    R0: "Đơn chưa có xác nhận của chỉ huy đơn vị",
    R1: "Đơn nộp quá hạn phúc tra",
    R2: "Động tác đề nghị không thuộc nội dung đã kiểm tra hoặc chưa có kết quả công bố",
    R3: "Học viên đã phúc tra động tác này trong đợt",
  };
  const truot = ds.find((q) => !q.dat);
  return {
    quyTac: ds,
    trangThai: truot ? "Không xem xét" : "Chờ phúc tra",
    lyDo: truot ? LY_DO[truot.ma] : null,
  };
}

/* ---------------- Nộp đơn (MB04) ---------------- */

function soDonMoi(db: Db, soKH: string): string {
  const goc = `DPT${soKH.slice(2)}-`;
  const r = db.prepare("SELECT SoDon FROM DONPHUCTRA WHERE SoDon LIKE ? ORDER BY SoDon DESC LIMIT 1").get(`${goc}%`) as { SoDon: string } | undefined;
  const n = r ? Number(r.SoDon.slice(goc.length)) + 1 : 1;
  return `${goc}${String(n).padStart(4, "0")}`;
}

export type NopDon = { soKH?: unknown; xacNhanDonVi?: unknown; dongTac?: unknown };

export function nopDon(db: Db, nd: NguoiDungPhien, body: NopDon) {
  if (!nd.maHV) throw new ApiError(403, "KHONG_CO_QUYEN", "Chỉ học viên nộp đơn phúc tra");
  const soKH = typeof body.soKH === "string" ? body.soKH.trim() : "";
  if (!soKH) throw duLieuSai("Chưa chọn đợt kiểm tra");
  const xacNhan = typeof body.xacNhanDonVi === "string" && body.xacNhanDonVi.trim() ? body.xacNhanDonVi.trim().slice(0, 50) : CHUA_XAC_NHAN;
  const ds = Array.isArray(body.dongTac) ? body.dongTac : [];
  const hopLe = new Set(dsDongTac(db).map((d) => d.maDT));
  const dongTac: Array<{ maDT: string; lyDo: string }> = [];
  for (const x of ds as Array<Record<string, unknown>>) {
    const maDT = typeof x?.maDT === "string" ? x.maDT : "";
    const lyDo = typeof x?.lyDo === "string" ? x.lyDo.trim() : "";
    if (!hopLe.has(maDT)) throw duLieuSai(`Động tác ${maDT || "(trống)"} không có trong danh mục`);
    if (!lyDo) throw duLieuSai("Mỗi động tác đề nghị phải ghi lý do");
    if (dongTac.some((d) => d.maDT === maDT)) throw duLieuSai(`Động tác ${maDT} bị ghi hai lần`);
    dongTac.push({ maDT, lyDo: lyDo.slice(0, 200) });
  }
  if (dongTac.length === 0) throw duLieuSai("Chọn ít nhất một động tác đề nghị phúc tra");
  if (!db.prepare("SELECT 1 FROM KEHOACH WHERE SoKH = ?").get(soKH)) throw khongTimThay("đợt kiểm tra");

  return db.transaction(() => {
    const soDon = soDonMoi(db, soKH);
    const ngayNop = todayIso();
    const xet = apQuyTac(db, { SoDon: soDon, SoKH: soKH, MaHV: nd.maHV!, NgayNop: ngayNop, XacNhanDonVi: xacNhan }, dongTac.map((d) => d.maDT));
    db.prepare(
      `INSERT INTO DONPHUCTRA (SoDon, SoKH, MaHV, NgayNop, XacNhanDonVi, TrangThai, LyDoKhongXet, NguoiTao, ThoiDiemTao)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`,
    ).run(soDon, soKH, nd.maHV, ngayNop, xacNhan, xet.trangThai, xet.lyDo, nd.maND);
    const ins = db.prepare("INSERT INTO CT_DONPHUCTRA (SoDon, MaDT, LyDoDeNghi) VALUES (?, ?, ?)");
    for (const d of dongTac) ins.run(soDon, d.maDT, d.lyDo);
    ghiThayDoi(db, "DONPHUCTRA", soDon, "TrangThai", null, xet.trangThai, nd.maND, "MB04 Nộp đơn đề nghị phúc tra");
    return { soDon, ngayNop, ...xet };
  })();
}

/* ---------------- Danh sách, chi tiết ---------------- */

export function danhSachDon(db: Db, nd: NguoiDungPhien, loc: { soKH?: string; trangThai?: string }) {
  const quyen = nd.quyen.has("PHUCTRA.XET") ? "PHUCTRA.XET" : "PHUCTRA.NOP";
  const sc = applyScope(nd, { maDV: "hv.MaDV", maHV: "d.MaHV" }, quyen);
  const dk = [sc.where];
  const p: unknown[] = [...sc.params];
  if (loc.soKH) {
    dk.push("d.SoKH = ?");
    p.push(loc.soKH);
  }
  if (loc.trangThai) {
    dk.push("d.TrangThai = ?");
    p.push(loc.trangThai);
  }
  return db
    .prepare(
      `SELECT d.SoDon AS soDon, d.SoKH AS soKH, d.MaHV AS maHV, hv.HoDem || ' ' || hv.Ten AS hoTen, hv.MaDV AS maDV,
              d.NgayNop AS ngayNop, d.TrangThai AS trangThai, d.LyDoKhongXet AS lyDoKhongXet,
              (SELECT GROUP_CONCAT(dt.TenDT, ', ') FROM CT_DONPHUCTRA ct JOIN DONGTAC dt ON dt.MaDT = ct.MaDT WHERE ct.SoDon = d.SoDon) AS dongTac,
              ptl.SoPTL AS soPTL, ptl.KetLuan AS ketLuan
         FROM DONPHUCTRA d JOIN HOCVIEN hv ON hv.MaHV = d.MaHV LEFT JOIN PHIEUTRALOI ptl ON ptl.SoDon = d.SoDon
        WHERE ${dk.join(" AND ")}
        ORDER BY CASE d.TrangThai WHEN 'Chờ phúc tra' THEN 0 WHEN 'Không xem xét' THEN 1 ELSE 2 END, d.NgayNop DESC, d.SoDon DESC`,
    )
    .all(...p);
}

function layDon(db: Db, nd: NguoiDungPhien, soDon: string): Don {
  const quyen = nd.quyen.has("PHUCTRA.XET") ? "PHUCTRA.XET" : "PHUCTRA.NOP";
  const sc = applyScope(nd, { maDV: "hv.MaDV", maHV: "d.MaHV" }, quyen);
  const don = db
    .prepare(`SELECT d.* FROM DONPHUCTRA d JOIN HOCVIEN hv ON hv.MaHV = d.MaHV WHERE d.SoDon = ? AND ${sc.where}`)
    .get(soDon, ...sc.params) as Don | undefined;
  if (!don) throw khongTimThay("đơn phúc tra");
  return don;
}

/** Chi tiết đơn cho MC-6: thông tin học viên, động tác (điểm đã công bố), giám khảo lần chấm, quy tắc, phiếu trả lời. */
export function chiTietDon(db: Db, nd: NguoiDungPhien, soDon: string) {
  const don = layDon(db, nd, soDon);
  const ct = db.prepare("SELECT MaDT, LyDoDeNghi FROM CT_DONPHUCTRA WHERE SoDon = ?").all(soDon) as Array<{ MaDT: string; LyDoDeNghi: string }>;
  const dt = new Map(dsDongTac(db).map((d) => [d.maDT, d]));
  const toiDa = new Map((db.prepare("SELECT MaDT, DiemToiDa FROM DONGTAC").all() as Array<{ MaDT: string; DiemToiDa: number }>).map((r) => [r.MaDT, r.DiemToiDa]));
  const hv = db
    .prepare("SELECT hv.MaHV AS maHV, hv.HoDem || ' ' || hv.Ten AS hoTen, d.TenDV AS donVi FROM HOCVIEN hv JOIN DONVI d ON d.MaDV = hv.MaDV WHERE hv.MaHV = ?")
    .get(don.MaHV);
  const dot = db.prepare("SELECT SoKH AS soKH, HanPhucTra AS hanPhucTra FROM KEHOACH WHERE SoKH = ?").get(don.SoKH);
  const p = phieuTinh(db, don.SoKH, don.MaHV);
  const gk = p ? db.prepare("SELECT MaCB AS maCB, HoDem || ' ' || Ten AS hoTen FROM CANBO WHERE MaCB = ?").get(p.MaCB) : null;
  // Điểm "đã công bố" tính tới trước phiếu trả lời của chính đơn này.
  const ptl = db
    .prepare(
      `SELECT ptl.SoPTL AS soPTL, ptl.NgayLap AS ngayLap, ptl.KetLuan AS ketLuan, ptl.MaCBPhucTra AS maCBPhucTra,
              cb.HoDem || ' ' || cb.Ten AS giamKhaoPhucTra
         FROM PHIEUTRALOI ptl LEFT JOIN CANBO cb ON cb.MaCB = ptl.MaCBPhucTra WHERE ptl.SoDon = ?`,
    )
    .get(soDon) as { soPTL: string } | undefined;
  const ctPTL = ptl
    ? new Map((db.prepare("SELECT MaDT, DiemCu, DiemMoi FROM CT_PHIEUTRALOI WHERE SoPTL = ?").all(ptl.soPTL) as Array<{ MaDT: string; DiemCu: number; DiemMoi: number }>).map((r) => [r.MaDT, r]))
    : new Map<string, { DiemCu: number; DiemMoi: number }>();
  const diem = diemHieuLuc(db, don.SoKH, don.MaHV);
  const kq = db.prepare("SELECT DiemTB AS diemTB, xl.TenXL AS xepLoai, TrangThaiDuyet AS trangThaiDuyet FROM KETQUA kq JOIN XEPLOAI xl ON xl.MaXL = kq.MaXL WHERE SoKH = ? AND MaHV = ?").get(don.SoKH, don.MaHV) ?? null;
  const xet = don.TrangThai === "Đã xử lý" ? null : apQuyTac(db, don, ct.map((c) => c.MaDT));
  return {
    don: {
      soDon: don.SoDon, soKH: don.SoKH, ngayNop: don.NgayNop, xacNhanDonVi: don.XacNhanDonVi, trangThai: don.TrangThai, lyDoKhongXet: don.LyDoKhongXet,
    },
    dot,
    hocVien: hv,
    ketQua: kq,
    giamKhaoLan1: gk,
    dongTac: ct.map((c) => ({
      maDT: c.MaDT,
      tenDT: dt.get(c.MaDT)?.tenDT ?? c.MaDT,
      diemToiDa: toiDa.get(c.MaDT) ?? 10,
      lyDo: c.LyDoDeNghi,
      diemCongBo: ctPTL.get(c.MaDT)?.DiemCu ?? diem.get(c.MaDT) ?? null,
      diemMoi: ctPTL.get(c.MaDT)?.DiemMoi ?? null,
    })),
    quyTac: xet?.quyTac ?? null,
    phieuTraLoi: ptl ?? null,
  };
}

/* ---------------- Xét đơn (01.02.01) ---------------- */

/** Trợ lý xét lại đơn chưa có phiếu trả lời: áp lại R0–R3, ghi trạng thái mới nếu đổi. */
export function xetDon(db: Db, nd: NguoiDungPhien, soDon: string, xacNhanDonVi?: unknown) {
  const don = layDon(db, nd, soDon);
  if (db.prepare("SELECT 1 FROM PHIEUTRALOI WHERE SoDon = ?").get(soDon)) {
    throw new ApiError(409, "DA_CO_PHIEU_TRA_LOI", "Đơn đã có phiếu trả lời, không xét lại được");
  }
  const xn = typeof xacNhanDonVi === "string" && xacNhanDonVi.trim() ? xacNhanDonVi.trim().slice(0, 50) : don.XacNhanDonVi;
  const maDTs = (db.prepare("SELECT MaDT FROM CT_DONPHUCTRA WHERE SoDon = ?").all(soDon) as Array<{ MaDT: string }>).map((r) => r.MaDT);
  const xet = apQuyTac(db, { ...don, XacNhanDonVi: xn }, maDTs);
  db.transaction(() => {
    db.prepare(
      "UPDATE DONPHUCTRA SET XacNhanDonVi = ?, TrangThai = ?, LyDoKhongXet = ?, NguoiSua = ?, ThoiDiemSua = datetime('now', 'localtime') WHERE SoDon = ?",
    ).run(xn, xet.trangThai, xet.lyDo, nd.maND, soDon);
    if (xn !== don.XacNhanDonVi) ghiThayDoi(db, "DONPHUCTRA", soDon, "XacNhanDonVi", don.XacNhanDonVi, xn, nd.maND, "MC-6 Xét đơn");
    if (xet.trangThai !== don.TrangThai) ghiThayDoi(db, "DONPHUCTRA", soDon, "TrangThai", don.TrangThai, xet.trangThai, nd.maND, "MC-6 Xét đơn (R0–R3)");
  })();
  return { soDon, ...xet };
}

/* ---------------- Phiếu trả lời MB05 (01.02.03, 01.02.04) ---------------- */

export type LapPhieu = { maCBPhucTra?: unknown; diemMoi?: unknown };

function soPTLMoi(db: Db, soDon: string): string {
  return `PTL${soDon.slice(3)}`;
}

export function lapPhieuTraLoi(db: Db, nd: NguoiDungPhien, soDon: string, body: LapPhieu) {
  const don = layDon(db, nd, soDon);
  if (db.prepare("SELECT 1 FROM PHIEUTRALOI WHERE SoDon = ?").get(soDon)) {
    throw new ApiError(409, "DA_CO_PHIEU_TRA_LOI", "Đơn này đã có phiếu trả lời");
  }
  const soPTL = soPTLMoi(db, soDon);
  const ngay = todayIso();

  // Đơn không xem xét: phiếu trả lời chỉ ghi kết luận chung, không có điểm.
  if (don.TrangThai === "Không xem xét") {
    db.transaction(() => {
      db.prepare(
        "INSERT INTO PHIEUTRALOI (SoPTL, SoDon, NgayLap, MaCBPhucTra, KetLuan, NguoiTao, ThoiDiemTao) VALUES (?, ?, ?, NULL, 'Không xem xét', ?, datetime('now', 'localtime'))",
      ).run(soPTL, soDon, ngay, nd.maND);
      ghiThayDoi(db, "PHIEUTRALOI", soPTL, "KetLuan", null, "Không xem xét", nd.maND, `MB05 trả lời đơn ${soDon}`);
    })();
    return { soPTL, soDon, ketLuan: "Không xem xét", ketQua: null };
  }
  if (don.TrangThai !== "Chờ phúc tra") throw new ApiError(409, "SAI_TRANG_THAI", "Đơn không ở trạng thái chờ phúc tra");

  const maCB = typeof body.maCBPhucTra === "string" ? body.maCBPhucTra.trim() : "";
  if (!maCB) throw duLieuSai("Chưa chọn giám khảo phúc tra");
  if (!db.prepare("SELECT 1 FROM CANBO WHERE MaCB = ?").get(maCB)) throw duLieuSai("Giám khảo phúc tra không có trong danh mục cán bộ");
  const p = phieuTinh(db, don.SoKH, don.MaHV);
  if (!p) throw new ApiError(409, "KHONG_CO_PHIEU", "Học viên không có phiếu chấm đã xác nhận trong đợt");
  if (p.MaCB === maCB) throw new ApiError(409, "TRUNG_GIAM_KHAO", "Giám khảo phúc tra phải khác giám khảo đã chấm lần đầu");

  const maDTs = (db.prepare("SELECT MaDT FROM CT_DONPHUCTRA WHERE SoDon = ?").all(soDon) as Array<{ MaDT: string }>).map((r) => r.MaDT);
  const toiDa = new Map((db.prepare("SELECT MaDT, DiemToiDa FROM DONGTAC").all() as Array<{ MaDT: string; DiemToiDa: number }>).map((r) => [r.MaDT, r.DiemToiDa]));
  const nhap = new Map<string, number>();
  for (const x of (Array.isArray(body.diemMoi) ? body.diemMoi : []) as Array<Record<string, unknown>>) {
    const maDT = typeof x?.maDT === "string" ? x.maDT : "";
    const d = typeof x?.diem === "number" ? x.diem : Number(x?.diem);
    if (!maDTs.includes(maDT)) throw duLieuSai(`Động tác ${maDT || "(trống)"} không có trong đơn`);
    if (!Number.isFinite(d) || d < 0 || d > (toiDa.get(maDT) ?? 10)) throw duLieuSai(`Điểm ${maDT} phải từ 0 đến ${toiDa.get(maDT) ?? 10}`);
    nhap.set(maDT, d);
  }
  const thieu = maDTs.filter((dt) => !nhap.has(dt));
  if (thieu.length) throw duLieuSai(`Thiếu điểm chấm lại cho: ${thieu.join(", ")}`);

  const hienTai = diemHieuLuc(db, don.SoKH, don.MaHV);
  const ketLuan = maDTs.every((dt) => hienTai.get(dt) === nhap.get(dt)) ? "Giữ nguyên" : "Điều chỉnh";

  return db.transaction(() => {
    db.prepare(
      "INSERT INTO PHIEUTRALOI (SoPTL, SoDon, NgayLap, MaCBPhucTra, KetLuan, NguoiTao, ThoiDiemTao) VALUES (?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))",
    ).run(soPTL, soDon, ngay, maCB, ketLuan, nd.maND);
    const ins = db.prepare("INSERT INTO CT_PHIEUTRALOI (SoPTL, MaDT, DiemCu, DiemMoi) VALUES (?, ?, ?, ?)");
    for (const dt of maDTs) ins.run(soPTL, dt, hienTai.get(dt)!, nhap.get(dt)!);
    db.prepare("UPDATE DONPHUCTRA SET TrangThai = 'Đã xử lý', NguoiSua = ?, ThoiDiemSua = datetime('now', 'localtime') WHERE SoDon = ?").run(nd.maND, soDon);
    ghiThayDoi(db, "PHIEUTRALOI", soPTL, "KetLuan", null, ketLuan, nd.maND, `MB05 trả lời đơn ${soDon}`);
    ghiThayDoi(db, "DONPHUCTRA", soDon, "TrangThai", "Chờ phúc tra", "Đã xử lý", nd.maND, `MB05 ${soPTL}`);

    let ketQua: null | { diemTBCu: number; diemTBMoi: number; maXLCu: string; maXLMoi: string } = null;
    if (ketLuan === "Điều chỉnh") ketQua = capNhatKetQua(db, nd, don.SoKH, don.MaHV, soPTL);
    return { soPTL, soDon, ketLuan, ketQua };
  })();
}

/**
 * 01.02.04 Cập nhật kết quả sau phúc tra: tính lại ĐTB từ điểm đang có hiệu lực (đã gồm phiếu trả lời vừa ghi),
 * xếp loại, PhaiKTLai, MaKiemTra mới. Gọi trong giao dịch, sau khi đơn đã "Đã xử lý" (trigger 017).
 */
function capNhatKetQua(db: Db, nd: NguoiDungPhien, soKH: string, maHV: string, soPTL: string) {
  const cu = db.prepare("SELECT DiemTB, MaXL, PhaiKTLai, TrangThaiDuyet FROM KETQUA WHERE SoKH = ? AND MaHV = ?").get(soKH, maHV) as
    { DiemTB: number; MaXL: string; PhaiKTLai: string; TrangThaiDuyet: string } | undefined;
  if (!cu) throw new ApiError(409, "KHONG_CO_KET_QUA", "Học viên chưa có kết quả để điều chỉnh");
  const diem = diemHieuLuc(db, soKH, maHV);
  const soDT = dsDongTac(db).length;
  const tong = [...diem.values()].reduce((a, b) => a + b, 0);
  const dtb = lamTron2(tong / soDT);
  const xl = db.prepare("SELECT MaXL, DiemTu, DiemDen FROM XEPLOAI").all() as Array<{ MaXL: string; DiemTu: number; DiemDen: number }>;
  const maXL = timXepLoai(xl, dtb);
  if (!maXL) throw new ApiError(500, "THIEU_XEP_LOAI", `Không có mức xếp loại cho ĐTB ${dtb}`);
  const kt = maXL === "XL04" ? "C" : "K";
  db.prepare("UPDATE KETQUA SET DiemTB = ?, MaXL = ?, PhaiKTLai = ?, MaKiemTra = ? WHERE SoKH = ? AND MaHV = ?").run(
    dtb, maXL, kt, maKiemTraKetQua(soKH, maHV, dtb, maXL, kt, cu.TrangThaiDuyet), soKH, maHV,
  );
  const khoa = `${soKH}/${maHV}`;
  ghiThayDoi(db, "KETQUA", khoa, "DiemTB", cu.DiemTB, dtb, nd.maND, soPTL);
  if (cu.MaXL !== maXL) ghiThayDoi(db, "KETQUA", khoa, "MaXL", cu.MaXL, maXL, nd.maND, soPTL);
  return { diemTBCu: cu.DiemTB, diemTBMoi: dtb, maXLCu: cu.MaXL, maXLMoi: maXL };
}

/** Giám khảo có thể phân công phúc tra cho đơn: cán bộ Khoa QSC (VT02), trừ giám khảo đã chấm lần đầu. */
export function giamKhaoPhucTra(db: Db, nd: NguoiDungPhien, soDon: string) {
  const don = layDon(db, nd, soDon);
  const p = phieuTinh(db, don.SoKH, don.MaHV);
  return db
    .prepare(
      `SELECT DISTINCT cb.MaCB AS maCB, cb.HoDem || ' ' || cb.Ten AS hoTen FROM CANBO cb
         JOIN NGUOIDUNG n ON n.MaCB = cb.MaCB JOIN NGUOIDUNG_VAITRO v ON v.MaND = n.MaND
        WHERE v.MaVT = 'VT02' AND cb.MaCB <> ? ORDER BY cb.MaCB`,
    )
    .all(p?.MaCB ?? "");
}
