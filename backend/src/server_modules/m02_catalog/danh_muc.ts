/**
 * M02 Danh mục K01–K05 (MC-0 thẻ Danh mục): một bộ API chung cho 7 loại.
 * Không có xoá: danh mục đã được tham chiếu thì không xoá (v12 chưa có cột "Ngừng dùng" cho các bảng này).
 */
import { ghiThayDoi } from "../../core/audit.js";
import { applyScope, type NguoiDungPhien } from "../../core/auth.js";
import { giaiMaAes, maGiaDanh, maHoaAes } from "../../core/crypto.js";
import type { Db } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";

export type Cot = {
  ma: string; // tên trường JSON = tên cột SQL
  nhan: string;
  kieu: "text" | "number" | "date" | "select";
  batBuoc?: boolean;
  khoa?: boolean; // khoá chính: nhập khi tạo, không sửa
  chiDoc?: boolean; // hiện nhưng không nhập (sinh tự động)
  luaChon?: { bang: string; ma: string; ten: string; dieuKien?: string } | string[];
};
type Loai = { ten: string; bang: string; khoa: string; cot: Cot[]; sapXep: string };

const DS: Record<string, Loai> = {
  "hoc-vien": {
    ten: "Học viên", bang: "HOCVIEN", khoa: "MaHV", sapXep: "MaHV",
    cot: [
      { ma: "MaHV", nhan: "Mã HV", kieu: "text", batBuoc: true, khoa: true },
      { ma: "HoDem", nhan: "Họ đệm", kieu: "text", batBuoc: true },
      { ma: "Ten", nhan: "Tên", kieu: "text", batBuoc: true },
      { ma: "NgaySinh", nhan: "Ngày sinh", kieu: "date", batBuoc: true },
      { ma: "GioiTinh", nhan: "Giới tính", kieu: "select", batBuoc: true, luaChon: ["Nam", "Nữ"] },
      { ma: "MaCapBac", nhan: "Cấp bậc", kieu: "select", batBuoc: true, luaChon: { bang: "DM_CAPBAC", ma: "MaCapBac", ten: "TenCapBac" } },
      { ma: "MaNganh", nhan: "Ngành", kieu: "select", batBuoc: true, luaChon: { bang: "DM_NGANH", ma: "MaNganh", ten: "TenNganh" } },
      { ma: "MaDV", nhan: "Lớp", kieu: "select", batBuoc: true, luaChon: { bang: "DONVI", ma: "MaDV", ten: "TenDV", dieuKien: "CapDV = 'Lớp'" } },
      { ma: "KhoaHoc", nhan: "Khoá học", kieu: "text", batBuoc: true },
      { ma: "MaGiaDanh", nhan: "Mã giả danh", kieu: "text", chiDoc: true },
    ],
  },
  "don-vi": {
    ten: "Đơn vị", bang: "DONVI", khoa: "MaDV", sapXep: "CASE CapDV WHEN 'Tiểu đoàn' THEN 0 WHEN 'Đại đội' THEN 1 ELSE 2 END, MaDV",
    cot: [
      { ma: "MaDV", nhan: "Mã", kieu: "text", batBuoc: true, khoa: true },
      { ma: "TenDV", nhan: "Tên đơn vị", kieu: "text", batBuoc: true },
      { ma: "CapDV", nhan: "Cấp", kieu: "select", batBuoc: true, luaChon: ["Tiểu đoàn", "Đại đội", "Lớp"] },
      { ma: "MaDVCapTren", nhan: "Cấp trên", kieu: "select", luaChon: { bang: "DONVI", ma: "MaDV", ten: "TenDV", dieuKien: "CapDV <> 'Lớp'" } },
    ],
  },
  "can-bo": {
    ten: "Cán bộ", bang: "CANBO", khoa: "MaCB", sapXep: "MaCB",
    cot: [
      { ma: "MaCB", nhan: "Mã CB", kieu: "text", batBuoc: true, khoa: true },
      { ma: "HoDem", nhan: "Họ đệm", kieu: "text", batBuoc: true },
      { ma: "Ten", nhan: "Tên", kieu: "text", batBuoc: true },
      { ma: "MaCapBac", nhan: "Cấp bậc", kieu: "select", batBuoc: true, luaChon: { bang: "DM_CAPBAC", ma: "MaCapBac", ten: "TenCapBac" } },
      { ma: "ChucVu", nhan: "Chức vụ", kieu: "text", batBuoc: true },
      { ma: "MaDV", nhan: "Đơn vị", kieu: "select", batBuoc: true, luaChon: { bang: "DONVI", ma: "MaDV", ten: "TenDV" } },
    ],
  },
  "dong-tac": {
    ten: "Động tác", bang: "DONGTAC", khoa: "MaDT", sapXep: "ThuTu",
    cot: [
      { ma: "MaDT", nhan: "Mã", kieu: "text", batBuoc: true, khoa: true },
      { ma: "ThuTu", nhan: "Thứ tự", kieu: "number", batBuoc: true },
      { ma: "TenDT", nhan: "Tên động tác", kieu: "text", batBuoc: true },
      { ma: "KhauLenh", nhan: "Khẩu lệnh", kieu: "text", batBuoc: true },
      { ma: "YeuCauKyThuat", nhan: "Yêu cầu kỹ thuật", kieu: "text", batBuoc: true },
      { ma: "DiemToiDa", nhan: "Điểm tối đa", kieu: "number", batBuoc: true },
    ],
  },
  loi: {
    ten: "Lỗi động tác", bang: "LOIDONGTAC", khoa: "MaLoi", sapXep: "MaDT, MaLoi",
    cot: [
      { ma: "MaLoi", nhan: "Mã lỗi", kieu: "text", batBuoc: true, khoa: true },
      { ma: "MaDT", nhan: "Động tác", kieu: "select", batBuoc: true, luaChon: { bang: "DONGTAC", ma: "MaDT", ten: "TenDT" } },
      { ma: "TenLoi", nhan: "Tên lỗi", kieu: "text", batBuoc: true },
      { ma: "MoTa", nhan: "Mô tả", kieu: "text", batBuoc: true },
    ],
  },
  "xep-loai": {
    ten: "Xếp loại", bang: "XEPLOAI", khoa: "MaXL", sapXep: "DiemTu DESC",
    cot: [
      { ma: "MaXL", nhan: "Mã", kieu: "text", batBuoc: true, khoa: true },
      { ma: "TenXL", nhan: "Tên xếp loại", kieu: "text", batBuoc: true },
      { ma: "DiemTu", nhan: "Từ điểm (≥)", kieu: "number", batBuoc: true },
      { ma: "DiemDen", nhan: "Đến điểm (<)", kieu: "number", batBuoc: true },
    ],
  },
  "ban-cham": {
    ten: "Bàn chấm", bang: "BANCHAM", khoa: "MaBan", sapXep: "MaBan",
    cot: [
      { ma: "MaBan", nhan: "Mã bàn", kieu: "text", batBuoc: true, khoa: true },
      { ma: "MaBai", nhan: "Bãi", kieu: "select", batBuoc: true, luaChon: { bang: "BAIKIEMTRA", ma: "MaBai", ten: "TenBai" } },
      { ma: "TrangThai", nhan: "Trạng thái", kieu: "text", chiDoc: true },
      { ma: "LanDongBoCuoi", nhan: "Lần đồng bộ cuối", kieu: "text", chiDoc: true },
    ],
  },
};

