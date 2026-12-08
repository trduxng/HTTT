/**
 * MC-4 Kết quả đợt: tổng hợp, tính ĐTB, xếp loại, duyệt (bước 17–21 của quy trình).
 * Mọi truy vấn đọc theo học viên đi qua applyScope; tính và duyệt chỉ trợ lý (KETQUA.TINH, toàn tiểu đoàn).
 */
import { ghiThayDoi, nowIso, todayIso } from "../../core/audit.js";
import { applyScope, type NguoiDungPhien } from "../../core/auth.js";
import { maKiemTraKetQua } from "../../core/crypto.js";
import type { Db } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";
import { danhSachDot, dotMacDinh } from "../tong_quan/service.js";

type DongTac = { maDT: string; thuTu: number; tenDT: string };
export const dsDongTac = (db: Db) =>
  db.prepare("SELECT MaDT AS maDT, ThuTu AS thuTu, TenDT AS tenDT FROM DONGTAC ORDER BY ThuTu").all() as DongTac[];

/** Làm tròn 2 chữ số, tránh lỗi số thực kiểu 8.495 → 8.49. */
export const lamTron2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;

/** Xếp loại theo XEPLOAI: DiemTu ≤ ĐTB < DiemDen. */
export function timXepLoai(ds: Array<{ MaXL: string; DiemTu: number; DiemDen: number }>, dtb: number): string | null {
  return ds.find((x) => x.DiemTu <= dtb && dtb < x.DiemDen)?.MaXL ?? null;
}

function layDot(db: Db, soKH?: string) {
  const ds = danhSachDot(db);
  const dot = soKH ? ds.find((d) => d.SoKH === soKH) : dotMacDinh(ds);
  if (!dot) throw khongTimThay("đợt kiểm tra");
  return { dot, ds };
}

/** Số phiếu xung đột của đợt: trạng thái 'Xung đột' (sau 015) hoặc hai phiếu trùng (học viên, lần). */
function demXungDot(db: Db, soKH: string, sc = { where: "1", params: [] as string[] }): number {
  return (db
    .prepare(
      `SELECT COUNT(*) n FROM PHIEUCHAM pc JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV
        WHERE pc.SoKH = ? AND ${sc.where}
          AND (pc.TrangThai = 'Xung đột' OR (SELECT COUNT(*) FROM PHIEUCHAM x WHERE x.SoKH = pc.SoKH AND x.MaHV = pc.MaHV AND x.LanKT = pc.LanKT) > 1)`,
    )
    .get(soKH, ...sc.params) as { n: number }).n;
}

/** Phiếu chưa về máy chủ: phiếu đánh dấu chưa đồng bộ, hoặc (đợt chưa kết thúc) bàn còn lượt chờ gửi ở nhật ký mới nhất. */
function demChoDongBo(db: Db, soKH: string, dangDienRa: boolean): number {
  const chuaDB = (db.prepare("SELECT COUNT(*) n FROM PHIEUCHAM WHERE SoKH = ? AND DaDongBo = 0").get(soKH) as { n: number }).n;
  if (!dangDienRa) return chuaDB;
  const banCho = (db
    .prepare(`SELECT COALESCE(SUM(SoLuotChoDongBo), 0) n FROM NHATKY_BAN nk WHERE ThoiDiem = (SELECT MAX(ThoiDiem) FROM NHATKY_BAN x WHERE x.MaBan = nk.MaBan)`)
    .get() as { n: number }).n;
  return chuaDB + banCho;
}

