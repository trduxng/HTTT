/**
 * M08 Quản trị hệ thống (MC-0 Thẻ 2 & Thẻ 3):
 * - Quản lý NGUOIDUNG + NGUOIDUNG_VAITRO (HoSo, MaDVPhamVi), mở khoá, đặt lại mật khẩu (1 lần, cập nhật DoiMatKhauLuc).
 * - Xem NHATKY_TRUYCAP, NHATKY_THAYDOI và kiểm tra chuỗi MaBamChuoi.
 * - Sao lưu SQLite (db.backup), quét toàn vẹn MaKiemTra (PHIEUCHAM & KETQUA — TH2), dọn ảnh minh chứng quá HanLuuTru.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";

import { ghiThayDoi, ghiTruyCap, kiemChuoiThayDoi, nowIso, todayIso } from "../../core/audit.js";
import { parseThoiDiem, type NguoiDungPhien } from "../../core/auth.js";
import { dbPath } from "../../core/config.js";
import { bamMatKhau, maKiemTraKetQua, maKiemTraPhieu } from "../../core/crypto.js";
import { closeDb, getDb, type Db } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";
import { HO_SO, type HoSo } from "../../core/hoso.js";

const TRANG_THAI_ND = ["Hoạt động", "Khoá", "Ngừng"] as const;

function sinhMatKhauNgauNhien(): string {
  const kyTu = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$%";
  const bytes = crypto.randomBytes(12);
  let kq = "";
  for (let i = 0; i < 12; i++) kq += kyTu[bytes[i]! % kyTu.length];
  return kq;
}

function thuMucSaoLuu(db: Db): string {
  const goc = db.name && db.name !== ":memory:" ? path.dirname(db.name) : path.dirname(dbPath());
  return path.join(goc, "backups");
}

function nowIsoMs(): string {
  const d = new Date();
  return `${nowIso(d)}.${String(d.getMilliseconds()).padStart(3, "0")}`;
}

export function danhSachNguoiDung(db: Db, q?: string) {
  const now = Date.now();
  const rows = db
    .prepare(
      `SELECT n.MaND, n.TenDangNhap, n.MaCB, n.MaHV, n.TrangThai, n.SoLanSai, n.KhoaDen, n.DoiMatKhauLuc,
              COALESCE(cb.HoDem || ' ' || cb.Ten, hv.HoDem || ' ' || hv.Ten, n.TenDangNhap) AS HoTen,
              nv.MaVT, vt.TenVT, nv.HoSo, nv.MaDVPhamVi, dv.TenDV AS TenDVPhamVi, nv.TuNgay, nv.DenNgay
         FROM NGUOIDUNG n
         LEFT JOIN CANBO cb ON cb.MaCB = n.MaCB
         LEFT JOIN HOCVIEN hv ON hv.MaHV = n.MaHV
         LEFT JOIN NGUOIDUNG_VAITRO nv ON nv.MaND = n.MaND
         LEFT JOIN VAITRO vt ON vt.MaVT = nv.MaVT
         LEFT JOIN DONVI dv ON dv.MaDV = nv.MaDVPhamVi
        ORDER BY n.MaND`,
    )
    .all() as Array<{
    MaND: string;
    TenDangNhap: string;
    MaCB: string | null;
    MaHV: string | null;
    TrangThai: string;
    SoLanSai: number;
    KhoaDen: string | null;
    DoiMatKhauLuc: string | null;
    HoTen: string;
    MaVT: string | null;
    TenVT: string | null;
    HoSo: HoSo | null;
    MaDVPhamVi: string | null;
    TenDVPhamVi: string | null;
    TuNgay: string | null;
    DenNgay: string | null;
  }>;

  const kw = q?.trim().toLowerCase() ?? "";
  return rows
    .map((r) => {
      const khoaDenMs = parseThoiDiem(r.KhoaDen);
      return {
        maND: r.MaND,
        tenDangNhap: r.TenDangNhap,
        hoTen: r.HoTen,
        maCB: r.MaCB,
        maHV: r.MaHV,
        trangThai: r.TrangThai,
        soLanSai: r.SoLanSai,
        khoaDen: r.KhoaDen,
        dangBiKhoaTam: khoaDenMs !== null && khoaDenMs > now,
        doiMatKhauLuc: r.DoiMatKhauLuc,
        maVT: r.MaVT,
        tenVT: r.TenVT,
        hoSo: r.HoSo ?? "MacDinh",
        maDVPhamVi: r.MaDVPhamVi,
        tenDVPhamVi: r.TenDVPhamVi,
        tuNgay: r.TuNgay,
        denNgay: r.DenNgay,
      };
    })
    .filter((r) => (!kw ? true : `${r.maND} ${r.tenDangNhap} ${r.hoTen} ${r.tenVT ?? ""}`.toLowerCase().includes(kw)));
}

export function thamChieuNguoiDung(db: Db) {
  return {
    vaiTro: db.prepare("SELECT MaVT AS ma, TenVT AS ten FROM VAITRO ORDER BY MaVT").all(),
    hoSo: [...HO_SO],
    donVi: db.prepare("SELECT MaDV AS ma, TenDV AS ten, CapDV AS capDV FROM DONVI ORDER BY MaDV").all(),
    canBo: db.prepare("SELECT MaCB AS ma, HoDem || ' ' || Ten AS hoTen, ChucVu AS chucVu FROM CANBO ORDER BY MaCB").all(),
  };
}

export async function taoNguoiDung(db: Db, nd: NguoiDungPhien, body: Record<string, unknown>) {
  const tenDangNhap = typeof body.tenDangNhap === "string" ? body.tenDangNhap.trim() : "";
  if (!tenDangNhap) throw duLieuSai("Tên đăng nhập không được để trống");
  const maVT = typeof body.maVT === "string" ? body.maVT.trim() : "";
  if (!maVT) throw duLieuSai("Vai trò không được để trống");
  const hoSo = (typeof body.hoSo === "string" ? body.hoSo.trim() : "MacDinh") as HoSo;
  if (!(HO_SO as readonly string[]).includes(hoSo)) throw duLieuSai("Hồ sơ người dùng không hợp lệ");

  const maCB = typeof body.maCB === "string" && body.maCB.trim() ? body.maCB.trim() : null;
  const maHV = typeof body.maHV === "string" && body.maHV.trim() ? body.maHV.trim() : null;
  const maDVPhamVi = typeof body.maDVPhamVi === "string" && body.maDVPhamVi.trim() ? body.maDVPhamVi.trim() : null;
  const tuNgay = typeof body.tuNgay === "string" && body.tuNgay.trim() ? body.tuNgay.trim() : todayIso();
  const denNgay = typeof body.denNgay === "string" && body.denNgay.trim() ? body.denNgay.trim() : null;

  const matKhauNhap = typeof body.matKhau === "string" ? body.matKhau : "";
  const matKhauMoi = matKhauNhap ? matKhauNhap : sinhMatKhauNgauNhien();
  if (matKhauMoi.length < 8) throw duLieuSai("Mật khẩu phải có ít nhất 8 ký tự");

  if (db.prepare("SELECT 1 FROM NGUOIDUNG WHERE TenDangNhap = ?").get(tenDangNhap)) {
    throw new ApiError(409, "TRUNG_TEN_DANG_NHAP", `Tên đăng nhập ${tenDangNhap} đã tồn tại`);
  }

  const { matKhauBam, muoi } = await bamMatKhau(matKhauMoi);
  const maxRow = db
    .prepare("SELECT MaND FROM NGUOIDUNG WHERE MaND LIKE 'ND%' ORDER BY LENGTH(MaND) DESC, MaND DESC LIMIT 1")
    .get() as { MaND: string } | undefined;
  const soTiep = maxRow ? Number(maxRow.MaND.slice(2)) + 1 : 1;
  const maND = `ND${String(Number.isFinite(soTiep) ? soTiep : Date.now()).padStart(4, "0")}`;

  try {
    db.transaction(() => {
      db.prepare(
        `INSERT INTO NGUOIDUNG (MaND, TenDangNhap, MatKhauBam, Muoi, MaCB, MaHV, TrangThai, SoLanSai)
         VALUES (?, ?, ?, ?, ?, ?, 'Hoạt động', 0)`,
      ).run(maND, tenDangNhap, matKhauBam, muoi, maCB, maHV);
      db.prepare(
        `INSERT INTO NGUOIDUNG_VAITRO (MaND, MaVT, MaDVPhamVi, TuNgay, DenNgay, HoSo)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(maND, maVT, maDVPhamVi, tuNgay, denNgay, hoSo);
      ghiThayDoi(
        db,
        "NGUOIDUNG",
        maND,
        "TaoMoi",
        null,
        `${tenDangNhap} (${maVT}/${hoSo}${maDVPhamVi ? `/${maDVPhamVi}` : ""})`,
        nd.maND,
        "Quản trị tạo tài khoản",
      );
    })();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("FOREIGN KEY")) throw duLieuSai("Mã vai trò, cán bộ, học viên hoặc đơn vị không tồn tại");
    throw err;
  }

  return { maND, tenDangNhap, maVT, hoSo, maDVPhamVi, matKhauMoi };
}

export function capNhatNguoiDung(db: Db, nd: NguoiDungPhien, maND: string, body: Record<string, unknown>) {
  const cu = db
    .prepare("SELECT MaND, TenDangNhap, TrangThai FROM NGUOIDUNG WHERE MaND = ?")
    .get(maND) as { MaND: string; TenDangNhap: string; TrangThai: string } | undefined;
  if (!cu) throw khongTimThay("tài khoản người dùng");

  const trangThai = typeof body.trangThai === "string" ? body.trangThai.trim() : cu.TrangThai;
  if (!(TRANG_THAI_ND as readonly string[]).includes(trangThai)) throw duLieuSai("Trạng thái tài khoản không hợp lệ");
  if (maND === nd.maND && trangThai !== "Hoạt động") {
    throw duLieuSai("Không thể tự khoá hoặc ngừng tài khoản đang đăng nhập");
  }

  const maVT = typeof body.maVT === "string" ? body.maVT.trim() : "";
  const hoSo = (typeof body.hoSo === "string" ? body.hoSo.trim() : "MacDinh") as HoSo;
  if (maVT && !(HO_SO as readonly string[]).includes(hoSo)) throw duLieuSai("Hồ sơ người dùng không hợp lệ");
  const maDVPhamVi = typeof body.maDVPhamVi === "string" && body.maDVPhamVi.trim() ? body.maDVPhamVi.trim() : null;
  const tuNgay = typeof body.tuNgay === "string" && body.tuNgay.trim() ? body.tuNgay.trim() : todayIso();
  const denNgay = typeof body.denNgay === "string" && body.denNgay.trim() ? body.denNgay.trim() : null;

  try {
    db.transaction(() => {
      if (trangThai !== cu.TrangThai) {
        db.prepare("UPDATE NGUOIDUNG SET TrangThai = ? WHERE MaND = ?").run(trangThai, maND);
        ghiThayDoi(db, "NGUOIDUNG", maND, "TrangThai", cu.TrangThai, trangThai, nd.maND, "Quản trị cập nhật trạng thái");
      }
      if (maVT) {
        const vtCu = db
          .prepare("SELECT MaVT, HoSo, MaDVPhamVi FROM NGUOIDUNG_VAITRO WHERE MaND = ?")
          .all(maND) as Array<{ MaVT: string; HoSo: string; MaDVPhamVi: string | null }>;
        db.prepare("DELETE FROM NGUOIDUNG_VAITRO WHERE MaND = ?").run(maND);
        db.prepare(
          `INSERT INTO NGUOIDUNG_VAITRO (MaND, MaVT, MaDVPhamVi, TuNgay, DenNgay, HoSo)
           VALUES (?, ?, ?, ?, ?, ?)`,
        ).run(maND, maVT, maDVPhamVi, tuNgay, denNgay, hoSo);
        const cuStr = vtCu.map((x) => `${x.MaVT}/${x.HoSo}/${x.MaDVPhamVi ?? "*"}`).join(",");
        const moiStr = `${maVT}/${hoSo}/${maDVPhamVi ?? "*"}`;
        if (cuStr !== moiStr) {
          ghiThayDoi(db, "NGUOIDUNG_VAITRO", maND, "PhanQuyen", cuStr || null, moiStr, nd.maND, "Quản trị gán vai trò và phạm vi");
        }
      }
    })();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("FOREIGN KEY")) throw duLieuSai("Vai trò hoặc đơn vị phạm vi không tồn tại");
    throw err;
  }

  return danhSachNguoiDung(db).find((u) => u.maND === maND);
}

export function moKhoaNguoiDung(db: Db, nd: NguoiDungPhien, maND: string, ip: string) {
  const cu = db
    .prepare("SELECT MaND, TrangThai, SoLanSai, KhoaDen FROM NGUOIDUNG WHERE MaND = ?")
    .get(maND) as { MaND: string; TrangThai: string; SoLanSai: number; KhoaDen: string | null } | undefined;
  if (!cu) throw khongTimThay("tài khoản người dùng");

  db.transaction(() => {
    db.prepare("UPDATE NGUOIDUNG SET TrangThai = 'Hoạt động', SoLanSai = 0, KhoaDen = NULL WHERE MaND = ?").run(maND);
    ghiThayDoi(
      db,
      "NGUOIDUNG",
      maND,
      "MoKhoa",
      `${cu.TrangThai}${cu.KhoaDen ? ` (${cu.KhoaDen})` : ""}`,
      "Hoạt động",
      nd.maND,
      "Quản trị mở khoá tài khoản",
    );
    ghiTruyCap(db, nd.maND, ip, `MO_KHOA ${maND}`, "Thành công");
  })();

  return danhSachNguoiDung(db).find((u) => u.maND === maND);
}

export async function datLaiMatKhau(db: Db, nd: NguoiDungPhien, maND: string, matKhauTuyChon?: string) {
  const cu = db.prepare("SELECT MaND, TenDangNhap FROM NGUOIDUNG WHERE MaND = ?").get(maND) as { MaND: string; TenDangNhap: string } | undefined;
  if (!cu) throw khongTimThay("tài khoản người dùng");

  const matKhauMoi = matKhauTuyChon?.trim() ? matKhauTuyChon.trim() : sinhMatKhauNgauNhien();
  if (matKhauMoi.length < 8) throw duLieuSai("Mật khẩu mới phải có ít nhất 8 ký tự");

  const { matKhauBam, muoi } = await bamMatKhau(matKhauMoi);
  const luc = nowIsoMs();

  db.transaction(() => {
    db.prepare(
      `UPDATE NGUOIDUNG
          SET MatKhauBam = ?, Muoi = ?, DoiMatKhauLuc = ?, SoLanSai = 0, KhoaDen = NULL
        WHERE MaND = ?`,
    ).run(matKhauBam, muoi, luc, maND);
    ghiThayDoi(db, "NGUOIDUNG", maND, "MatKhauBam", "***", "***", nd.maND, "Quản trị đặt lại mật khẩu");
  })();

  return { maND, tenDangNhap: cu.TenDangNhap, matKhauMoi, doiMatKhauLuc: luc };
}

export function xemNhatKyTruyCap(db: Db, opts: { ketQua?: string; q?: string; limit?: number } = {}) {
  const limit = Math.min(Math.max(Number(opts.limit) || 100, 1), 500);
  const where: string[] = ["1=1"];
  const params: unknown[] = [];
  if (opts.ketQua === "Thành công" || opts.ketQua === "Thất bại") {
    where.push("nk.KetQua = ?");
    params.push(opts.ketQua);
  }
  if (opts.q?.trim()) {
    const kw = `%${opts.q.trim().toLowerCase()}%`;
    where.push("(LOWER(COALESCE(nd.TenDangNhap, '')) LIKE ? OR LOWER(nk.HanhDong) LIKE ? OR LOWER(nk.MayTram) LIKE ?)");
    params.push(kw, kw, kw);
  }
  params.push(limit);

  return db
    .prepare(
      `SELECT nk.MaNK AS maNK, nk.MaND AS maND, nd.TenDangNhap AS tenDangNhap,
              nk.ThoiDiem AS thoiDiem, nk.MayTram AS mayTram, nk.HanhDong AS hanhDong, nk.KetQua AS ketQua
         FROM NHATKY_TRUYCAP nk
         LEFT JOIN NGUOIDUNG nd ON nd.MaND = nk.MaND
        WHERE ${where.join(" AND ")}
        ORDER BY nk.MaNK DESC
        LIMIT ?`,
    )
    .all(...params);
}

export function xemNhatKyThayDoi(db: Db, opts: { tenBang?: string; q?: string; limit?: number } = {}) {
  const limit = Math.min(Math.max(Number(opts.limit) || 100, 1), 500);
  const where: string[] = ["1=1"];
  const params: unknown[] = [];
  if (opts.tenBang?.trim()) {
    where.push("nk.TenBang = ?");
    params.push(opts.tenBang.trim());
  }
  if (opts.q?.trim()) {
    const kw = `%${opts.q.trim().toLowerCase()}%`;
    where.push("(LOWER(nk.TenBang) LIKE ? OR LOWER(nk.KhoaBanGhi) LIKE ? OR LOWER(nk.TenTruong) LIKE ? OR LOWER(COALESCE(nd.TenDangNhap, '')) LIKE ?)");
    params.push(kw, kw, kw, kw);
  }
  params.push(limit);

  const danhSach = db
    .prepare(
      `SELECT nk.MaTD AS maTD, nk.TenBang AS tenBang, nk.KhoaBanGhi AS khoaBanGhi, nk.TenTruong AS tenTruong,
              nk.GiaTriCu AS giaTriCu, nk.GiaTriMoi AS giaTriMoi, nk.MaND AS maND, nd.TenDangNhap AS tenDangNhap,
              nk.ThoiDiem AS thoiDiem, nk.CanCu AS canCu, nk.MaBamChuoi AS maBamChuoi
         FROM NHATKY_THAYDOI nk
         LEFT JOIN NGUOIDUNG nd ON nd.MaND = nk.MaND
        WHERE ${where.join(" AND ")}
        ORDER BY nk.MaTD DESC
        LIMIT ?`,
    )
    .all(...params);

  return { danhSach, chuoi: kiemChuoiThayDoi(db) };
}

export function danhSachSaoLuu(db: Db) {
  const dir = thuMucSaoLuu(db);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".db"))
    .map((tenTep) => {
      const st = fs.statSync(path.join(dir, tenTep));
      return { tenTep, kichThuoc: st.size, thoiDiem: nowIso(st.mtime) };
    })
    .sort((a, b) => b.tenTep.localeCompare(a.tenTep));
}

export async function taoSaoLuu(db: Db, nd: NguoiDungPhien) {
  const dir = thuMucSaoLuu(db);
  fs.mkdirSync(dir, { recursive: true });
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
  const tenTep = `httt_${stamp}.db`;
  const dich = path.join(dir, tenTep);
  await db.backup(dich);
  const st = fs.statSync(dich);
  ghiThayDoi(db, "HETHONG", tenTep, "SaoLuu", null, `${st.size} bytes`, nd.maND, "Sao lưu CSDL SQLite");
  return { tenTep, kichThuoc: st.size, thoiDiem: nowIso(now) };
}

export function duongDanSaoLuuAnToan(db: Db, tenTep: string): string {
  const clean = tenTep.trim();
  if (!/^[a-zA-Z0-9._-]+\.db$/.test(clean) || path.basename(clean) !== clean) {
    throw duLieuSai("Tên tệp sao lưu không hợp lệ");
  }
  const full = path.join(thuMucSaoLuu(db), clean);
  if (!fs.existsSync(full)) throw khongTimThay(`tệp sao lưu ${clean}`);
  return full;
}

export async function phucHoiSaoLuu(db: Db, nd: NguoiDungPhien, tenTep: string) {
  if (!db.name || db.name === ":memory:") {
    throw duLieuSai("Không hỗ trợ phục hồi trực tiếp trên CSDL bộ nhớ tạm");
  }
  const src = duongDanSaoLuuAnToan(db, tenTep);

  // Kiểm tra tệp sao lưu có phải SQLite hợp lệ của hệ thống không trước khi ghi đè.
  let checkConn: Database.Database | null = null;
  try {
    checkConn = new Database(src, { readonly: true, fileMustExist: true });
    const n = (
      checkConn
        .prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('HOCVIEN','NGUOIDUNG','PHIEUCHAM','KETQUA')")
        .get() as { n: number }
    ).n;
    if (n < 4) throw duLieuSai("Tệp sao lưu không chứa cấu trúc bảng hợp lệ của hệ thống");
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw duLieuSai("Tệp sao lưu bị hỏng hoặc không phải định dạng SQLite hợp lệ");
  } finally {
    checkConn?.close();
  }

  const targetFile = db.name;
  const dir = thuMucSaoLuu(db);
  fs.mkdirSync(dir, { recursive: true });
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
  const tenBanDuPhong = `pre_restore_${stamp}.db`;
  await db.backup(path.join(dir, tenBanDuPhong));

  // Đóng kết nối dùng chung, xoá WAL/SHM cũ, chép đè tệp sao lưu rồi mở lại.
  closeDb();
  for (const s of ["-wal", "-shm"]) fs.rmSync(targetFile + s, { force: true });
  fs.copyFileSync(src, targetFile);

  const newDb = getDb();
  ghiThayDoi(newDb, "HETHONG", tenTep, "PhucHoi", tenBanDuPhong, tenTep, nd.maND, "Phục hồi CSDL từ bản sao lưu");
  return { ok: true, tenTep, banDuPhongTruocKhiPhucHoi: tenBanDuPhong, thoiDiem: nowIso() };
}

export function quetToanVen(db: Db, nd: NguoiDungPhien, ghiNhatKy = true) {
  const phieus = db
    .prepare(
      `SELECT SoPhieu, SoKH, MaHV, LanKT, TrangThai, MaKiemTra
         FROM PHIEUCHAM
        WHERE TrangThai = 'Đã xác nhận' OR MaKiemTra IS NOT NULL
        ORDER BY SoPhieu`,
    )
    .all() as Array<{ SoPhieu: string; SoKH: string; MaHV: string; LanKT: number; TrangThai: string; MaKiemTra: string | null }>;

  const stmtCT = db.prepare("SELECT MaDT, Diem FROM CT_PHIEUCHAM WHERE SoPhieu = ? ORDER BY MaDT");
  const phieuChamLoi: Array<{ soPhieu: string; soKH: string; maHV: string; trangThai: string; lyDo: string }> = [];

  for (const p of phieus) {
    const cts = stmtCT.all(p.SoPhieu) as Array<{ MaDT: string; Diem: number }>;
    const expected = maKiemTraPhieu(
      p.SoPhieu,
      p.SoKH,
      p.MaHV,
      p.LanKT,
      cts.map((c) => [c.MaDT, c.Diem]),
      p.TrangThai,
    );
    if (!p.MaKiemTra) {
      phieuChamLoi.push({ soPhieu: p.SoPhieu, soKH: p.SoKH, maHV: p.MaHV, trangThai: p.TrangThai, lyDo: "Thiếu mã kiểm tra toàn vẹn" });
    } else if (p.MaKiemTra !== expected) {
      phieuChamLoi.push({ soPhieu: p.SoPhieu, soKH: p.SoKH, maHV: p.MaHV, trangThai: p.TrangThai, lyDo: "Sai lệch mã kiểm tra toàn vẹn (dữ liệu có dấu hiệu bị sửa ngầm)" });
    }
  }

  const ketQuas = db
    .prepare("SELECT SoKH, MaHV, DiemTB, MaXL, PhaiKTLai, TrangThaiDuyet, MaKiemTra FROM KETQUA ORDER BY SoKH, MaHV")
    .all() as Array<{
    SoKH: string;
    MaHV: string;
    DiemTB: number;
    MaXL: string;
    PhaiKTLai: string;
    TrangThaiDuyet: string;
    MaKiemTra: string | null;
  }>;

  const ketQuaLoi: Array<{ soKH: string; maHV: string; diemTB: number; maXL: string; trangThaiDuyet: string; lyDo: string }> = [];
  for (const k of ketQuas) {
    const expected = maKiemTraKetQua(k.SoKH, k.MaHV, k.DiemTB, k.MaXL, k.PhaiKTLai, k.TrangThaiDuyet);
    if (!k.MaKiemTra) {
      ketQuaLoi.push({ soKH: k.SoKH, maHV: k.MaHV, diemTB: k.DiemTB, maXL: k.MaXL, trangThaiDuyet: k.TrangThaiDuyet, lyDo: "Thiếu mã kiểm tra toàn vẹn" });
    } else if (k.MaKiemTra !== expected) {
      ketQuaLoi.push({
        soKH: k.SoKH,
        maHV: k.MaHV,
        diemTB: k.DiemTB,
        maXL: k.MaXL,
        trangThaiDuyet: k.TrangThaiDuyet,
        lyDo: "Sai lệch mã kiểm tra toàn vẹn (dữ liệu có dấu hiệu bị sửa ngầm)",
      });
    }
  }

  const chuoiNhatKy = kiemChuoiThayDoi(db);
  const hopLe = phieuChamLoi.length === 0 && ketQuaLoi.length === 0 && chuoiNhatKy.hopLe;
  const thoiDiem = nowIso();

  if (ghiNhatKy) {
    ghiThayDoi(
      db,
      "HETHONG",
      "TOAN_VEN",
      "QuetToanVen",
      null,
      `phieuLoi=${phieuChamLoi.length};kqLoi=${ketQuaLoi.length};chuoi=${chuoiNhatKy.hopLe ? "OK" : "LOI"}`,
      nd.maND,
      "Quét toàn vẹn MaKiemTra và chuỗi băm nhật ký",
    );
  }

  return {
    thoiDiem,
    tongPhieuCham: phieus.length,
    phieuChamLoi,
    tongKetQua: ketQuas.length,
    ketQuaLoi,
    chuoiNhatKy,
    hopLe,
  };
}

export function danhSachMinhChungHetHan(db: Db) {
  const homNay = todayIso();
  return db
    .prepare(
      `SELECT MaMC AS maMC, SoPhieu AS soPhieu, DuongDan AS duongDan, ThoiDiemGhi AS thoiDiemGhi, HanLuuTru AS hanLuuTru
         FROM MINHCHUNG
        WHERE HanLuuTru < ?
        ORDER BY HanLuuTru`,
    )
    .all(homNay) as Array<{ maMC: string; soPhieu: string; duongDan: string; thoiDiemGhi: string; hanLuuTru: string }>;
}

export function donMinhChungHetHan(db: Db, nd: NguoiDungPhien) {
  const ds = danhSachMinhChungHetHan(db);
  let soTepDaXoa = 0;

  db.transaction(() => {
    const del = db.prepare("DELETE FROM MINHCHUNG WHERE MaMC = ?");
    for (const mc of ds) {
      if (mc.duongDan && fs.existsSync(mc.duongDan)) {
        try {
          fs.rmSync(mc.duongDan, { force: true });
          soTepDaXoa++;
        } catch {
          /* bỏ qua nếu tệp đang bị khoá */
        }
      }
      del.run(mc.maMC);
    }
    ghiThayDoi(
      db,
      "MINHCHUNG",
      "DON_HET_HAN",
      "XoaHetHan",
      String(ds.length),
      `daXoa=${ds.length};tep=${soTepDaXoa}`,
      nd.maND,
      "Dọn ảnh minh chứng quá hạn lưu trữ",
    );
  })();

  return { soBanGhiDaXoa: ds.length, soTepDaXoa, danhSach: ds };
}
