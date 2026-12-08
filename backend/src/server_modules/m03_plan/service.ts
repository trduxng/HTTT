/**
 * M03 Kế hoạch kiểm tra (MC-1 — MB01 rút gọn).
 * - Quản lý KEHOACH (SoKH, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra).
 * - Phân công 4 bàn chấm (BANCHAM × BAIKIEMTRA × Giám khảo × Tổ trưởng) dùng đúng 41 bảng hiện có:
 *   cập nhật BANCHAM.MaBai và lưu lịch sử phân công từng đợt vào NHATKY_THAYDOI (MaBamChuoi).
 * - Ẩn phần chỉ thiết kế (LICHKIEMTRA, CHITIEU_HUANLUYEN) khi HTTT_PHAM_VI=thu-nghiem.
 */
import { ghiThayDoi, todayIso } from "../../core/audit.js";
import { parseThoiDiem, type NguoiDungPhien } from "../../core/auth.js";
import { phamVi } from "../../core/config.js";
import type { Db } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";

export type PhanCongBanInput = {
  maBan: string;
  maBai: string;
  maCBGiamKhao: string | null;
  maCBToTruong: string | null;
};

export type PhanCongBanView = {
  maBan: string;
  maBai: string;
  tenBai: string;
  diaDiem: string;
  trangThai: string;
  maCBGiamKhao: string | null;
  tenGiamKhao: string | null;
  maCBToTruong: string | null;
  tenToTruong: string | null;
};

export type KeHoachInput = {
  soKH: string;
  namHoc: string;
  dotKT: number;
  tuNgay: string;
  denNgay: string;
  hanPhucTra: string;
  ngayLap?: string;
  phanCongBan?: PhanCongBanInput[];
};

type KeHoachRow = {
  SoKH: string;
  NgayLap: string;
  NamHoc: string;
  DotKT: number;
  TuNgay: string;
  DenNgay: string;
  HanPhucTra: string;
  MaCBLap: string;
  TenCBLap: string | null;
  NguoiTao: string | null;
  ThoiDiemTao: string | null;
  NguoiSua: string | null;
  ThoiDiemSua: string | null;
};

type BanRow = { MaBan: string; MaBai: string; TenBai: string; DiaDiem: string; TrangThai: string };

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function kiemTraNgay(ngay: string, tenTruong: string): void {
  if (!ISO_DATE_RE.test(ngay)) throw duLieuSai(`${tenTruong} phải có dạng YYYY-MM-DD`);
}

function kiemTraDuLieuKeHoach(input: KeHoachInput): void {
  if (!input.soKH?.trim()) throw duLieuSai("Số kế hoạch không được để trống");
  if (!input.namHoc?.trim()) throw duLieuSai("Năm học không được để trống");
  if (!Number.isInteger(input.dotKT) || input.dotKT < 1) throw duLieuSai("Đợt kiểm tra phải là số nguyên dương");
  kiemTraNgay(input.tuNgay, "Từ ngày");
  kiemTraNgay(input.denNgay, "Đến ngày");
  kiemTraNgay(input.hanPhucTra, "Hạn phúc tra");
  if (input.tuNgay > input.denNgay) throw duLieuSai("Từ ngày phải nhỏ hơn hoặc bằng đến ngày");
  if (input.denNgay > input.hanPhucTra) throw duLieuSai("Đến ngày phải nhỏ hơn hoặc bằng hạn phúc tra");
}

function formatKeHoach(r: KeHoachRow) {
  return {
    soKH: r.SoKH,
    ngayLap: r.NgayLap,
    namHoc: r.NamHoc,
    dotKT: r.DotKT,
    tuNgay: r.TuNgay,
    denNgay: r.DenNgay,
    hanPhucTra: r.HanPhucTra,
    maCBLap: r.MaCBLap,
    tenCBLap: r.TenCBLap ?? r.MaCBLap,
    nguoiTao: r.NguoiTao,
    thoiDiemTao: r.ThoiDiemTao,
    nguoiSua: r.NguoiSua,
    thoiDiemSua: r.ThoiDiemSua,
  };
}

