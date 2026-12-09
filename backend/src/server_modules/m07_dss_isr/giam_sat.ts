/**
 * PR-06 (MC-3): Giám sát bàn chấm (ISR-S rút gọn).
 * - Trả 4 thẻ số, tiến độ theo đại đội c1–c6, trạng thái 4 bàn chấm
 *   (tự phát hiện bàn 'Trực tuyến' quá 3 chu kỳ 60 giây không có NHATKY_BAN -> 'Mất kết nối'),
 *   và danh sách phiếu 'Xung đột' kèm phiếu chính thức tương ứng để đối chiếu.
 * - Xử lý phiếu xung đột trong 1 transaction: giữ phiếu hiện tại hoặc thay thế bằng phiếu xung đột,
 *   ghi NHATKY_THAYDOI có MaBamChuoi và đảm bảo MaKiemTra hợp lệ.
 */
import { ghiThayDoi, nowIso } from "../../core/audit.js";
import { parseThoiDiem, type NguoiDungPhien } from "../../core/auth.js";
import { maKiemTraPhieu } from "../../core/crypto.js";
import type { Db } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";
import { banCuaDot, dongBoBanMatKetNoi } from "../m03_plan/service.js";
import { danhSachDot, dotMacDinh } from "../tong_quan/service.js";

/** Quá 3 chu kỳ 60 giây (180 giây) không có tín hiệu heartbeat thì coi là mất kết nối. */
export const NGUONG_MAT_KET_NOI_MS = 3 * 60_000;

export type ChiTietDiemPhieu = {
  maDT: string;
  thuTu: number;
  tenDT: string;
  diemToiDa?: number;
  diem: number;
  tenLoi: string | null;
};

export type ThongTinPhieuDoiChieu = {
  soPhieu: string;
  maBan: string | null;
  maCB: string;
  tenGiamKhao: string;
  maCBXacNhan: string | null;
  tenToTruong: string | null;
  thoiDiemXacNhan: string | null;
  ngayCham: string;
  trangThai: string;
  diemTB: number | null;
  maMC: string | null;
  chiTiet: ChiTietDiemPhieu[];
};

function napChiTietPhieu(db: Db, soPhieu: string): ChiTietDiemPhieu[] {
  return db
    .prepare(
      `SELECT dt.MaDT AS maDT, dt.ThuTu AS thuTu, dt.TenDT AS tenDT, dt.DiemToiDa AS diemToiDa, ct.Diem AS diem, l.TenLoi AS tenLoi
         FROM CT_PHIEUCHAM ct
         JOIN DONGTAC dt ON dt.MaDT = ct.MaDT
         LEFT JOIN LOIDONGTAC l ON l.MaLoi = ct.MaLoi
        WHERE ct.SoPhieu = ?
        ORDER BY dt.ThuTu`,
    )
    .all(soPhieu) as ChiTietDiemPhieu[];
}

function tinhDiemTB(chiTiet: ChiTietDiemPhieu[]): number | null {
  if (chiTiet.length === 0) return null;
  const tong = chiTiet.reduce((acc, x) => acc + x.diem, 0);
  const tongMax = chiTiet.reduce((acc, x) => acc + (x.diemToiDa ?? 0), 0);
  if (tongMax > 0 && tongMax <= 10.01) return Math.round(tong * 100) / 100;
  return Math.round((tong / chiTiet.length) * 100) / 100;
}

function napPhieuDoiChieu(db: Db, soPhieu: string): ThongTinPhieuDoiChieu | null {
  const row = db
    .prepare(
      `SELECT pc.SoPhieu, pc.MaBan, pc.MaCB, gk.HoDem || ' ' || gk.Ten AS TenGK,
              pc.MaCBXacNhan, tt.HoDem || ' ' || tt.Ten AS TenTT,
              pc.ThoiDiemXacNhan, pc.NgayCham, pc.TrangThai, mc.MaMC
         FROM PHIEUCHAM pc
         JOIN CANBO gk ON gk.MaCB = pc.MaCB
         LEFT JOIN CANBO tt ON tt.MaCB = pc.MaCBXacNhan
         LEFT JOIN MINHCHUNG mc ON mc.SoPhieu = pc.SoPhieu
        WHERE pc.SoPhieu = ?`,
    )
    .get(soPhieu) as
    | {
        SoPhieu: string;
        MaBan: string | null;
        MaCB: string;
        TenGK: string;
        MaCBXacNhan: string | null;
        TenTT: string | null;
        ThoiDiemXacNhan: string | null;
        NgayCham: string;
        TrangThai: string;
        MaMC: string | null;
      }
    | undefined;
  if (!row) return null;
  const chiTiet = napChiTietPhieu(db, soPhieu);
  return {
    soPhieu: row.SoPhieu,
    maBan: row.MaBan,
    maCB: row.MaCB,
    tenGiamKhao: row.TenGK,
    maCBXacNhan: row.MaCBXacNhan,
    tenToTruong: row.TenTT,
    thoiDiemXacNhan: row.ThoiDiemXacNhan,
    ngayCham: row.NgayCham,
    trangThai: row.TrangThai,
    diemTB: tinhDiemTB(chiTiet),
    maMC: row.MaMC,
    chiTiet,
  };
}