/** Dải trạng thái và trạng thái nút chính của MC-4. */
export function tomTat(db: Db, nd: NguoiDungPhien, soKHChon?: string) {
  const { dot, ds } = layDot(db, soKHChon);
  const soKH = dot.SoKH;
  const hom = todayIso();
  const dangDienRa = dot.TuNgay <= hom && hom <= dot.DenNgay;
  const sc = applyScope(nd, { maDV: "hv.MaDV" }, "KETQUA.XEM");
  const mot = (sql: string, ...p: unknown[]) => (db.prepare(sql).get(...p) as { n: number | null }).n ?? 0;
  const duKiemTra = mot(
    `SELECT COUNT(*) n FROM CT_DSDUKIEMTRA ct JOIN DSDUKIEMTRA d ON d.SoDS = ct.SoDS JOIN HOCVIEN hv ON hv.MaHV = ct.MaHV
      WHERE d.SoKH = ? AND ct.TrangThai = 'Dự kiểm tra' AND ${sc.where}`, soKH, ...sc.params);
  const daDongBo = mot(
    `SELECT COUNT(DISTINCT pc.MaHV) n FROM PHIEUCHAM pc JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV
      WHERE pc.SoKH = ? AND pc.TrangThai = 'Đã xác nhận' AND ${sc.where}`, soKH, ...sc.params);
  const quanSo = mot(`SELECT COUNT(*) n FROM HOCVIEN hv WHERE ${sc.where}`, ...sc.params);
  const kq = db
    .prepare(
      `SELECT COUNT(*) tong, SUM(kq.TrangThaiDuyet = 'Chờ duyệt') cho, SUM(kq.TrangThaiDuyet = 'Đã duyệt') duyet
         FROM KETQUA kq JOIN HOCVIEN hv ON hv.MaHV = kq.MaHV WHERE kq.SoKH = ? AND ${sc.where}`,
    )
    .get(soKH, ...sc.params) as { tong: number; cho: number | null; duyet: number | null };
  const xungDot = demXungDot(db, soKH, sc);
  const choDongBo = demChoDongBo(db, soKH, dangDienRa);
  const daDuyet = (kq.duyet ?? 0) > 0;
  const buoc = daDuyet ? "in" : (kq.cho ?? 0) > 0 ? "duyet" : "tinh";
  const lyDoKhongTinh = xungDot > 0 ? `Còn ${xungDot} phiếu xung đột` : choDongBo > 0 ? `Còn ${choDongBo} phiếu chờ bàn chấm gửi về` : daDongBo === 0 ? "Đợt chưa có phiếu đã xác nhận" : null;
  const donVi = db
    .prepare(
      `SELECT dv.MaDV AS maDV, dv.TenDV AS tenDV, dv.CapDV AS capDV FROM DONVI dv
        WHERE dv.CapDV IN ('Đại đội', 'Lớp') AND EXISTS (SELECT 1 FROM HOCVIEN hv JOIN DONVI l ON l.MaDV = hv.MaDV
              WHERE (hv.MaDV = dv.MaDV OR l.MaDVCapTren = dv.MaDV) AND ${sc.where})
        ORDER BY dv.MaDV`,
    )
    .all(...sc.params);
  return {
    dot: { soKH, tuNgay: dot.TuNgay, denNgay: dot.DenNgay, dangDienRa },
    dsDot: ds.map((d) => ({ soKH: d.SoKH, nhan: `${d.SoKH} · Đợt ${d.DotKT} năm học ${d.NamHoc}` })),
    dongTac: dsDongTac(db),
    donVi,
    tomTat: { quanSo, duKiemTra, daDongBo, chuaCham: Math.max(0, duKiemTra - daDongBo), xungDot, choDongBo, soKetQua: kq.tong, choDuyet: kq.cho ?? 0, daDuyet: kq.duyet ?? 0 },
    buoc,
    lyDoKhongTinh,
  };
}