/** Đọc phân công 4 bàn chấm của một đợt: ưu tiên bản ghi mới nhất trong NHATKY_THAYDOI, sau đó suy từ PHIEUCHAM. */
export function docPhanCongBan(db: Db, soKH: string): PhanCongBanView[] {
  const bans = db
    .prepare(
      `SELECT b.MaBan, b.MaBai, bai.TenBai, bai.DiaDiem, b.TrangThai
         FROM BANCHAM b JOIN BAIKIEMTRA bai ON bai.MaBai = b.MaBai
        ORDER BY b.MaBan`,
    )
    .all() as BanRow[];

  const baiMap = new Map(
    (db.prepare("SELECT MaBai, TenBai, DiaDiem FROM BAIKIEMTRA").all() as Array<{ MaBai: string; TenBai: string; DiaDiem: string }>).map((b) => [b.MaBai, b]),
  );
  const cbMap = new Map(
    (db.prepare("SELECT MaCB, HoDem || ' ' || Ten AS HoTen FROM CANBO").all() as Array<{ MaCB: string; HoTen: string }>).map((c) => [c.MaCB, c.HoTen]),
  );

  const stmtLog = db.prepare(
    `SELECT GiaTriMoi FROM NHATKY_THAYDOI
      WHERE TenBang = 'BANCHAM' AND KhoaBanGhi = ? AND TenTruong = 'PhanCong'
      ORDER BY MaTD DESC LIMIT 1`,
  );
  const stmtPhieu = db.prepare(
    `SELECT MaBai, MaCB, MaCBXacNhan FROM PHIEUCHAM
      WHERE SoKH = ? AND MaBan = ?
      ORDER BY ThoiDiemTao DESC LIMIT 1`,
  );

  return bans.map((ban) => {
    let maBai = ban.MaBai;
    let maCBGiamKhao: string | null = null;
    let maCBToTruong: string | null = null;

    const logRow = stmtLog.get(`${soKH}:${ban.MaBan}`) as { GiaTriMoi: string | null } | undefined;
    if (logRow?.GiaTriMoi) {
      try {
        const parsed = JSON.parse(logRow.GiaTriMoi) as Partial<PhanCongBanInput>;
        if (parsed.maBai && baiMap.has(parsed.maBai)) maBai = parsed.maBai;
        maCBGiamKhao = parsed.maCBGiamKhao ?? null;
        maCBToTruong = parsed.maCBToTruong ?? null;
      } catch {
        /* giữ mặc định */
      }
    } else {
      const pc = stmtPhieu.get(soKH, ban.MaBan) as { MaBai: string; MaCB: string; MaCBXacNhan: string | null } | undefined;
      if (pc) {
        if (baiMap.has(pc.MaBai)) maBai = pc.MaBai;
        maCBGiamKhao = pc.MaCB;
        maCBToTruong = pc.MaCBXacNhan;
      }
    }

    const baiInfo = baiMap.get(maBai);
    return {
      maBan: ban.MaBan,
      maBai,
      tenBai: baiInfo?.TenBai ?? ban.TenBai,
      diaDiem: baiInfo?.DiaDiem ?? ban.DiaDiem,
      trangThai: ban.TrangThai,
      maCBGiamKhao,
      tenGiamKhao: maCBGiamKhao ? (cbMap.get(maCBGiamKhao) ?? maCBGiamKhao) : null,
      maCBToTruong,
      tenToTruong: maCBToTruong ? (cbMap.get(maCBToTruong) ?? maCBToTruong) : null,
    };
  });
}

/**
 * Các bàn chấm thực sự tham gia một đợt: bàn có phân công giám khảo trong lần lưu gần nhất (NHATKY_THAYDOI 'PhanCong'),
 * hoặc đã có phiếu chấm của đợt. Bàn để trống giám khảo không tính.
 */
export function banCuaDot(db: Db, soKH: string): Set<string> {
  const kq = new Set<string>();
  const moiNhat = new Map<string, string | null>();
  const rows = db
    .prepare(
      `SELECT KhoaBanGhi, GiaTriMoi FROM NHATKY_THAYDOI
        WHERE TenBang = 'BANCHAM' AND TenTruong = 'PhanCong' AND KhoaBanGhi LIKE ? ORDER BY MaTD`,
    )
    .all(`${soKH}:%`) as Array<{ KhoaBanGhi: string; GiaTriMoi: string | null }>;
  for (const r of rows) moiNhat.set(r.KhoaBanGhi.slice(soKH.length + 1), r.GiaTriMoi);
  for (const [maBan, gt] of moiNhat) {
    try {
      if (gt && (JSON.parse(gt) as { maCBGiamKhao?: string | null }).maCBGiamKhao) kq.add(maBan);
    } catch {
      /* bỏ qua bản ghi hỏng */
    }
  }
  for (const r of db.prepare("SELECT DISTINCT MaBan FROM PHIEUCHAM WHERE SoKH = ? AND MaBan IS NOT NULL").all(soKH) as Array<{ MaBan: string }>) {
    kq.add(r.MaBan);
  }
  return kq;
}