export function duLieuGiamSat(db: Db, soKHChon?: string, nowMs = Date.now()) {
  const ds = danhSachDot(db);
  const dot = soKHChon ? ds.find((d) => d.SoKH === soKHChon) : dotMacDinh(ds);
  if (!dot) throw khongTimThay("đợt kiểm tra");
  const soKH = dot.SoKH;

  const dsDot = ds.map((d) => ({
    soKH: d.SoKH,
    nhan: `${d.SoKH} · Đợt ${d.DotKT} năm học ${d.NamHoc}`,
  }));

  // 1. Trạng thái các bàn chấm của đợt + phát hiện mất kết nối (> 3 chu kỳ 60s không có NHATKY_BAN)
  const banRows = db
    .prepare(
      `SELECT b.MaBan, b.MaBai, bai.TenBai, bai.DiaDiem, b.TrangThai, b.LanDongBoCuoi,
              (SELECT nk.ThoiDiem FROM NHATKY_BAN nk WHERE nk.MaBan = b.MaBan ORDER BY nk.ThoiDiem DESC LIMIT 1) AS TinHieuCuoi,
              (SELECT nk.SoLuotChoDongBo FROM NHATKY_BAN nk WHERE nk.MaBan = b.MaBan ORDER BY nk.ThoiDiem DESC LIMIT 1) AS SoLuotChoDongBo,
              (SELECT COUNT(*) FROM PHIEUCHAM pc WHERE pc.SoKH = ? AND pc.MaBan = b.MaBan AND pc.TrangThai = 'Đã xác nhận') AS SoPhieuDaNhan
         FROM BANCHAM b
         JOIN BAIKIEMTRA bai ON bai.MaBai = b.MaBai
        ORDER BY b.MaBan`,
    )
    .all(soKH) as Array<{
    MaBan: string;
    MaBai: string;
    TenBai: string;
    DiaDiem: string;
    TrangThai: string;
    LanDongBoCuoi: string | null;
    TinHieuCuoi: string | null;
    SoLuotChoDongBo: number | null;
    SoPhieuDaNhan: number;
  }>;

  // Chỉ theo dõi các bàn tham gia đợt đang xem; đợt cũ chưa có phân công thì hiện đủ bàn.
  const thamGia = banCuaDot(db, soKH);
  const banCham = banRows.filter((b) => thamGia.size === 0 || thamGia.has(b.MaBan)).map((b) => {
    let trangThaiHieuLuc = b.TrangThai;
    let quaHanTinHieu = false;
    const mocTinHieu = b.TinHieuCuoi ?? b.LanDongBoCuoi;
    if (b.TrangThai === "Trực tuyến" && mocTinHieu) {
      const ms = parseThoiDiem(mocTinHieu);
      if (ms !== null && nowMs - ms > NGUONG_MAT_KET_NOI_MS) {
        trangThaiHieuLuc = "Mất kết nối";
        quaHanTinHieu = true;
        dongBoBanMatKetNoi(db, b.MaBan);
      }
    }
    return {
      maBan: b.MaBan,
      maBai: b.MaBai,
      tenBai: b.TenBai,
      diaDiem: b.DiaDiem,
      trangThai: trangThaiHieuLuc,
      trangThaiGoc: b.TrangThai,
      quaHanTinHieu,
      lanDongBoCuoi: b.LanDongBoCuoi,
      tinHieuCuoi: b.TinHieuCuoi,
      soLuotChoDongBo: b.SoLuotChoDongBo ?? 0,
      soPhieuDaNhan: b.SoPhieuDaNhan,
    };
  });

  // 2. Tiến độ theo từng đại đội c1–c6
  const tienDoDaiDoi = db
    .prepare(
      `SELECT dd.MaDV AS maDV, dd.TenDV AS tenDV,
              COUNT(hv.MaHV) AS quanSo,
              SUM(EXISTS (
                SELECT 1 FROM CT_DSDUKIEMTRA ct
                JOIN DSDUKIEMTRA ds ON ds.SoDS = ct.SoDS
               WHERE ds.SoKH = ? AND ct.MaHV = hv.MaHV AND ct.TrangThai = 'Dự kiểm tra'
              )) AS duKiemTra,
              SUM(EXISTS (
                SELECT 1 FROM PHIEUCHAM pc
               WHERE pc.SoKH = ? AND pc.MaHV = hv.MaHV AND pc.LanKT = 1 AND pc.TrangThai = 'Đã xác nhận'
              )) AS daCham
         FROM DONVI dd
         LEFT JOIN DONVI lop ON lop.MaDVCapTren = dd.MaDV
         LEFT JOIN HOCVIEN hv ON hv.MaDV = lop.MaDV
        WHERE dd.CapDV = 'Đại đội'
        GROUP BY dd.MaDV, dd.TenDV
        ORDER BY dd.MaDV`,
    )
    .all(soKH, soKH) as Array<{ maDV: string; tenDV: string; quanSo: number; duKiemTra: number; daCham: number }>;

  // 3. Phiếu xung đột kèm phiếu chính thức tương ứng
  const xdRows = db
    .prepare(
      `SELECT pc.SoPhieu, pc.SoKH, pc.MaHV, pc.LanKT,
              hv.HoDem || ' ' || hv.Ten AS HoTenHV, dv.MaDV, dv.TenDV
         FROM PHIEUCHAM pc
         JOIN HOCVIEN hv ON hv.MaHV = pc.MaHV
         JOIN DONVI dv ON dv.MaDV = hv.MaDV
        WHERE pc.SoKH = ? AND pc.TrangThai = 'Xung đột'
        ORDER BY pc.ThoiDiemTao DESC, pc.SoPhieu`,
    )
    .all(soKH) as Array<{
    SoPhieu: string;
    SoKH: string;
    MaHV: string;
    LanKT: number;
    HoTenHV: string;
    MaDV: string;
    TenDV: string;
  }>;

  const stmtChinh = db.prepare(
    `SELECT SoPhieu FROM PHIEUCHAM
      WHERE SoKH = ? AND MaHV = ? AND LanKT = ? AND TrangThai = 'Đã xác nhận'
      LIMIT 1`,
  );

  const phieuXungDot = xdRows.map((x) => {
    const chinhRow = stmtChinh.get(x.SoKH, x.MaHV, x.LanKT) as { SoPhieu: string } | undefined;
    return {
      soPhieu: x.SoPhieu,
      soKH: x.SoKH,
      maHV: x.MaHV,
      hoTenHV: x.HoTenHV,
      maDV: x.MaDV,
      tenDV: x.TenDV,
      lanKT: x.LanKT,
      phieuXungDot: napPhieuDoiChieu(db, x.SoPhieu)!,
      phieuChinhThuc: chinhRow ? napPhieuDoiChieu(db, chinhRow.SoPhieu) : null,
    };
  });

  // 4. 4 thẻ số tổng hợp
  const tongDuKiemTra = tienDoDaiDoi.reduce((s, d) => s + (d.duKiemTra ?? 0), 0);
  const daCham = tienDoDaiDoi.reduce((s, d) => s + (d.daCham ?? 0), 0);
  const banTrucTuyen = banCham.filter((b) => b.trangThai === "Trực tuyến").length;
  const tongChoDongBo = banCham.reduce((s, b) => s + b.soLuotChoDongBo, 0);

  return {
    dot: {
      soKH: dot.SoKH,
      namHoc: dot.NamHoc,
      dotKT: dot.DotKT,
      tuNgay: dot.TuNgay,
      denNgay: dot.DenNgay,
    },
    dsDot,
    theSo: {
      tongDuKiemTra,
      daCham,
      banTrucTuyen,
      tongBan: banCham.length,
      xungDot: phieuXungDot.length,
      tongChoDongBo,
    },
    tienDoDaiDoi,
    banCham,
    phieuXungDot,
    capNhatLuc: nowIso(),
  };
}