export const LOAI_DANH_MUC = Object.keys(DS);

function loai(ma: string): Loai {
  const l = DS[ma];
  if (!l) throw khongTimThay("loại danh mục");
  return l;
}

/** Ngày sinh: QuanTri thấy đầy đủ, còn lại che ngày tháng. */
export function hienNgaySinh(maHoa: string, day: boolean): string {
  let iso: string;
  try {
    iso = giaiMaAes(maHoa);
  } catch {
    return "(không giải mã được)";
  }
  const [y, m, d] = iso.split("-");
  return day ? `${d}/${m}/${y}` : `**/**/${y}`;
}

function luaChon(db: Db, c: Cot) {
  if (!c.luaChon) return undefined;
  if (Array.isArray(c.luaChon)) return c.luaChon.map((x) => ({ ma: x, ten: x }));
  const l = c.luaChon;
  return db.prepare(`SELECT ${l.ma} AS ma, ${l.ten} AS ten FROM ${l.bang} ${l.dieuKien ? `WHERE ${l.dieuKien}` : ""} ORDER BY ${l.ma}`).all();
}

export function xemDanhMuc(db: Db, nd: NguoiDungPhien, maLoai: string, q?: string) {
  const l = loai(maLoai);
  const cotSql = l.cot.filter((c) => c.ma !== "NgaySinh").map((c) => c.ma);
  const dk: string[] = [];
  const p: unknown[] = [];
  if (maLoai === "hoc-vien") {
    const sc = applyScope(nd, { maDV: "MaDV", maHV: "MaHV" }, "DANHMUC.XEM");
    dk.push(sc.where);
    p.push(...sc.params);
  }
  if (q) {
    dk.push(`(${l.cot.filter((c) => c.kieu === "text" && c.ma !== "MaGiaDanh").map((c) => `${c.ma} LIKE ?`).join(" OR ")})`);
    p.push(...l.cot.filter((c) => c.kieu === "text" && c.ma !== "MaGiaDanh").map(() => `%${q}%`));
  }
  const rows = db
    .prepare(`SELECT ${cotSql.join(", ")}${maLoai === "hoc-vien" ? ", NgaySinhMaHoa" : ""} FROM ${l.bang} ${dk.length ? `WHERE ${dk.join(" AND ")}` : ""} ORDER BY ${l.sapXep}`)
    .all(...p) as Array<Record<string, unknown>>;
  const day = nd.hoSo === "QuanTri";
  const dong = maLoai === "hoc-vien"
    ? rows.map(({ NgaySinhMaHoa, ...r }) => ({ ...r, NgaySinh: hienNgaySinh(String(NgaySinhMaHoa), day) }))
    : rows;
  return {
    loai: maLoai,
    ten: l.ten,
    khoa: l.khoa,
    cot: l.cot.map((c) => ({ ...c, luaChon: luaChon(db, c) })),
    dong,
    dsLoai: LOAI_DANH_MUC.map((m) => ({ ma: m, ten: DS[m]!.ten })),
  };
}