/**
 * Trạng thái hiệu lực các bàn của một đợt (dùng chung cho Tổng quan): bàn đang "Trực tuyến" mà quá 3 phút
 * không có tín hiệu thì coi là "Mất kết nối" (cùng quy tắc với màn Giám sát bàn chấm).
 */
export function trangThaiBanCuaDot(db: Db, soKH: string, nowMs = Date.now()) {
  const thamGia = banCuaDot(db, soKH);
  const rows = db
    .prepare(
      `SELECT b.MaBan, b.TrangThai, b.LanDongBoCuoi,
              (SELECT nk.ThoiDiem FROM NHATKY_BAN nk WHERE nk.MaBan = b.MaBan ORDER BY nk.ThoiDiem DESC LIMIT 1) AS TinHieuCuoi
         FROM BANCHAM b ORDER BY b.MaBan`,
    )
    .all() as Array<{ MaBan: string; TrangThai: string; LanDongBoCuoi: string | null; TinHieuCuoi: string | null }>;
  return rows
    .filter((b) => thamGia.size === 0 || thamGia.has(b.MaBan))
    .map((b) => {
      const moc = b.TinHieuCuoi ?? b.LanDongBoCuoi;
      const ms = moc ? parseThoiDiem(moc) : null;
      const matKetNoi = b.TrangThai === "Trực tuyến" && ms !== null && nowMs - ms > 3 * 60_000;
      return { ...b, TrangThai: matKetNoi ? "Mất kết nối" : b.TrangThai, MocTinHieu: moc };
    });
}

function luuPhanCongBan(db: Db, soKH: string, ds: PhanCongBanInput[], maND: string): void {
  const validBan = new Set((db.prepare("SELECT MaBan FROM BANCHAM").all() as Array<{ MaBan: string }>).map((r) => r.MaBan));
  const validBai = new Set((db.prepare("SELECT MaBai FROM BAIKIEMTRA").all() as Array<{ MaBai: string }>).map((r) => r.MaBai));
  const validCB = new Set((db.prepare("SELECT MaCB FROM CANBO").all() as Array<{ MaCB: string }>).map((r) => r.MaCB));

  const stmtBan = db.prepare("SELECT MaBai FROM BANCHAM WHERE MaBan = ?");
  const updBan = db.prepare("UPDATE BANCHAM SET MaBai = ? WHERE MaBan = ?");
  const stmtCu = db.prepare(
    `SELECT GiaTriMoi FROM NHATKY_THAYDOI
      WHERE TenBang = 'BANCHAM' AND KhoaBanGhi = ? AND TenTruong = 'PhanCong'
      ORDER BY MaTD DESC LIMIT 1`,
  );

  for (const item of ds) {
    if (!validBan.has(item.maBan)) throw duLieuSai(`Bàn chấm ${item.maBan} không tồn tại`);
    if (!validBai.has(item.maBai)) throw duLieuSai(`Bãi kiểm tra ${item.maBai} không tồn tại`);
    const gk = item.maCBGiamKhao?.trim() || null;
    const tt = item.maCBToTruong?.trim() || null;
    if (gk && !validCB.has(gk)) throw duLieuSai(`Cán bộ giám khảo ${gk} không tồn tại`);
    if (tt && !validCB.has(tt)) throw duLieuSai(`Cán bộ tổ trưởng ${tt} không tồn tại`);
    if (gk && tt && gk === tt) throw duLieuSai(`Bàn ${item.maBan}: tổ trưởng phải khác giám khảo`);

    const curBan = stmtBan.get(item.maBan) as { MaBai: string };
    if (curBan.MaBai !== item.maBai) {
      updBan.run(item.maBai, item.maBan);
      ghiThayDoi(db, "BANCHAM", item.maBan, "MaBai", curBan.MaBai, item.maBai, maND, `Phân công đợt ${soKH}`);
    }

    const khoa = `${soKH}:${item.maBan}`;
    const cu = (stmtCu.get(khoa) as { GiaTriMoi: string | null } | undefined)?.GiaTriMoi ?? null;
    const moi = JSON.stringify({ maBan: item.maBan, maBai: item.maBai, maCBGiamKhao: gk, maCBToTruong: tt });
    if (cu !== moi) {
      ghiThayDoi(db, "BANCHAM", khoa, "PhanCong", cu, moi, maND, `Phân công bàn chấm đợt ${soKH}`);
    }
  }
}

