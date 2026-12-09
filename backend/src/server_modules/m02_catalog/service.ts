/**
 * M02 Quản lý danh mục (MC-0 Thẻ 1):
 * - HOCVIEN (che ngày sinh /**\/YYYY theo quyền & giải mã AES-256-GCM cho QuanTri/TroLy trong MaDVPhamVi, sinh MaGiaDanh HMAC).
 * - DONVI, CANBO, DONGTAC, LOIDONGTAC, XEPLOAI, BANCHAM, BAIKIEMTRA.
 */
import { ghiThayDoi } from "../../core/audit.js";
import { applyScope, type NguoiDungPhien } from "../../core/auth.js";
import { giaiMaAes, maGiaDanh, maHoaAes } from "../../core/crypto.js";
import type { Db } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";

export const LOAI_DANH_MUC = [
  "hoc-vien",
  "don-vi",
  "can-bo",
  "dong-tac",
  "loi-dong-tac",
  "xep-loai",
  "ban-cham",
  "bai-kiem-tra",
] as const;

export type LoaiDanhMuc = (typeof LOAI_DANH_MUC)[number];

export function laLoaiDanhMuc(s: string): s is LoaiDanhMuc {
  return (LOAI_DANH_MUC as readonly string[]).includes(s);
}

const str = (v: unknown, ten: string, batBuoc = true): string => {
  const s = typeof v === "string" ? v.trim() : "";
  if (batBuoc && !s) throw duLieuSai(`${ten} không được để trống`);
  return s;
};

const num = (v: unknown, ten: string): number => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw duLieuSai(`${ten} phải là số hợp lệ`);
  return n;
};

function giaiMaHoacCheNgaySinh(ngaySinhMaHoa: string, duocXemFull: boolean): { ngaySinh: string; daChe: boolean } {
  let plain = "";
  try {
    plain = giaiMaAes(ngaySinhMaHoa);
  } catch {
    return { ngaySinh: "/**/----", daChe: true };
  }
  if (duocXemFull) return { ngaySinh: plain, daChe: false };
  const nam = plain.slice(0, 4);
  return { ngaySinh: `/**/${/^\d{4}$/.test(nam) ? nam : "----"}`, daChe: true };
}

export function thamChieuDanhMuc(db: Db) {
  return {
    dmNganh: db.prepare("SELECT MaNganh AS ma, TenNganh AS ten FROM DM_NGANH ORDER BY MaNganh").all(),
    dmCapBac: db.prepare("SELECT MaCapBac AS ma, TenCapBac AS ten, NhomCapBac AS nhom FROM DM_CAPBAC ORDER BY MaCapBac").all(),
    donVi: db.prepare("SELECT MaDV AS ma, TenDV AS ten, CapDV AS capDV, MaDVCapTren AS maDVCapTren FROM DONVI ORDER BY MaDV").all(),
    baiKiemTra: db.prepare("SELECT MaBai AS ma, TenBai AS ten, DiaDiem AS diaDiem FROM BAIKIEMTRA ORDER BY MaBai").all(),
    dongTac: db.prepare("SELECT MaDT AS ma, TenDT AS ten, ThuTu AS thuTu FROM DONGTAC ORDER BY ThuTu").all(),
  };
}

