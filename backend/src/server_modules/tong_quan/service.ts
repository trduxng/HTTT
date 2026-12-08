/**
 * Số liệu trang Tổng quan (mục 5A.4). Mọi truy vấn theo học viên đi qua applyScope:
 * chỉ huy c3 không thấy số của c1 dù gọi thẳng API.
 */
import { nowIso, todayIso } from "../../core/audit.js";
import { applyScope, type NguoiDungPhien } from "../../core/auth.js";
import { phamVi } from "../../core/config.js";
import type { Db } from "../../core/db.js";
import { khongTimThay } from "../../core/errors.js";
import { trangThaiBanCuaDot } from "../m03_plan/service.js";

export type BienThe = "troly" | "chihuy" | "bgd" | "khoa";
export type TrangThaiBuoc = "xong" | "dang" | "chua";
export type Buoc = { so: number; ten: string; trangThai: TrangThaiBuoc; chiTiet?: string; duongDan?: string };
export type ViecCho = { noiDung: string; mucDo: "do" | "vang" | "lam"; duongDan?: string };

export function bienThe(nd: NguoiDungPhien): BienThe {
  if (nd.maVT === "VT02") return "khoa";
  if (nd.hoSo === "TroLy" || nd.hoSo === "TruongPhong" || nd.hoSo === "QuanTri") return "troly";
  if (nd.hoSo === "ChiHuy") return "chihuy";
  return "bgd";
}

type Dot = { SoKH: string; NamHoc: string; DotKT: number; TuNgay: string; DenNgay: string; HanPhucTra: string };

export function danhSachDot(db: Db): Dot[] {
  return db.prepare("SELECT SoKH, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra FROM KEHOACH ORDER BY TuNgay DESC").all() as Dot[];
}

/**
 * Đợt mặc định: đợt đang diễn ra bắt đầu muộn nhất (đợt vừa lập), nếu không có thì đợt sắp tới gần nhất,
 * nếu không nữa thì đợt mới nhất.
 */
export function dotMacDinh(ds: Dot[], hom = todayIso()): Dot | undefined {
  const dangDien = ds
    .filter((d) => d.TuNgay <= hom && d.DenNgay >= hom)
    .sort((a, b) => b.TuNgay.localeCompare(a.TuNgay) || b.SoKH.localeCompare(a.SoKH));
  if (dangDien[0]) return dangDien[0];
  const sapToi = ds.filter((d) => d.TuNgay > hom).sort((a, b) => a.TuNgay.localeCompare(b.TuNgay));
  return sapToi[0] ?? ds[0];
}

const n = (db: Db, sql: string, ...p: unknown[]) => ((db.prepare(sql).get(...p) as { n: number | null } | undefined)?.n ?? 0);

/** Biểu thức đơn vị nhóm: đại đội của học viên, hoặc lớp khi chỉ huy cấp đại đội xem đơn vị mình. */
function nhomTheoLop(nd: NguoiDungPhien, db: Db): boolean {
  if (!nd.maDVPhamVi) return false;
  const cap = (db.prepare("SELECT CapDV FROM DONVI WHERE MaDV = ?").get(nd.maDVPhamVi) as { CapDV: string } | undefined)?.CapDV;
  return cap === "Đại đội" || cap === "Lớp";
}