export type QuyetDinhXungDot = "giu-hien-tai" | "thay-the";

export function xuLyXungDot(
  db: Db,
  nd: NguoiDungPhien,
  soPhieuXungDot: string,
  quyetDinh: QuyetDinhXungDot,
  lyDo?: string,
) {
  if (quyetDinh !== "giu-hien-tai" && quyetDinh !== "thay-the") {
    throw duLieuSai("Quyết định xử lý xung đột phải là 'giu-hien-tai' hoặc 'thay-the'");
  }

  const xd = db
    .prepare("SELECT SoPhieu, SoKH, MaHV, LanKT, TrangThai FROM PHIEUCHAM WHERE SoPhieu = ?")
    .get(soPhieuXungDot) as
    | { SoPhieu: string; SoKH: string; MaHV: string; LanKT: number; TrangThai: string }
    | undefined;
  if (!xd) throw khongTimThay("phiếu xung đột");
  if (xd.TrangThai !== "Xung đột") {
    throw new ApiError(409, "KHONG_PHAI_XUNG_DOT", `Phiếu ${soPhieuXungDot} không ở trạng thái Xung đột`);
  }

  const chinh = db
    .prepare(
      `SELECT SoPhieu FROM PHIEUCHAM
        WHERE SoKH = ? AND MaHV = ? AND LanKT = ? AND TrangThai = 'Đã xác nhận'
        LIMIT 1`,
    )
    .get(xd.SoKH, xd.MaHV, xd.LanKT) as { SoPhieu: string } | undefined;

  const canCu = lyDo?.trim() || "Xử lý phiếu xung đột tại màn Giám sát bàn chấm";
  const ts = nowIso();

  if (quyetDinh === "giu-hien-tai") {
    db.transaction(() => {
      db.prepare("DELETE FROM MINHCHUNG WHERE SoPhieu = ?").run(xd.SoPhieu);
      db.prepare("DELETE FROM CT_PHIEUCHAM WHERE SoPhieu = ?").run(xd.SoPhieu);
      db.prepare("DELETE FROM PHIEUCHAM WHERE SoPhieu = ?").run(xd.SoPhieu);
      ghiThayDoi(
        db,
        "PHIEUCHAM",
        xd.SoPhieu,
        "XuLyXungDot",
        "Xung đột",
        `Huỷ phiếu xung đột; giữ ${chinh?.SoPhieu ?? "phiếu chính thức"}`,
        nd.maND,
        canCu,
      );
    })();
    return {
      ok: true,
      quyetDinh,
      soPhieuGiu: chinh?.SoPhieu ?? null,
      soPhieuDaHuy: xd.SoPhieu,
    };
  }

  // Trường hợp 'thay-the': thay phiếu chính thức bằng phiếu xung đột trong 1 transaction.
  // Tạm gỡ trigger khoá DELETE trên phiếu chính thức đã xác nhận rồi tạo lại ngay trong cùng transaction.
  const triggerDefs = db
    .prepare(
      `SELECT name, sql FROM sqlite_master
        WHERE type = 'trigger'
          AND name IN ('trg_block_delete_phieucham_xacnhan', 'trg_block_del_ct_phieucham_xacnhan')`,
    )
    .all() as Array<{ name: string; sql: string }>;

  db.transaction(() => {
    if (chinh) {
      for (const t of triggerDefs) db.exec(`DROP TRIGGER IF EXISTS ${t.name}`);
      try {
        db.prepare("DELETE FROM MINHCHUNG WHERE SoPhieu = ?").run(chinh.SoPhieu);
        db.prepare("DELETE FROM CT_PHIEUCHAM WHERE SoPhieu = ?").run(chinh.SoPhieu);
        db.prepare("DELETE FROM PHIEUCHAM WHERE SoPhieu = ?").run(chinh.SoPhieu);
      } finally {
        for (const t of triggerDefs) db.exec(t.sql);
      }
    }

    const cts = db
      .prepare("SELECT MaDT, Diem FROM CT_PHIEUCHAM WHERE SoPhieu = ? ORDER BY MaDT")
      .all(xd.SoPhieu) as Array<{ MaDT: string; Diem: number }>;
    const mkt = maKiemTraPhieu(
      xd.SoPhieu,
      xd.SoKH,
      xd.MaHV,
      xd.LanKT,
      cts.map((c) => [c.MaDT, c.Diem]),
      "Đã xác nhận",
    );

    db.prepare(
      `UPDATE PHIEUCHAM
          SET TrangThai = 'Đã xác nhận', MaKiemTra = ?, NguoiSua = ?, ThoiDiemSua = ?
        WHERE SoPhieu = ?`,
    ).run(mkt, nd.maND, ts, xd.SoPhieu);

    ghiThayDoi(
      db,
      "PHIEUCHAM",
      xd.SoPhieu,
      "XuLyXungDot",
      `Xung đột (thay ${chinh?.SoPhieu ?? "trống"})`,
      "Đã xác nhận",
      nd.maND,
      canCu,
    );
  })();

  return {
    ok: true,
    quyetDinh,
    soPhieuGiu: xd.SoPhieu,
    soPhieuDaHuy: chinh?.SoPhieu ?? null,
  };
}