/** Đổi dữ liệu nhập thành giá trị cột; kiểm bắt buộc và kiểu. */
function chuanHoa(l: Loai, body: Record<string, unknown>, tao: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of l.cot) {
    if (c.chiDoc || (!tao && c.khoa)) continue;
    if (!(c.ma in body)) {
      if (tao && c.batBuoc) throw duLieuSai(`Thiếu ${c.nhan.toLowerCase()}`);
      continue;
    }
    let v = body[c.ma];
    if (typeof v === "string") v = v.trim();
    if (v === "" || v === null || v === undefined) {
      if (c.batBuoc) throw duLieuSai(`Thiếu ${c.nhan.toLowerCase()}`);
      out[c.ma] = null;
      continue;
    }
    if (c.kieu === "number") {
      const n = Number(v);
      if (!Number.isFinite(n)) throw duLieuSai(`${c.nhan} phải là số`);
      v = n;
    }
    if (c.kieu === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(String(v))) throw duLieuSai(`${c.nhan} phải có dạng năm-tháng-ngày`);
    if (Array.isArray(c.luaChon) && !c.luaChon.includes(String(v))) throw duLieuSai(`${c.nhan} không hợp lệ`);
    out[c.ma] = v;
  }
  if (l.bang === "HOCVIEN" && "NgaySinh" in out) {
    out.NgaySinhMaHoa = maHoaAes(String(out.NgaySinh));
    delete out.NgaySinh;
  }
  return out;
}

function loiSqlite(e: unknown): never {
  const m = e instanceof Error ? e.message : String(e);
  if (/UNIQUE|PRIMARY KEY/.test(m)) throw new ApiError(409, "TRUNG_MA", "Mã này đã có trong danh mục");
  if (/FOREIGN KEY/.test(m)) throw duLieuSai("Giá trị chọn không có trong danh mục liên quan");
  if (/CHECK/.test(m)) throw duLieuSai("Dữ liệu không thoả ràng buộc của danh mục");
  throw e;
}

export function taoDanhMuc(db: Db, nd: NguoiDungPhien, maLoai: string, body: Record<string, unknown>) {
  const l = loai(maLoai);
  const v = chuanHoa(l, body, true);
  if (l.bang === "HOCVIEN") v.MaGiaDanh = maGiaDanh(String(v.MaHV));
  if (l.bang === "BANCHAM") v.TrangThai = "Trực tuyến";
  const ma = String(v[l.khoa]);
  try {
    db.transaction(() => {
      db.prepare(`INSERT INTO ${l.bang} (${Object.keys(v).join(", ")}) VALUES (${Object.keys(v).map(() => "?").join(", ")})`).run(...Object.values(v));
      ghiThayDoi(db, l.bang, ma, "*", null, "Tạo mới", nd.maND, "MC-0 Danh mục");
    })();
  } catch (e) {
    loiSqlite(e);
  }
  return { ma };
}

export function suaDanhMuc(db: Db, nd: NguoiDungPhien, maLoai: string, ma: string, body: Record<string, unknown>) {
  const l = loai(maLoai);
  const cu = db.prepare(`SELECT * FROM ${l.bang} WHERE ${l.khoa} = ?`).get(ma) as Record<string, unknown> | undefined;
  if (!cu) throw khongTimThay(l.ten.toLowerCase());
  const vao = { ...body };
  if (l.bang === "HOCVIEN" && typeof vao.NgaySinh === "string") {
    let cuRo: string | null = null;
    try {
      cuRo = giaiMaAes(String(cu.NgaySinhMaHoa));
    } catch {
      /* giá trị cũ hỏng: ghi đè */
    }
    if (cuRo === vao.NgaySinh.trim()) delete vao.NgaySinh;
  }
  const v = chuanHoa(l, vao, false);
  const doi = Object.entries(v).filter(([k, x]) => cu[k] !== x);
  if (doi.length === 0) return { ma, soTruongDoi: 0 };
  try {
    db.transaction(() => {
      db.prepare(`UPDATE ${l.bang} SET ${doi.map(([k]) => `${k} = ?`).join(", ")} WHERE ${l.khoa} = ?`).run(...doi.map(([, x]) => x), ma);
      // Ngày sinh mã hoá: nhật ký không ghi giá trị rõ.
      for (const [k, x] of doi) ghiThayDoi(db, l.bang, ma, k, k === "NgaySinhMaHoa" ? "(mã hoá)" : cu[k], k === "NgaySinhMaHoa" ? "(mã hoá)" : x, nd.maND, "MC-0 Danh mục");
    })();
  } catch (e) {
    loiSqlite(e);
  }
  return { ma, soTruongDoi: doi.length };
}