export function danhSachKeHoach(db: Db) {
  const rows = db
    .prepare(
      `SELECT k.*, cb.HoDem || ' ' || cb.Ten AS TenCBLap
         FROM KEHOACH k LEFT JOIN CANBO cb ON cb.MaCB = k.MaCBLap
        ORDER BY k.TuNgay DESC, k.SoKH DESC`,
    )
    .all() as KeHoachRow[];

  const dsBai = db
    .prepare("SELECT MaBai AS maBai, TenBai AS tenBai, DiaDiem AS diaDiem, SoBanChuKhao AS soBanChuKhao FROM BAIKIEMTRA ORDER BY MaBai")
    .all();

  const dsGiamKhao = db
    .prepare(
      `SELECT DISTINCT cb.MaCB AS maCB, cb.HoDem || ' ' || cb.Ten AS hoTen, cb.ChucVu AS chucVu
         FROM CANBO cb
         JOIN NGUOIDUNG nd ON nd.MaCB = cb.MaCB
         JOIN NGUOIDUNG_VAITRO nv ON nv.MaND = nd.MaND
        WHERE nv.MaVT = 'VT02' AND nv.HoSo = 'MacDinh'
        ORDER BY cb.MaCB`,
    )
    .all();

  const dsToTruong = db
    .prepare(
      `SELECT DISTINCT cb.MaCB AS maCB, cb.HoDem || ' ' || cb.Ten AS hoTen, cb.ChucVu AS chucVu
         FROM CANBO cb
         JOIN NGUOIDUNG nd ON nd.MaCB = cb.MaCB
         JOIN NGUOIDUNG_VAITRO nv ON nv.MaND = nd.MaND
        WHERE nv.MaVT = 'VT02' AND nv.HoSo = 'ToTruong'
        ORDER BY cb.MaCB`,
    )
    .all();

  return {
    danhSach: rows.map(formatKeHoach),
    dsBai,
    dsGiamKhao,
    dsToTruong,
    phamVi: phamVi(),
  };
}

export function chiTietKeHoach(db: Db, soKH: string) {
  const row = db
    .prepare(
      `SELECT k.*, cb.HoDem || ' ' || cb.Ten AS TenCBLap
         FROM KEHOACH k LEFT JOIN CANBO cb ON cb.MaCB = k.MaCBLap
        WHERE k.SoKH = ?`,
    )
    .get(soKH) as KeHoachRow | undefined;
  if (!row) throw khongTimThay("đợt kiểm tra");

  const kq: Record<string, unknown> = {
    ...formatKeHoach(row),
    phanCongBan: docPhanCongBan(db, soKH),
    phamVi: phamVi(),
  };

  if (phamVi() === "day-du") {
    kq.lichKiemTra = db
      .prepare(
        `SELECT l.MaDV AS maDV, d.TenDV AS tenDV, l.NgayKT AS ngayKT, l.Buoi AS buoi, l.MaBai AS maBai, b.TenBai AS tenBai
           FROM LICHKIEMTRA l
           JOIN DONVI d ON d.MaDV = l.MaDV
           JOIN BAIKIEMTRA b ON b.MaBai = l.MaBai
          WHERE l.SoKH = ?
          ORDER BY l.NgayKT, l.MaDV`,
      )
      .all(soKH);
    kq.chiTieu = db
      .prepare(
        `SELECT c.MaDV AS maDV, d.TenDV AS tenDV, c.TyLeDatKH AS tyLeDatKH, c.TyLeKhaGioiKH AS tyLeKhaGioiKH
           FROM CHITIEU_HUANLUYEN c JOIN DONVI d ON d.MaDV = c.MaDV
          WHERE c.SoKH = ?
          ORDER BY c.MaDV`,
      )
      .all(soKH);
  }
  return kq;
}