/** Danh sách kết quả: lọc đơn vị (gồm đơn vị con), tìm theo mã hoặc tên; kèm 7 điểm của phiếu dùng để tính. */
export function danhSach(db: Db, nd: NguoiDungPhien, loc: { soKH?: string | null; maDV?: string | null; q?: string | null }) {
  const sc = applyScope(nd, { maDV: "hv.MaDV", maHV: "kq.MaHV" }, "KETQUA.XEM");
  const dk: string[] = [sc.where];
  const p: unknown[] = [...sc.params];
  if (loc.soKH) {
    dk.push("kq.SoKH = ?");
    p.push(loc.soKH);
  }
  if (loc.maDV) {
    dk.push("(hv.MaDV = ? OR dv.MaDVCapTren = ?)");
    p.push(loc.maDV, loc.maDV);
  }
  if (loc.q) {
    dk.push("(kq.MaHV LIKE ? OR (hv.HoDem || ' ' || hv.Ten) LIKE ?)");
    p.push(`%${loc.q}%`, `%${loc.q}%`);
  }
  const rows = db
    .prepare(
      `SELECT kq.SoKH AS soKH, kq.MaHV AS maHV, hv.HoDem || ' ' || hv.Ten AS hoTen, hv.MaDV AS maDV,
              kq.DiemTB AS diemTB, kq.MaXL AS maXL, xl.TenXL AS xepLoai, kq.PhaiKTLai AS phaiKTLai, kq.TrangThaiDuyet AS trangThaiDuyet,
              (SELECT pc.SoPhieu FROM PHIEUCHAM pc WHERE pc.SoKH = kq.SoKH AND pc.MaHV = kq.MaHV AND pc.TrangThai = 'Đã xác nhận'
                ORDER BY pc.LanKT DESC LIMIT 1) AS soPhieu
         FROM KETQUA kq JOIN HOCVIEN hv ON hv.MaHV = kq.MaHV JOIN DONVI dv ON dv.MaDV = hv.MaDV JOIN XEPLOAI xl ON xl.MaXL = kq.MaXL
        WHERE ${dk.join(" AND ")}
        ORDER BY kq.SoKH DESC, kq.MaHV`,
    )
    .all(...p) as Array<{ soPhieu: string | null } & Record<string, unknown>>;
  const dt = dsDongTac(db);
  const ct = db.prepare("SELECT MaDT, Diem FROM CT_PHIEUCHAM WHERE SoPhieu = ?");
  return rows.map((r) => {
    const m = new Map((r.soPhieu ? (ct.all(r.soPhieu) as Array<{ MaDT: string; Diem: number }>) : []).map((x) => [x.MaDT, x.Diem]));
    return { ...r, diem: dt.map((d) => m.get(d.maDT) ?? null) };
  });
}

/**
 * Tính ĐTB và xếp loại cho cả đợt (một giao dịch). Lấy phiếu đã xác nhận có LanKT lớn nhất của mỗi học viên.
 * Từ chối 409 khi: đợt đã duyệt, còn phiếu xung đột, còn phiếu chờ bàn gửi về.
 */