export function xemDanhMuc(db: Db, nd: NguoiDungPhien, loai: LoaiDanhMuc, opts: { q?: string; maDV?: string } = {}) {
  const q = opts.q?.trim().toLowerCase() ?? "";
  switch (loai) {
    case "hoc-vien": {
      const sc = applyScope(nd, { maDV: "hv.MaDV", maHV: "hv.MaHV" }, "DANHMUC.XEM");
      const duocXemFull = nd.hoSo === "QuanTri" || nd.hoSo === "TroLy";
      const whereParts = [sc.where];
      const params: unknown[] = [...sc.params];
      if (opts.maDV?.trim()) {
        whereParts.push("(hv.MaDV = ? OR dv.MaDVCapTren = ?)");
        params.push(opts.maDV.trim(), opts.maDV.trim());
      }
      if (q) {
        whereParts.push("(LOWER(hv.MaHV) LIKE ? OR LOWER(hv.HoDem || ' ' || hv.Ten) LIKE ?)");
        params.push(`%${q}%`, `%${q}%`);
      }
      const rows = db
        .prepare(
          `SELECT hv.MaHV, hv.HoDem, hv.Ten, hv.NgaySinhMaHoa, hv.MaGiaDanh, hv.GioiTinh,
                  hv.MaCapBac, cb.TenCapBac, hv.MaNganh, ng.TenNganh, hv.MaDV, dv.TenDV, hv.KhoaHoc
             FROM HOCVIEN hv
             JOIN DONVI dv ON dv.MaDV = hv.MaDV
             JOIN DM_CAPBAC cb ON cb.MaCapBac = hv.MaCapBac
             JOIN DM_NGANH ng ON ng.MaNganh = hv.MaNganh
            WHERE ${whereParts.join(" AND ")}
            ORDER BY hv.MaHV`,
        )
        .all(...params) as Array<{
        MaHV: string;
        HoDem: string;
        Ten: string;
        NgaySinhMaHoa: string;
        MaGiaDanh: string;
        GioiTinh: string;
        MaCapBac: string;
        TenCapBac: string;
        MaNganh: string;
        TenNganh: string;
        MaDV: string;
        TenDV: string;
        KhoaHoc: string;
      }>;
      return rows.map((r) => {
        const ns = giaiMaHoacCheNgaySinh(r.NgaySinhMaHoa, duocXemFull);
        return {
          maHV: r.MaHV,
          hoDem: r.HoDem,
          ten: r.Ten,
          hoTen: `${r.HoDem} ${r.Ten}`,
          ngaySinh: ns.ngaySinh,
          daCheNgaySinh: ns.daChe,
          maGiaDanh: r.MaGiaDanh,
          gioiTinh: r.GioiTinh,
          maCapBac: r.MaCapBac,
          tenCapBac: r.TenCapBac,
          maNganh: r.MaNganh,
          tenNganh: r.TenNganh,
          maDV: r.MaDV,
          tenDV: r.TenDV,
          khoaHoc: r.KhoaHoc,
        };
      });
    }
    case "don-vi": {
      const rows = db
        .prepare(
          `SELECT d.MaDV AS maDV, d.TenDV AS tenDV, d.CapDV AS capDV, d.MaDVCapTren AS maDVCapTren, p.TenDV AS tenDVCapTren
             FROM DONVI d LEFT JOIN DONVI p ON p.MaDV = d.MaDVCapTren
            ORDER BY d.MaDV`,
        )
        .all() as Array<{ maDV: string; tenDV: string; capDV: string; maDVCapTren: string | null; tenDVCapTren: string | null }>;
      return q ? rows.filter((r) => `${r.maDV} ${r.tenDV}`.toLowerCase().includes(q)) : rows;
    }
    case "can-bo": {
      const rows = db
        .prepare(
          `SELECT cb.MaCB AS maCB, cb.HoDem AS hoDem, cb.Ten AS ten, cb.HoDem || ' ' || cb.Ten AS hoTen,
                  cb.MaCapBac AS maCapBac, dm.TenCapBac AS tenCapBac, cb.ChucVu AS chucVu, cb.MaDV AS maDV, dv.TenDV AS tenDV
             FROM CANBO cb
             JOIN DM_CAPBAC dm ON dm.MaCapBac = cb.MaCapBac
             JOIN DONVI dv ON dv.MaDV = cb.MaDV
            ORDER BY cb.MaCB`,
        )
        .all() as Array<Record<string, string>>;
      return q ? rows.filter((r) => `${r.maCB} ${r.hoTen} ${r.chucVu}`.toLowerCase().includes(q)) : rows;
    }
    case "dong-tac": {
      const rows = db
        .prepare(
          `SELECT MaDT AS maDT, MaDe AS maDe, TenDe AS tenDe, Phan AS phan, CauHoi AS cauHoi,
                  TenDT AS tenDT, KhauLenh AS khauLenh, YeuCauKyThuat AS yeuCauKyThuat,
                  DiemToiDa AS diemToiDa, ThuTu AS thuTu
             FROM DONGTAC ORDER BY MaDe, ThuTu`,
        )
        .all() as Array<Record<string, unknown>>;
      return q ? rows.filter((r) => `${r.maDT} ${r.maDe} ${r.tenDe} ${r.tenDT}`.toLowerCase().includes(q)) : rows;
    }
    case "loi-dong-tac": {
      const rows = db
        .prepare(
          `SELECT l.MaLoi AS maLoi, l.MaDT AS maDT, d.TenDT AS tenDT, l.TenLoi AS tenLoi, l.MoTa AS moTa
             FROM LOIDONGTAC l JOIN DONGTAC d ON d.MaDT = l.MaDT
            ORDER BY d.ThuTu, l.MaLoi`,
        )
        .all() as Array<Record<string, string>>;
      return q ? rows.filter((r) => `${r.maLoi} ${r.tenLoi} ${r.tenDT}`.toLowerCase().includes(q)) : rows;
    }
    case "xep-loai": {
      return db
        .prepare("SELECT MaXL AS maXL, TenXL AS tenXL, DiemTu AS diemTu, DiemDen AS diemDen FROM XEPLOAI ORDER BY DiemTu DESC")
        .all();
    }
    case "ban-cham": {
      return db
        .prepare(
          `SELECT b.MaBan AS maBan, b.MaBai AS maBai, bai.TenBai AS tenBai, bai.DiaDiem AS diaDiem,
                  b.TrangThai AS trangThai, b.LanDongBoCuoi AS lanDongBoCuoi
             FROM BANCHAM b JOIN BAIKIEMTRA bai ON bai.MaBai = b.MaBai
            ORDER BY b.MaBan`,
        )
        .all();
    }
    case "bai-kiem-tra": {
      return db
        .prepare("SELECT MaBai AS maBai, TenBai AS tenBai, DiaDiem AS diaDiem, SoBanChuKhao AS soBanChuKhao FROM BAIKIEMTRA ORDER BY MaBai")
        .all();
    }
  }
}