export function tongQuan(db: Db, nd: NguoiDungPhien, soKHChon?: string) {
  const ds = danhSachDot(db);
  const dot = soKHChon ? ds.find((d) => d.SoKH === soKHChon) : dotMacDinh(ds);
  if (!dot) throw khongTimThay("đợt kiểm tra");
  const soKH = dot.SoKH;
  const bt = bienThe(nd);
  const hom = todayIso();
  const sc = applyScope(nd, { maDV: "hv.MaDV" });
  const theoLop = nhomTheoLop(nd, db);
  // nhóm: lớp (chỉ huy đại đội) hoặc đại đội
  const nhom = theoLop ? "hv.MaDV" : "CASE WHEN dv.CapDV = 'Lớp' THEN dv.MaDVCapTren ELSE dv.MaDV END";

  const dotJson = {
    soKH,
    namHoc: dot.NamHoc,
    dotKT: dot.DotKT,
    tuNgay: dot.TuNgay,
    denNgay: dot.DenNgay,
    hanPhucTra: dot.HanPhucTra,
    dangDienRa: dot.TuNgay <= hom && hom <= dot.DenNgay,
  };
  const dsDot = ds.map((d) => ({ soKH: d.SoKH, nhan: `${d.SoKH} · Đợt ${d.DotKT} năm học ${d.NamHoc}` }));

  /* ---- Khoa QSC: chỉ lịch chấm của tôi ---- */
  if (bt === "khoa") {
    return { bienThe: bt, dot: dotJson, dsDot, lichCham: lichCham(db, nd, soKH), capNhatLuc: nowIso() };
  }

  /* ---- Chỉ số ---- */
  const quanSo = n(db, `SELECT COUNT(*) n FROM HOCVIEN hv WHERE ${sc.where}`, ...sc.params);
  const demCT = (trangThai: string) =>
    n(db, `SELECT COUNT(*) n FROM CT_DSDUKIEMTRA ct JOIN DSDUKIEMTRA ds ON ds.SoDS = ct.SoDS JOIN HOCVIEN hv ON hv.MaHV = ct.MaHV
           WHERE ds.SoKH = ? AND ct.TrangThai = ? AND ${sc.where}`, soKH, trangThai, ...sc.params);
  const duKiemTra = demCT("Dự kiểm tra");
  const vangCoLyDo = demCT("Kiểm tra bù");
  const daCham = n(db, `SELECT COUNT(DISTINCT pc.MaHV) n FROM PHIEUCHAM pc JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV
                        WHERE pc.SoKH = ? AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận' AND ${sc.where}`, soKH, ...sc.params);
  const xungDot = n(db, `SELECT COUNT(*) n FROM (SELECT 1 FROM PHIEUCHAM pc JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV
                         WHERE pc.SoKH = ? AND ${sc.where} GROUP BY pc.MaHV, pc.LanKT HAVING COUNT(*) > 1)`, soKH, ...sc.params);
  const kq = db.prepare(
    `SELECT COUNT(*) tong, SUM(kq.MaXL <> 'XL04') dat, SUM(kq.MaXL = 'XL04') khongDat, SUM(kq.TrangThaiDuyet = 'Chờ duyệt') choDuyet
       FROM KETQUA kq JOIN HOCVIEN hv ON hv.MaHV = kq.MaHV WHERE kq.SoKH = ? AND ${sc.where}`,
  ).get(soKH, ...sc.params) as { tong: number; dat: number | null; khongDat: number | null; choDuyet: number | null };
  const tyLeDat = kq.tong > 0 ? Math.round(((kq.dat ?? 0) / kq.tong) * 1000) / 10 : null;

  const ban = trangThaiBanCuaDot(db, soKH);
  const banTrucTuyen = ban.filter((b) => b.TrangThai === "Trực tuyến").length;

  /* ---- Danh sách theo đại đội ---- */
  const daiDoi = db
    .prepare(
      `SELECT d.MaDV, d.TenDV, ds.QuanSo, (SELECT COUNT(*) FROM CT_DSDUKIEMTRA ct WHERE ct.SoDS = ds.SoDS) AS SoDong
         FROM DONVI d LEFT JOIN DSDUKIEMTRA ds ON ds.MaDV = d.MaDV AND ds.SoKH = ?
        WHERE d.CapDV = 'Đại đội' AND d.MaDV IN (SELECT ${theoLop ? "dv.MaDVCapTren" : nhom} FROM HOCVIEN hv JOIN DONVI dv ON dv.MaDV = hv.MaDV WHERE ${sc.where})
        ORDER BY d.MaDV`,
    )
    .all(soKH, ...sc.params) as Array<{ MaDV: string; TenDV: string; QuanSo: number | null; SoDong: number }>;
  const qsDaiDoi = new Map(
    (db.prepare(`SELECT dv.MaDVCapTren c, COUNT(*) n FROM HOCVIEN hv JOIN DONVI dv ON dv.MaDV = hv.MaDV GROUP BY 1`).all() as Array<{ c: string; n: number }>).map((r) => [r.c, r.n]),
  );
  const dsTrangThai = daiDoi.map((d) => ({
    maDV: d.MaDV,
    trangThai: d.QuanSo === null ? "chua-gui" : d.SoDong !== qsDaiDoi.get(d.MaDV) || d.QuanSo !== d.SoDong ? "sai-lech" : "da-chot",
    quanSo: qsDaiDoi.get(d.MaDV) ?? 0,
    soDong: d.SoDong,
  }));
  const soDaChot = dsTrangThai.filter((d) => d.trangThai === "da-chot").length;

  /* ---- Tiến độ chấm theo nhóm ---- */
  const tienDo = (db
    .prepare(
      `SELECT ${nhom} AS ma, MIN(g.TenDV) AS ten, COUNT(*) AS quanSo,
              SUM(EXISTS (SELECT 1 FROM CT_DSDUKIEMTRA ct JOIN DSDUKIEMTRA ds ON ds.SoDS = ct.SoDS WHERE ds.SoKH = ? AND ct.MaHV = hv.MaHV AND ct.TrangThai = 'Dự kiểm tra')) AS duKiemTra,
              SUM(EXISTS (SELECT 1 FROM PHIEUCHAM pc WHERE pc.SoKH = ? AND pc.MaHV = hv.MaHV AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận')) AS daCham
         FROM HOCVIEN hv JOIN DONVI dv ON dv.MaDV = hv.MaDV JOIN DONVI g ON g.MaDV = ${nhom}
        WHERE ${sc.where} GROUP BY 1 ORDER BY 1`,
    )
    .all(soKH, soKH, ...sc.params) as Array<{ ma: string; ten: string; quanSo: number; duKiemTra: number; daCham: number }>).map((r) => ({
    ...r,
    coDanhSach: r.duKiemTra > 0,
  }));

  /* ---- Xếp loại theo nhóm ---- */
  const xlRows = db
    .prepare(
      `SELECT ${nhom} AS ma, kq.MaXL AS maXL, COUNT(*) AS soLuong
         FROM KETQUA kq JOIN HOCVIEN hv ON hv.MaHV = kq.MaHV JOIN DONVI dv ON dv.MaDV = hv.MaDV
        WHERE kq.SoKH = ? AND ${sc.where} GROUP BY 1, 2 ORDER BY 1`,
    )
    .all(soKH, ...sc.params) as Array<{ ma: string; maXL: string; soLuong: number }>;
  const xepLoaiDanhMuc = db.prepare("SELECT MaXL AS ma, TenXL AS ten FROM XEPLOAI ORDER BY DiemTu DESC").all() as Array<{ ma: string; ten: string }>;
  const nhomXL = [...new Set(xlRows.map((r) => r.ma))];
  const xepLoai = nhomXL.map((ma) => ({
    ma,
    ten: tienDo.find((t) => t.ma === ma)?.ten ?? ma,
    soLuong: Object.fromEntries(xepLoaiDanhMuc.map((x) => [x.ma, xlRows.find((r) => r.ma === ma && r.maXL === x.ma)?.soLuong ?? 0])),
  }));

  /* ---- Thanh bước và việc chờ ---- */
  const coPhieu = n(db, `SELECT COUNT(*) n FROM PHIEUCHAM pc JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV WHERE pc.SoKH = ? AND ${sc.where}`, soKH, ...sc.params) > 0;
  const tongDaiDoi = dsTrangThai.length;
  const chamXong = duKiemTra > 0 && daCham >= duKiemTra && soDaChot === tongDaiDoi;
  const choDongBo = (db.prepare(
    `SELECT COALESCE(SUM(SoLuotChoDongBo), 0) n FROM NHATKY_BAN nk WHERE ThoiDiem = (SELECT MAX(ThoiDiem) FROM NHATKY_BAN x WHERE x.MaBan = nk.MaBan)`,
  ).get() as { n: number }).n;
  const ketQuaTT: TrangThaiBuoc = kq.tong === 0 ? "chua" : (kq.choDuyet ?? 0) > 0 ? "dang" : "xong";

  const viecCho: ViecCho[] = [];
  let buoc: Buoc[] = [];
  if (bt === "troly") {
    buoc = [
      { so: 1, ten: "Lập đợt", trangThai: "xong", duongDan: "/dot-kiem-tra" },
      { so: 2, ten: "Danh sách", trangThai: soDaChot === tongDaiDoi ? "xong" : "dang", chiTiet: `${soDaChot}/${tongDaiDoi}`, duongDan: "/danh-sach" },
      { so: 3, ten: "Chấm", trangThai: chamXong ? "xong" : coPhieu ? "dang" : "chua", chiTiet: duKiemTra ? `${daCham}/${duKiemTra}` : undefined, duongDan: "/giam-sat" },
      { so: 4, ten: "Đồng bộ", trangThai: chamXong && choDongBo === 0 ? "xong" : coPhieu ? "dang" : "chua", chiTiet: choDongBo ? `${choDongBo} phiếu chờ` : undefined, duongDan: "/giam-sat" },
      { so: 5, ten: "Kết quả", trangThai: ketQuaTT, duongDan: "/ket-qua" },
    ];
    for (const d of dsTrangThai) {
      if (d.trangThai === "sai-lech") viecCho.push({ noiDung: `Danh sách ${d.maDV} sai lệch: quân số ${d.quanSo}, trong danh sách ${d.soDong}`, mucDo: "do", duongDan: "/danh-sach" });
      if (d.trangThai === "chua-gui") viecCho.push({ noiDung: `${d.maDV} chưa gửi danh sách dự kiểm tra`, mucDo: "vang", duongDan: "/danh-sach" });
    }
    if (dotJson.dangDienRa || coPhieu) {
      for (const b of ban.filter((x) => x.TrangThai === "Mất kết nối" || x.TrangThai === "Hỏng")) {
        viecCho.push({ noiDung: `${b.MaBan} ${b.TrangThai.toLowerCase()}${b.MocTinHieu ? ` từ ${b.MocTinHieu.slice(11, 16)}` : ""}`, mucDo: "do", duongDan: "/giam-sat" });
      }
    }
    if (xungDot > 0) viecCho.push({ noiDung: `${xungDot} phiếu xung đột chờ xử lý`, mucDo: "do", duongDan: "/giam-sat" });
    if ((kq.choDuyet ?? 0) > 0) viecCho.push({ noiDung: `${kq.choDuyet} kết quả chờ duyệt`, mucDo: "vang", duongDan: "/ket-qua" });
  } else if (bt === "chihuy") {
    const cuaToi = dsTrangThai;
    const dsXong = cuaToi.length > 0 && cuaToi.every((d) => d.trangThai === "da-chot");
    buoc = [
      { so: 1, ten: "Lập danh sách", trangThai: dsXong ? "xong" : "dang", duongDan: "/danh-sach" },
      { so: 2, ten: "Chấm", trangThai: duKiemTra > 0 && daCham >= duKiemTra ? "xong" : coPhieu ? "dang" : "chua", chiTiet: duKiemTra ? `${daCham}/${duKiemTra}` : undefined },
      { so: 3, ten: "Kết quả", trangThai: ketQuaTT, duongDan: "/ket-qua" },
    ];
    for (const d of cuaToi) {
      if (d.trangThai === "sai-lech") viecCho.push({ noiDung: `Danh sách ${d.maDV} sai lệch: thiếu ${d.quanSo - d.soDong} học viên so với quân số`, mucDo: "do", duongDan: "/danh-sach" });
      if (d.trangThai === "chua-gui") viecCho.push({ noiDung: `Danh sách ${d.maDV} chưa gửi đối chiếu`, mucDo: "vang", duongDan: "/danh-sach" });
    }
  }
  if (phamVi() === "day-du" && bt === "troly") {
    const donCho = n(db, "SELECT COUNT(*) n FROM DONPHUCTRA WHERE SoKH = ? AND TrangThai = 'Chờ phúc tra'", soKH);
    if (donCho) viecCho.push({ noiDung: `${donCho} đơn phúc tra chờ xét`, mucDo: "vang", duongDan: "/phuc-tra" });
  }
  const tiepTheo = buoc.find((b) => b.trangThai !== "xong");

  const chiSo = {
    quanSo,
    duKiemTra,
    vangCoLyDo,
    daCham,
    banTrucTuyen,
    tongBan: ban.length,
    xungDot,
    tyLeDat,
    soKhongDat: kq.khongDat ?? 0,
    soKetQua: kq.tong,
    ...(phamVi() === "day-du"
      ? {
          donPhucTraCho: n(db, "SELECT COUNT(*) n FROM DONPHUCTRA WHERE SoKH = ? AND TrangThai = 'Chờ phúc tra'", soKH),
          canhBaoMoi: n(db, "SELECT COUNT(*) n FROM CANHBAO WHERE TrangThai = 'Mới'"),
        }
      : {}),
  };

  return {
    bienThe: bt,
    dot: dotJson,
    dsDot,
    buoc: bt === "bgd" ? [] : buoc,
    // Việc tiếp theo chỉ gợi ý cho người làm việc đó: trợ lý, chỉ huy theo các bước; Trưởng phòng ĐT khi có kết quả chờ duyệt.
    viecTiepTheo:
      nd.hoSo === "TruongPhong"
        ? (kq.choDuyet ?? 0) > 0
          ? { nhan: `Duyệt ${kq.choDuyet} kết quả đợt ${soKH}`, duongDan: "/ket-qua" }
          : null
        : (nd.hoSo !== "TroLy" && bt !== "chihuy") || !tiepTheo
          ? null
          : { nhan: tenViecTiepTheo(tiepTheo, dsTrangThai), duongDan: tiepTheo.duongDan ?? null },
    chiSo,
    nhomTheo: theoLop ? "lop" : "dai-doi",
    tienDo,
    xepLoaiDanhMuc,
    xepLoai,
    viecCho: bt === "bgd" ? [] : viecCho,
    heThong: nd.hoSo === "QuanTri" ? heThong(db) : undefined,
    capNhatLuc: nowIso(),
  };
}