export function tinhKetQua(db: Db, nd: NguoiDungPhien, soKH: string) {
  if (!soKH) throw duLieuSai("Chưa chọn đợt kiểm tra");
  const { dot } = layDot(db, soKH);
  const hom = todayIso();
  const daDuyet = (db.prepare("SELECT COUNT(*) n FROM KETQUA WHERE SoKH = ? AND TrangThaiDuyet = 'Đã duyệt'").get(soKH) as { n: number }).n;
  if (daDuyet > 0) throw new ApiError(409, "DA_DUYET", "Kết quả đợt này đã duyệt, không tính lại được");
  const xd = demXungDot(db, soKH);
  if (xd > 0) throw new ApiError(409, "CON_XUNG_DOT", `Còn ${xd} phiếu xung đột, cần tổ trưởng xử lý trước khi tính`);
  const cho = demChoDongBo(db, soKH, dot.TuNgay <= hom && hom <= dot.DenNgay);
  if (cho > 0) throw new ApiError(409, "CHO_DONG_BO", `Còn ${cho} phiếu chờ bàn chấm gửi về máy chủ`);

  const xepLoai = db.prepare("SELECT MaXL, DiemTu, DiemDen FROM XEPLOAI").all() as Array<{ MaXL: string; DiemTu: number; DiemDen: number }>;
  const soDT = dsDongTac(db).length;
  const phieu = db
    .prepare(
      `SELECT pc.MaHV, pc.SoPhieu, COUNT(ct.MaDT) AS soDiem, SUM(ct.Diem) AS tong
         FROM PHIEUCHAM pc JOIN CT_PHIEUCHAM ct ON ct.SoPhieu = pc.SoPhieu
        WHERE pc.SoKH = ? AND pc.TrangThai = 'Đã xác nhận'
          AND pc.LanKT = (SELECT MAX(x.LanKT) FROM PHIEUCHAM x WHERE x.SoKH = pc.SoKH AND x.MaHV = pc.MaHV AND x.TrangThai = 'Đã xác nhận')
        GROUP BY pc.SoPhieu ORDER BY pc.MaHV`,
    )
    .all(soKH) as Array<{ MaHV: string; SoPhieu: string; soDiem: number; tong: number }>;

  const thieuDiem: string[] = [];
  const ghi = db.prepare(
    `INSERT INTO KETQUA (SoKH, MaHV, DiemTB, MaXL, PhaiKTLai, TrangThaiDuyet, MaKiemTra) VALUES (?, ?, ?, ?, ?, 'Chờ duyệt', ?)
     ON CONFLICT (SoKH, MaHV) DO UPDATE SET DiemTB = excluded.DiemTB, MaXL = excluded.MaXL, PhaiKTLai = excluded.PhaiKTLai,
       TrangThaiDuyet = 'Chờ duyệt', NgayDuyet = NULL, MaCBDuyet = NULL, MaKiemTra = excluded.MaKiemTra`,
  );
  const demXL: Record<string, number> = {};
  const ketQua = db.transaction(() => {
    let n = 0;
    for (const p of phieu) {
      if (p.soDiem !== soDT) {
        thieuDiem.push(p.MaHV);
        continue;
      }
      const dtb = lamTron2(p.tong / soDT);
      const maXL = timXepLoai(xepLoai, dtb);
      if (!maXL) throw new ApiError(500, "THIEU_XEP_LOAI", `Không có mức xếp loại cho ĐTB ${dtb}`);
      const kt = maXL === "XL04" ? "C" : "K";
      ghi.run(soKH, p.MaHV, dtb, maXL, kt, maKiemTraKetQua(soKH, p.MaHV, dtb, maXL, kt, "Chờ duyệt"));
      demXL[maXL] = (demXL[maXL] ?? 0) + 1;
      n++;
    }
    ghiThayDoi(db, "KETQUA", soKH, "TINH_DTB", null, `${n} kết quả chờ duyệt`, nd.maND, "MC-4 Tính ĐTB và xếp loại");
    return n;
  })();
  return { soKH, soKetQua: ketQua, theoXepLoai: demXL, thieuDiem, tinhLuc: nowIso() };
}