function xuLyLoiSqlite(err: unknown): never {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("UNIQUE constraint failed")) throw new ApiError(409, "TRUNG_MA", "Mã hoặc giá trị duy nhất đã tồn tại");
  if (msg.includes("FOREIGN KEY constraint failed")) throw duLieuSai("Mã tham chiếu không tồn tại trong hệ thống");
  if (msg.includes("CHECK constraint failed")) throw duLieuSai("Giá trị nhập không hợp lệ theo ràng buộc dữ liệu");
  throw err;
}

export function themDanhMuc(db: Db, nd: NguoiDungPhien, loai: LoaiDanhMuc, body: Record<string, unknown>) {
  try {
    return db.transaction(() => {
      switch (loai) {
        case "hoc-vien": {
          const maHV = str(body.maHV, "Mã học viên");
          const hoDem = str(body.hoDem, "Họ đệm");
          const ten = str(body.ten, "Tên");
          const ngaySinh = str(body.ngaySinh, "Ngày sinh");
          if (!/^\d{4}-\d{2}-\d{2}$/.test(ngaySinh)) throw duLieuSai("Ngày sinh phải có dạng YYYY-MM-DD");
          const gioiTinh = str(body.gioiTinh, "Giới tính");
          if (gioiTinh !== "Nam" && gioiTinh !== "Nữ") throw duLieuSai("Giới tính phải là Nam hoặc Nữ");
          const maCapBac = str(body.maCapBac, "Cấp bậc");
          const maNganh = str(body.maNganh, "Ngành");
          const maDV = str(body.maDV, "Đơn vị");
          const khoaHoc = str(body.khoaHoc, "Khoá học");

          const ngaySinhMaHoa = maHoaAes(ngaySinh);
          const gd = maGiaDanh(maHV);
          db.prepare(
            `INSERT INTO HOCVIEN (MaHV, HoDem, Ten, NgaySinhMaHoa, MaGiaDanh, GioiTinh, MaCapBac, MaNganh, MaDV, KhoaHoc)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(maHV, hoDem, ten, ngaySinhMaHoa, gd, gioiTinh, maCapBac, maNganh, maDV, khoaHoc);
          ghiThayDoi(db, "HOCVIEN", maHV, "TaoMoi", null, `${hoDem} ${ten} (${maDV})`, nd.maND, "Thêm danh mục học viên");
          return { maHV, hoDem, ten, hoTen: `${hoDem} ${ten}`, ngaySinh, daCheNgaySinh: false, maGiaDanh: gd, gioiTinh, maCapBac, maNganh, maDV, khoaHoc };
        }
        case "don-vi": {
          const maDV = str(body.maDV, "Mã đơn vị");
          const tenDV = str(body.tenDV, "Tên đơn vị");
          const capDV = str(body.capDV, "Cấp đơn vị");
          const maDVCapTren = str(body.maDVCapTren, "Đơn vị cấp trên", false) || null;
          db.prepare("INSERT INTO DONVI (MaDV, TenDV, CapDV, MaDVCapTren) VALUES (?, ?, ?, ?)").run(maDV, tenDV, capDV, maDVCapTren);
          ghiThayDoi(db, "DONVI", maDV, "TaoMoi", null, `${tenDV} (${capDV})`, nd.maND, "Thêm danh mục đơn vị");
          return { maDV, tenDV, capDV, maDVCapTren };
        }
        case "can-bo": {
          const maCB = str(body.maCB, "Mã cán bộ");
          const hoDem = str(body.hoDem, "Họ đệm");
          const ten = str(body.ten, "Tên");
          const maCapBac = str(body.maCapBac, "Cấp bậc");
          const chucVu = str(body.chucVu, "Chức vụ");
          const maDV = str(body.maDV, "Đơn vị");
          db.prepare("INSERT INTO CANBO (MaCB, HoDem, Ten, MaCapBac, ChucVu, MaDV) VALUES (?, ?, ?, ?, ?, ?)").run(
            maCB,
            hoDem,
            ten,
            maCapBac,
            chucVu,
            maDV,
          );
          ghiThayDoi(db, "CANBO", maCB, "TaoMoi", null, `${hoDem} ${ten} - ${chucVu}`, nd.maND, "Thêm danh mục cán bộ");
          return { maCB, hoDem, ten, hoTen: `${hoDem} ${ten}`, maCapBac, chucVu, maDV };
        }
        case "dong-tac": {
          const maDT = str(body.maDT, "Mã động tác");
          const maDe = str(body.maDe, "Mã đề", false) || "DE01";
          const tenDe = str(body.tenDe, "Tên đề", false) || maDe;
          const phan = str(body.phan, "Phần", false) || "Lý thuyết";
          const cauHoi = str(body.cauHoi, "Câu hỏi", false) || "";
          const tenDT = str(body.tenDT, "Tên động tác");
          const khauLenh = str(body.khauLenh, "Khẩu lệnh");
          const yeuCauKyThuat = str(body.yeuCauKyThuat, "Yêu cầu kỹ thuật");
          const diemToiDa = num(body.diemToiDa, "Điểm tối đa");
          const thuTu = num(body.thuTu, "Thứ tự");
          db.prepare(
            "INSERT INTO DONGTAC (MaDT, MaDe, TenDe, Phan, CauHoi, TenDT, KhauLenh, YeuCauKyThuat, DiemToiDa, ThuTu) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          ).run(maDT, maDe, tenDe, phan, cauHoi, tenDT, khauLenh, yeuCauKyThuat, diemToiDa, thuTu);
          ghiThayDoi(db, "DONGTAC", maDT, "TaoMoi", null, tenDT, nd.maND, "Thêm danh mục động tác");
          return { maDT, maDe, tenDe, phan, cauHoi, tenDT, khauLenh, yeuCauKyThuat, diemToiDa, thuTu };
        }
        case "loi-dong-tac": {
          const maLoi = str(body.maLoi, "Mã lỗi");
          const maDT = str(body.maDT, "Động tác");
          const tenLoi = str(body.tenLoi, "Tên lỗi");
          const moTa = str(body.moTa, "Mô tả");
          db.prepare("INSERT INTO LOIDONGTAC (MaLoi, MaDT, TenLoi, MoTa) VALUES (?, ?, ?, ?)").run(maLoi, maDT, tenLoi, moTa);
          ghiThayDoi(db, "LOIDONGTAC", maLoi, "TaoMoi", null, `${maDT}: ${tenLoi}`, nd.maND, "Thêm danh mục lỗi động tác");
          return { maLoi, maDT, tenLoi, moTa };
        }
        case "xep-loai": {
          const maXL = str(body.maXL, "Mã xếp loại");
          const tenXL = str(body.tenXL, "Tên xếp loại");
          const diemTu = num(body.diemTu, "Điểm từ");
          const diemDen = num(body.diemDen, "Điểm đến");
          if (diemTu >= diemDen) throw duLieuSai("Điểm từ phải nhỏ hơn điểm đến");
          db.prepare("INSERT INTO XEPLOAI (MaXL, TenXL, DiemTu, DiemDen) VALUES (?, ?, ?, ?)").run(maXL, tenXL, diemTu, diemDen);
          ghiThayDoi(db, "XEPLOAI", maXL, "TaoMoi", null, `${tenXL} (${diemTu}-${diemDen})`, nd.maND, "Thêm danh mục xếp loại");
          return { maXL, tenXL, diemTu, diemDen };
        }
        case "ban-cham": {
          const maBan = str(body.maBan, "Mã bàn");
          const maBai = str(body.maBai, "Bãi kiểm tra");
          const trangThai = str(body.trangThai, "Trạng thái") || "Trực tuyến";
          db.prepare("INSERT INTO BANCHAM (MaBan, MaBai, TrangThai) VALUES (?, ?, ?)").run(maBan, maBai, trangThai);
          ghiThayDoi(db, "BANCHAM", maBan, "TaoMoi", null, `${maBai} (${trangThai})`, nd.maND, "Thêm danh mục bàn chấm");
          return { maBan, maBai, trangThai };
        }
        case "bai-kiem-tra": {
          const maBai = str(body.maBai, "Mã bãi");
          const tenBai = str(body.tenBai, "Tên bãi");
          const diaDiem = str(body.diaDiem, "Địa điểm");
          const soBanChuKhao = num(body.soBanChuKhao, "Số bàn chủ khảo");
          db.prepare("INSERT INTO BAIKIEMTRA (MaBai, TenBai, DiaDiem, SoBanChuKhao) VALUES (?, ?, ?, ?)").run(
            maBai,
            tenBai,
            diaDiem,
            soBanChuKhao,
          );
          ghiThayDoi(db, "BAIKIEMTRA", maBai, "TaoMoi", null, tenBai, nd.maND, "Thêm danh mục bãi kiểm tra");
          return { maBai, tenBai, diaDiem, soBanChuKhao };
        }
      }
    })();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    xuLyLoiSqlite(err);
  }
}

export function suaDanhMuc(db: Db, nd: NguoiDungPhien, loai: LoaiDanhMuc, ma: string, body: Record<string, unknown>) {
  try {
    return db.transaction(() => {
      switch (loai) {
        case "hoc-vien": {
          const cu = db.prepare("SELECT * FROM HOCVIEN WHERE MaHV = ?").get(ma) as Record<string, string> | undefined;
          if (!cu) throw khongTimThay("học viên");
          const hoDem = str(body.hoDem, "Họ đệm");
          const ten = str(body.ten, "Tên");
          const gioiTinh = str(body.gioiTinh, "Giới tính");
          if (gioiTinh !== "Nam" && gioiTinh !== "Nữ") throw duLieuSai("Giới tính phải là Nam hoặc Nữ");
          const maCapBac = str(body.maCapBac, "Cấp bậc");
          const maNganh = str(body.maNganh, "Ngành");
          const maDV = str(body.maDV, "Đơn vị");
          const khoaHoc = str(body.khoaHoc, "Khoá học");

          let ngaySinhMaHoa = cu.NgaySinhMaHoa!;
          const ngaySinhMoi = typeof body.ngaySinh === "string" ? body.ngaySinh.trim() : "";
          if (ngaySinhMoi && !ngaySinhMoi.startsWith("/**/")) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(ngaySinhMoi)) throw duLieuSai("Ngày sinh phải có dạng YYYY-MM-DD");
            ngaySinhMaHoa = maHoaAes(ngaySinhMoi);
            ghiThayDoi(db, "HOCVIEN", ma, "NgaySinhMaHoa", "***", "***", nd.maND, "Cập nhật ngày sinh học viên");
          }
          const gd = maGiaDanh(ma);
          db.prepare(
            `UPDATE HOCVIEN
                SET HoDem = ?, Ten = ?, NgaySinhMaHoa = ?, MaGiaDanh = ?, GioiTinh = ?, MaCapBac = ?, MaNganh = ?, MaDV = ?, KhoaHoc = ?
              WHERE MaHV = ?`,
          ).run(hoDem, ten, ngaySinhMaHoa, gd, gioiTinh, maCapBac, maNganh, maDV, khoaHoc, ma);
          ghiThayDoi(db, "HOCVIEN", ma, "CapNhat", `${cu.HoDem} ${cu.Ten} (${cu.MaDV})`, `${hoDem} ${ten} (${maDV})`, nd.maND, "Sửa danh mục học viên");
          return { maHV: ma, hoDem, ten, hoTen: `${hoDem} ${ten}`, maGiaDanh: gd, gioiTinh, maCapBac, maNganh, maDV, khoaHoc };
        }
        case "don-vi": {
          const cu = db.prepare("SELECT * FROM DONVI WHERE MaDV = ?").get(ma) as Record<string, string | null> | undefined;
          if (!cu) throw khongTimThay("đơn vị");
          const tenDV = str(body.tenDV, "Tên đơn vị");
          const capDV = str(body.capDV, "Cấp đơn vị");
          const maDVCapTren = str(body.maDVCapTren, "Đơn vị cấp trên", false) || null;
          db.prepare("UPDATE DONVI SET TenDV = ?, CapDV = ?, MaDVCapTren = ? WHERE MaDV = ?").run(tenDV, capDV, maDVCapTren, ma);
          ghiThayDoi(db, "DONVI", ma, "TenDV", cu.TenDV, tenDV, nd.maND, "Sửa danh mục đơn vị");
          return { maDV: ma, tenDV, capDV, maDVCapTren };
        }
        case "can-bo": {
          const cu = db.prepare("SELECT * FROM CANBO WHERE MaCB = ?").get(ma) as Record<string, string> | undefined;
          if (!cu) throw khongTimThay("cán bộ");
          const hoDem = str(body.hoDem, "Họ đệm");
          const ten = str(body.ten, "Tên");
          const maCapBac = str(body.maCapBac, "Cấp bậc");
          const chucVu = str(body.chucVu, "Chức vụ");
          const maDV = str(body.maDV, "Đơn vị");
          db.prepare("UPDATE CANBO SET HoDem = ?, Ten = ?, MaCapBac = ?, ChucVu = ?, MaDV = ? WHERE MaCB = ?").run(
            hoDem,
            ten,
            maCapBac,
            chucVu,
            maDV,
            ma,
          );
          ghiThayDoi(db, "CANBO", ma, "CapNhat", `${cu.HoDem} ${cu.Ten} - ${cu.ChucVu}`, `${hoDem} ${ten} - ${chucVu}`, nd.maND, "Sửa danh mục cán bộ");
          return { maCB: ma, hoDem, ten, hoTen: `${hoDem} ${ten}`, maCapBac, chucVu, maDV };
        }
        case "dong-tac": {
          const cu = db.prepare("SELECT * FROM DONGTAC WHERE MaDT = ?").get(ma) as Record<string, unknown> | undefined;
          if (!cu) throw khongTimThay("động tác");
          const maDe = str(body.maDe, "Mã đề", false) || (typeof cu.MaDe === "string" ? cu.MaDe : "DE01");
          const tenDe = str(body.tenDe, "Tên đề", false) || (typeof cu.TenDe === "string" ? cu.TenDe : maDe);
          const phan = str(body.phan, "Phần", false) || (typeof cu.Phan === "string" ? cu.Phan : "Lý thuyết");
          const cauHoi = str(body.cauHoi, "Câu hỏi", false) || (typeof cu.CauHoi === "string" ? cu.CauHoi : "");
          const tenDT = str(body.tenDT, "Tên động tác");
          const khauLenh = str(body.khauLenh, "Khẩu lệnh");
          const yeuCauKyThuat = str(body.yeuCauKyThuat, "Yêu cầu kỹ thuật");
          const diemToiDa = num(body.diemToiDa, "Điểm tối đa");
          const thuTu = num(body.thuTu, "Thứ tự");
          db.prepare(
            "UPDATE DONGTAC SET MaDe = ?, TenDe = ?, Phan = ?, CauHoi = ?, TenDT = ?, KhauLenh = ?, YeuCauKyThuat = ?, DiemToiDa = ?, ThuTu = ? WHERE MaDT = ?",
          ).run(maDe, tenDe, phan, cauHoi, tenDT, khauLenh, yeuCauKyThuat, diemToiDa, thuTu, ma);
          ghiThayDoi(db, "DONGTAC", ma, "CapNhat", String(cu.TenDT), tenDT, nd.maND, "Sửa danh mục động tác");
          return { maDT: ma, maDe, tenDe, phan, cauHoi, tenDT, khauLenh, yeuCauKyThuat, diemToiDa, thuTu };
        }
        case "loi-dong-tac": {
          const cu = db.prepare("SELECT * FROM LOIDONGTAC WHERE MaLoi = ?").get(ma) as Record<string, string> | undefined;
          if (!cu) throw khongTimThay("lỗi động tác");
          const maDT = str(body.maDT, "Động tác");
          const tenLoi = str(body.tenLoi, "Tên lỗi");
          const moTa = str(body.moTa, "Mô tả");
          db.prepare("UPDATE LOIDONGTAC SET MaDT = ?, TenLoi = ?, MoTa = ? WHERE MaLoi = ?").run(maDT, tenLoi, moTa, ma);
          ghiThayDoi(db, "LOIDONGTAC", ma, "TenLoi", cu.TenLoi, tenLoi, nd.maND, "Sửa danh mục lỗi động tác");
          return { maLoi: ma, maDT, tenLoi, moTa };
        }
        case "xep-loai": {
          const cu = db.prepare("SELECT * FROM XEPLOAI WHERE MaXL = ?").get(ma) as Record<string, unknown> | undefined;
          if (!cu) throw khongTimThay("xếp loại");
          const tenXL = str(body.tenXL, "Tên xếp loại");
          const diemTu = num(body.diemTu, "Điểm từ");
          const diemDen = num(body.diemDen, "Điểm đến");
          if (diemTu >= diemDen) throw duLieuSai("Điểm từ phải nhỏ hơn điểm đến");
          db.prepare("UPDATE XEPLOAI SET TenXL = ?, DiemTu = ?, DiemDen = ? WHERE MaXL = ?").run(tenXL, diemTu, diemDen, ma);
          ghiThayDoi(db, "XEPLOAI", ma, "CapNhat", `${cu.TenXL} (${cu.DiemTu}-${cu.DiemDen})`, `${tenXL} (${diemTu}-${diemDen})`, nd.maND, "Sửa danh mục xếp loại");
          return { maXL: ma, tenXL, diemTu, diemDen };
        }
        case "ban-cham": {
          const cu = db.prepare("SELECT * FROM BANCHAM WHERE MaBan = ?").get(ma) as Record<string, string> | undefined;
          if (!cu) throw khongTimThay("bàn chấm");
          const maBai = str(body.maBai, "Bãi kiểm tra");
          const trangThai = str(body.trangThai, "Trạng thái");
          db.prepare("UPDATE BANCHAM SET MaBai = ?, TrangThai = ? WHERE MaBan = ?").run(maBai, trangThai, ma);
          ghiThayDoi(db, "BANCHAM", ma, "CapNhat", `${cu.MaBai}/${cu.TrangThai}`, `${maBai}/${trangThai}`, nd.maND, "Sửa danh mục bàn chấm");
          return { maBan: ma, maBai, trangThai };
        }
        case "bai-kiem-tra": {
          const cu = db.prepare("SELECT * FROM BAIKIEMTRA WHERE MaBai = ?").get(ma) as Record<string, unknown> | undefined;
          if (!cu) throw khongTimThay("bãi kiểm tra");
          const tenBai = str(body.tenBai, "Tên bãi");
          const diaDiem = str(body.diaDiem, "Địa điểm");
          const soBanChuKhao = num(body.soBanChuKhao, "Số bàn chủ khảo");
          db.prepare("UPDATE BAIKIEMTRA SET TenBai = ?, DiaDiem = ?, SoBanChuKhao = ? WHERE MaBai = ?").run(
            tenBai,
            diaDiem,
            soBanChuKhao,
            ma,
          );
          ghiThayDoi(db, "BAIKIEMTRA", ma, "TenBai", String(cu.TenBai), tenBai, nd.maND, "Sửa danh mục bãi kiểm tra");
          return { maBai: ma, tenBai, diaDiem, soBanChuKhao };
        }
      }
    })();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    xuLyLoiSqlite(err);
  }
}