function tenViecTiepTheo(b: Buoc, ds: Array<{ maDV: string; trangThai: string }>): string {
  if (b.ten === "Danh sách" || b.ten === "Lập danh sách") {
    const con = ds.filter((d) => d.trangThai !== "da-chot").map((d) => d.maDV);
    return `Chốt danh sách ${con.join(", ")}`;
  }
  if (b.ten === "Chấm") return "Theo dõi các bàn chấm";
  if (b.ten === "Đồng bộ") return "Chờ các bàn gửi lô đồng bộ";
  if (b.ten === "Kết quả") return b.trangThai === "dang" ? "Duyệt kết quả" : "Tính ĐTB và xếp loại";
  return b.ten;
}

function heThong(db: Db) {
  const motNgay = nowIso(new Date(Date.now() - 24 * 3600_000));
  const bay = nowIso();
  return {
    saoLuuCuoi: null as string | null, // PR-08
    quetToanVenCuoi: null as string | null, // PR-08
    dangNhapThatBai24h: n(db, "SELECT COUNT(*) n FROM NHATKY_TRUYCAP WHERE HanhDong = 'DANG_NHAP' AND KetQua = 'Thất bại' AND ThoiDiem >= ?", motNgay),
    taiKhoanKhoa: n(db, "SELECT COUNT(*) n FROM NGUOIDUNG WHERE TrangThai = 'Khoá' OR (KhoaDen IS NOT NULL AND KhoaDen > ?)", bay),
  };
}