/** Duyệt toàn bộ kết quả Chờ duyệt của đợt. Sau bước này trigger v12/017 khoá KETQUA. */
export function duyetKetQua(db: Db, nd: NguoiDungPhien, soKH: string) {
  if (!soKH) throw duLieuSai("Chưa chọn đợt kiểm tra");
  layDot(db, soKH);
  if (!nd.maCB) throw new ApiError(403, "KHONG_CO_QUYEN", "Tài khoản không gắn cán bộ nên không duyệt được");
  const cho = db.prepare("SELECT MaHV, DiemTB, MaXL, PhaiKTLai FROM KETQUA WHERE SoKH = ? AND TrangThaiDuyet = 'Chờ duyệt'").all(soKH) as Array<{
    MaHV: string; DiemTB: number; MaXL: string; PhaiKTLai: string;
  }>;
  if (cho.length === 0) throw new ApiError(409, "KHONG_CO_KQ_CHO", "Không có kết quả nào đang chờ duyệt");
  const xd = demXungDot(db, soKH);
  if (xd > 0) throw new ApiError(409, "CON_XUNG_DOT", `Còn ${xd} phiếu xung đột`);
  const ngay = todayIso();
  const cap = db.prepare(
    "UPDATE KETQUA SET TrangThaiDuyet = 'Đã duyệt', NgayDuyet = ?, MaCBDuyet = ?, MaKiemTra = ? WHERE SoKH = ? AND MaHV = ? AND TrangThaiDuyet = 'Chờ duyệt'",
  );
  db.transaction(() => {
    for (const k of cho) cap.run(ngay, nd.maCB, maKiemTraKetQua(soKH, k.MaHV, k.DiemTB, k.MaXL, k.PhaiKTLai, "Đã duyệt"), soKH, k.MaHV);
    ghiThayDoi(db, "KETQUA", soKH, "TrangThaiDuyet", "Chờ duyệt", `Đã duyệt (${cho.length})`, nd.maND, "MC-4 Duyệt kết quả");
  })();
  return { soKH, soDaDuyet: cho.length, ngayDuyet: ngay };
}

/** Phiếu gốc của một học viên trong đợt (mọi lần, mọi phiếu), kiểm phạm vi trước. */
export function phieuGoc(db: Db, nd: NguoiDungPhien, soKH: string, maHV: string) {
  const sc = applyScope(nd, { maDV: "hv.MaDV", maHV: "hv.MaHV" }, "KETQUA.XEM");
  const hv = db
    .prepare(`SELECT hv.MaHV AS maHV, hv.HoDem || ' ' || hv.Ten AS hoTen, hv.MaDV AS maDV FROM HOCVIEN hv WHERE hv.MaHV = ? AND ${sc.where}`)
    .get(maHV, ...sc.params);
  if (!hv) throw khongTimThay("học viên");
  const ds = db
    .prepare(
      `SELECT pc.SoPhieu AS soPhieu, pc.LanKT AS lanKT, pc.MaBan AS maBan, pc.NgayCham AS ngayCham, pc.TrangThai AS trangThai,
              pc.ThoiDiemXacNhan AS thoiDiemXacNhan, gk.HoDem || ' ' || gk.Ten AS giamKhao, tt.HoDem || ' ' || tt.Ten AS toTruong,
              b.TenBai AS bai, mc.MaMC AS maMC
         FROM PHIEUCHAM pc LEFT JOIN CANBO gk ON gk.MaCB = pc.MaCB LEFT JOIN CANBO tt ON tt.MaCB = pc.MaCBXacNhan
         LEFT JOIN BAIKIEMTRA b ON b.MaBai = pc.MaBai LEFT JOIN MINHCHUNG mc ON mc.SoPhieu = pc.SoPhieu
        WHERE pc.SoKH = ? AND pc.MaHV = ? ORDER BY pc.LanKT DESC, pc.SoPhieu`,
    )
    .all(soKH, maHV) as Array<{ soPhieu: string } & Record<string, unknown>>;
  const ct = db.prepare(
    `SELECT dt.ThuTu AS thuTu, dt.TenDT AS tenDT, dt.DiemToiDa AS diemToiDa, ct.Diem AS diem, l.TenLoi AS loi
       FROM DONGTAC dt LEFT JOIN CT_PHIEUCHAM ct ON ct.MaDT = dt.MaDT AND ct.SoPhieu = ? LEFT JOIN LOIDONGTAC l ON l.MaLoi = ct.MaLoi
      ORDER BY dt.ThuTu`,
  );
  // Ảnh minh chứng đọc qua API của Dũng (H4) sau khi kiểm MaBamTep; trước khi có, giao diện ẩn khung ảnh.
  return { hocVien: hv, phieu: ds.map((p) => ({ ...p, dongTac: ct.all(p.soPhieu) })), coApiAnh: false };
}