export function taoKeHoach(db: Db, nd: NguoiDungPhien, input: KeHoachInput) {
  kiemTraDuLieuKeHoach(input);
  const soKH = input.soKH.trim();
  const namHoc = input.namHoc.trim();
  const ngayLap = input.ngayLap?.trim() || todayIso();
  kiemTraNgay(ngayLap, "Ngày lập");

  const maCBLap = nd.maCB ?? (db.prepare("SELECT MaCB FROM CANBO ORDER BY MaCB LIMIT 1").get() as { MaCB: string } | undefined)?.MaCB;
  if (!maCBLap) throw duLieuSai("Không xác định được cán bộ lập kế hoạch");

  const tonTai = db.prepare("SELECT 1 FROM KEHOACH WHERE SoKH = ?").get(soKH);
  if (tonTai) throw new ApiError(409, "TRUNG_MA", `Số kế hoạch ${soKH} đã tồn tại`);

  const trungNamDot = db.prepare("SELECT SoKH FROM KEHOACH WHERE NamHoc = ? AND DotKT = ?").get(namHoc, input.dotKT) as { SoKH: string } | undefined;
  if (trungNamDot) throw new ApiError(409, "TRUNG_DOT", `Năm học ${namHoc} đã có đợt ${input.dotKT} (${trungNamDot.SoKH})`);

  const ts = new Date().toISOString().replace("T", " ").slice(0, 19);
  db.transaction(() => {
    db.prepare(
      `INSERT INTO KEHOACH (SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap, NguoiTao, ThoiDiemTao)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(soKH, ngayLap, namHoc, input.dotKT, input.tuNgay, input.denNgay, input.hanPhucTra, maCBLap, nd.maND, ts);

    ghiThayDoi(
      db,
      "KEHOACH",
      soKH,
      "TaoMoi",
      null,
      JSON.stringify({ namHoc, dotKT: input.dotKT, tuNgay: input.tuNgay, denNgay: input.denNgay, hanPhucTra: input.hanPhucTra }),
      nd.maND,
      "Lập đợt kiểm tra MB01",
    );

    if (input.phanCongBan && input.phanCongBan.length > 0) {
      luuPhanCongBan(db, soKH, input.phanCongBan, nd.maND);
    }
  })();

  return chiTietKeHoach(db, soKH);
}

export function capNhatKeHoach(db: Db, nd: NguoiDungPhien, soKH: string, input: Omit<KeHoachInput, "soKH">) {
  kiemTraDuLieuKeHoach({ ...input, soKH });
  const cu = db.prepare("SELECT * FROM KEHOACH WHERE SoKH = ?").get(soKH) as KeHoachRow | undefined;
  if (!cu) throw khongTimThay("đợt kiểm tra");

  const namHoc = input.namHoc.trim();
  const trungNamDot = db
    .prepare("SELECT SoKH FROM KEHOACH WHERE NamHoc = ? AND DotKT = ? AND SoKH <> ?")
    .get(namHoc, input.dotKT, soKH) as { SoKH: string } | undefined;
  if (trungNamDot) throw new ApiError(409, "TRUNG_DOT", `Năm học ${namHoc} đã có đợt ${input.dotKT} (${trungNamDot.SoKH})`);

  // Đợt đã có phiếu chấm: không đổi năm học, đợt, thời gian kiểm tra (chỉ còn được lùi hạn phúc tra).
  const coPhieu = db.prepare("SELECT 1 FROM PHIEUCHAM WHERE SoKH = ? LIMIT 1").get(soKH);
  if (
    coPhieu &&
    (namHoc !== cu.NamHoc || input.dotKT !== cu.DotKT || input.tuNgay !== cu.TuNgay || input.denNgay !== cu.DenNgay)
  ) {
    throw new ApiError(409, "DA_CO_PHIEU", "Đợt đã có phiếu chấm, chỉ được sửa hạn phúc tra");
  }

  const ts = new Date().toISOString().replace("T", " ").slice(0, 19);
  db.transaction(() => {
    db.prepare(
      `UPDATE KEHOACH
          SET NamHoc = ?, DotKT = ?, TuNgay = ?, DenNgay = ?, HanPhucTra = ?, NguoiSua = ?, ThoiDiemSua = ?
        WHERE SoKH = ?`,
    ).run(namHoc, input.dotKT, input.tuNgay, input.denNgay, input.hanPhucTra, nd.maND, ts, soKH);

    const thayDoi: Array<[string, unknown, unknown]> = [
      ["NamHoc", cu.NamHoc, namHoc],
      ["DotKT", cu.DotKT, input.dotKT],
      ["TuNgay", cu.TuNgay, input.tuNgay],
      ["DenNgay", cu.DenNgay, input.denNgay],
      ["HanPhucTra", cu.HanPhucTra, input.hanPhucTra],
    ];
    for (const [truong, gtCu, gtMoi] of thayDoi) {
      if (String(gtCu) !== String(gtMoi)) {
        ghiThayDoi(db, "KEHOACH", soKH, truong, gtCu, gtMoi, nd.maND, "Cập nhật đợt kiểm tra MB01");
      }
    }

    if (input.phanCongBan && input.phanCongBan.length > 0) {
      luuPhanCongBan(db, soKH, input.phanCongBan, nd.maND);
    }
  })();

  return chiTietKeHoach(db, soKH);
}