/**
 * Lịch chấm của tôi (Khoa QSC). Bảng phân công bàn × giám khảo lưu ở MC-1 (PR-02);
 * trước khi có, suy ra từ phiếu chấm đã có trong đợt.
 */
function lichCham(db: Db, nd: NguoiDungPhien, soKH: string) {
  if (!nd.maCB) return [];
  const rows = db
    .prepare(
      `SELECT pc.MaBan AS maBan, b.TenBai AS bai, b.DiaDiem AS diaDiem, MIN(pc.NgayCham) AS ngay,
              CASE WHEN pc.MaCB = ? THEN 'Giám khảo' ELSE 'Tổ trưởng' END AS vaiTro
         FROM PHIEUCHAM pc JOIN BAIKIEMTRA b ON b.MaBai = pc.MaBai
        WHERE pc.SoKH = ? AND (pc.MaCB = ? OR pc.MaCBXacNhan = ?)
        GROUP BY pc.MaBan, vaiTro ORDER BY ngay, pc.MaBan`,
    )
    .all(nd.maCB, soKH, nd.maCB, nd.maCB) as Array<{ maBan: string; bai: string; diaDiem: string; ngay: string; vaiTro: string }>;
  const dongNghiep = db.prepare(
    `SELECT DISTINCT cb.MaCB, cb.HoDem || ' ' || cb.Ten AS hoTen, CASE WHEN cb.MaCB = pc.MaCB THEN 'Giám khảo' ELSE 'Tổ trưởng' END AS vaiTro
       FROM PHIEUCHAM pc JOIN CANBO cb ON cb.MaCB IN (pc.MaCB, pc.MaCBXacNhan)
      WHERE pc.SoKH = ? AND pc.MaBan = ? AND cb.MaCB <> ?`,
  );
  return rows.map((r) => ({ ...r, dongNghiep: dongNghiep.all(soKH, r.maBan, nd.maCB) }));
}
