/**
 * Mô đun Đồng bộ lô bàn chấm (BC-3), Heartbeat 60s và Minh chứng toàn vẹn (TH3).
 * - POST /api/sync/batch: nhận lô theo contracts/lo-dong-bo.schema.json trong 1 giao dịch SQLite WAL
 *   đúng thứ tự Migration 013 (Chưa xác nhận -> 7 CT_PHIEUCHAM + MINHCHUNG -> Đã xác nhận).
 * - POST /api/desk/heartbeat: cập nhật BANCHAM.TrangThai và ghi NHATKY_BAN.
 * - GET /api/minhchung/:maMC: kiểm lại SHA-256 tệp ảnh trên đĩa trước khi trả về; lệch -> 409 MINHCHUNG_BI_THAY_DOI (TH3).
 */
import fs from "node:fs";
import path from "node:path";

import { Router, type Request } from "express";

import { ghiThayDoi, ghiTruyCap, nowIso, todayIso } from "../../core/audit.js";
import { docCookie, docToken, mayTram, requireAuth, requireQuyen } from "../../core/auth.js";
import { LECH_GIO_TOI_DA_MS, kiemChuKy, noiDungTinHieu } from "../chu_ky.js";
import { BACKEND_DIR } from "../../core/config.js";
import { maKiemTraPhieu, sha256 } from "../../core/crypto.js";
import { getDb } from "../../core/db.js";
import { ApiError, duLieuSai, khongTimThay } from "../../core/errors.js";
import { canonicalJson } from "../canonical.js";

const TRANG_THAI_BAN_HOP_LE = new Set(["Trực tuyến", "Ngoại tuyến", "Mất kết nối", "Hỏng"]);
const HEX64 = /^[a-f0-9]{64}$/i;

export type ChiTietPhieuLo = {
  maDT: string;
  diem: number;
  maLoi?: string | null;
};

export type MinhChungLo = {
  tenTep: string;
  maBamTep: string;
  duLieuBase64?: string;
};

export type PhieuTrongLo = {
  soPhieu: string;
  maHV: string;
  lanKT: number;
  maCB: string;
  maCBXacNhan: string;
  thoiDiemXacNhan: string;
  maKiemTra: string;
  chiTiet: ChiTietPhieuLo[];
  minhChung: MinhChungLo;
};

export type VangCoLyDoLo = {
  soPhieu: string;
  maHV: string;
  maCB: string;
  lyDoVang: string;
  thoiDiem: string;
};

export type LoDongBoBody = {
  maLo: string;
  maBan: string;
  soKH: string;
  guiLuc: string;
  phieu: PhieuTrongLo[];
  vangCoLyDo?: VangCoLyDoLo[];
  maBam: string;
};

/**
 * Người nạp lô (chỉ để ghi nhật ký): khi trợ lý nạp tệp USB trên máy chủ thì có phiên đăng nhập.
 * Việc xác thực lô dựa vào chữ ký HMAC của bàn (kiemChuKy), không dựa vào phiên.
 */
function nguoiNapLo(req: Request): { maND: string | null } {
  const tok = docToken(docCookie(req));
  return { maND: tok && tok.exp > Date.now() ? tok.nd : null };
}

function thuMucMinhChung(): string {
  return process.env.HTTT_MINHCHUNG_DIR ?? path.join(BACKEND_DIR, "data", "minhchung");
}

function tenTepAnToan(tenTep: string): string {
  const base = path.basename(tenTep).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base || "minhchung.jpg";
}

function congNam(ngayIso: string, soNam: number): string {
  const [y, m, d] = ngayIso.split("-").map(Number);
  if (!y || !m || !d) return ngayIso;
  return `${y + soNam}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function contentTypeTuDuongDan(duongDan: string): string {
  const ext = path.extname(duongDan).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

export function syncRouter(): Router {
  const r = Router();

  /** Nhận lô đồng bộ từ bàn chấm (hoặc nhập tệp USB). */
  r.post("/sync/batch", (req, res, next) => {
    try {
      const db = getDb();
      const body = req.body as Partial<LoDongBoBody> | undefined;
      if (
        !body ||
        typeof body.maLo !== "string" ||
        !body.maLo.trim() ||
        typeof body.maBan !== "string" ||
        !body.maBan.trim() ||
        typeof body.soKH !== "string" ||
        !body.soKH.trim() ||
        typeof body.guiLuc !== "string" ||
        !body.guiLuc.trim() ||
        !Array.isArray(body.phieu) ||
        typeof body.maBam !== "string" ||
        !body.maBam.trim()
      ) {
        throw duLieuSai("Lô đồng bộ thiếu trường bắt buộc theo hợp đồng");
      }

      // Kiểm tra mã băm SHA-256 toàn lô (trừ trường maBam).
      // Hỗ trợ kiểm theo cấu trúc chuẩn của contracts/lo-dong-bo (bỏ duLieuBase64 nếu băm không gồm nó, hoặc gồm toàn bộ).
      const payloadFull: Record<string, unknown> = {
        maLo: body.maLo,
        maBan: body.maBan,
        soKH: body.soKH,
        guiLuc: body.guiLuc,
        phieu: body.phieu,
      };
      const payloadContractOnly: Record<string, unknown> = {
        maLo: body.maLo,
        maBan: body.maBan,
        soKH: body.soKH,
        guiLuc: body.guiLuc,
        phieu: body.phieu.map((p) => ({
          ...p,
          minhChung: p.minhChung
            ? { tenTep: p.minhChung.tenTep, maBamTep: p.minhChung.maBamTep }
            : p.minhChung,
        })),
      };
      if (Array.isArray(body.vangCoLyDo)) {
        payloadFull.vangCoLyDo = body.vangCoLyDo;
        payloadContractOnly.vangCoLyDo = body.vangCoLyDo;
      }
      const gotHash = body.maBam.toLowerCase();
      const okHash =
        sha256(canonicalJson(payloadFull)) === gotHash ||
        sha256(canonicalJson(payloadContractOnly)) === gotHash;
      if (!okHash) {
        throw new ApiError(400, "SAI_MA_BAM", "Mã băm lô đồng bộ không khớp, dữ liệu có thể bị thay đổi");
      }
      // Migration 018: lô phải mang chữ ký HMAC của bàn (khoá nhận qua gói danh mục) trên maBam.
      kiemChuKy(db, body.maBan, gotHash, (body as { chuKy?: unknown }).chuKy);

      const ban = db
        .prepare("SELECT MaBan, MaBai FROM BANCHAM WHERE MaBan = ?")
        .get(body.maBan) as { MaBan: string; MaBai: string } | undefined;
      if (!ban) throw khongTimThay(`bàn chấm ${body.maBan}`);

      const nguoiDongBo = nguoiNapLo(req);

      const kh = db.prepare("SELECT SoKH FROM KEHOACH WHERE SoKH = ?").get(body.soKH) as { SoKH: string } | undefined;
      if (!kh) throw khongTimThay(`đợt kiểm tra ${body.soKH}`);

      const dongTacRows = db
        .prepare("SELECT MaDT, MaDe, DiemToiDa FROM DONGTAC")
        .all() as Array<{ MaDT: string; MaDe: string; DiemToiDa: number }>;
      const diemToiDaMap = new Map(dongTacRows.map((d) => [d.MaDT, d.DiemToiDa]));
      const maDeCuaMucMap = new Map(dongTacRows.map((d) => [d.MaDT, d.MaDe]));
      const soMucTheoDe = new Map<string, number>();
      for (const d of dongTacRows) {
        soMucTheoDe.set(d.MaDe, (soMucTheoDe.get(d.MaDe) ?? 0) + 1);
      }

      const loiSet = new Set(
        (db.prepare("SELECT MaLoi FROM LOIDONGTAC").all() as Array<{ MaLoi: string }>).map((x) => x.MaLoi),
      );
      const cbSet = new Set(
        (db.prepare("SELECT MaCB FROM CANBO").all() as Array<{ MaCB: string }>).map((x) => x.MaCB),
      );
      const hvSet = new Set(
        (db.prepare("SELECT MaHV FROM HOCVIEN").all() as Array<{ MaHV: string }>).map((x) => x.MaHV),
      );

      const nhan: string[] = [];
      const xungDot: string[] = [];
      const tuChoi: Array<{ soPhieu: string; lyDo: string }> = [];
      const vangDaCapNhat: string[] = [];
      const tepCanGhi: Array<{ duongDanTuyetDoi: string; buffer: Buffer }> = [];
      const thoiDiemDongBo = nowIso();
      const homNay = todayIso();
      const hanLuuTru = congNam(homNay, 1);
      const dirDot = path.join(thuMucMinhChung(), body.soKH);

      const stmtTimPhieu = db.prepare("SELECT SoPhieu, TrangThai FROM PHIEUCHAM WHERE SoPhieu = ?");
      const stmtTimTrung = db.prepare(
        `SELECT SoPhieu, ThoiDiemXacNhan, MaBan
           FROM PHIEUCHAM
          WHERE SoKH = ? AND MaHV = ? AND LanKT = ? AND TrangThai <> 'Xung đột'
          LIMIT 1`,
      );
      const stmtInsPhieu = db.prepare(
        `INSERT INTO PHIEUCHAM (
           SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, MaDe, NgayCham, TrangThai,
           MaCBXacNhan, MaBan, DaDongBo, ThoiDiemXacNhan, MaKiemTra,
           NguonCham, NguoiTao, ThoiDiemTao
         ) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?,'GK',?,?)`,
      );
      const stmtInsCT = db.prepare("INSERT INTO CT_PHIEUCHAM (SoPhieu, MaDT, Diem, MaLoi) VALUES (?,?,?,?)");
      const stmtInsMC = db.prepare(
        `INSERT INTO MINHCHUNG (MaMC, SoPhieu, DuongDan, ThoiDiemGhi, MaBamTep, MaKhoa, HanLuuTru)
         VALUES (?,?,?,?,?,?,?)`,
      );
      const stmtXacNhan = db.prepare(
        "UPDATE PHIEUCHAM SET TrangThai = 'Đã xác nhận', MaKiemTra = ? WHERE SoPhieu = ?",
      );

      db.transaction(() => {
        for (const p of body.phieu!) {
          const sp = String(p.soPhieu ?? "").trim();
          if (!sp) {
            tuChoi.push({ soPhieu: "", lyDo: "Thiếu số phiếu" });
            continue;
          }

          // Idempotent: gửi lặp mã lô / số phiếu đã có không tạo bản trùng.
          const daCo = stmtTimPhieu.get(sp) as { SoPhieu: string; TrangThai: string } | undefined;
          if (daCo) {
            if (daCo.TrangThai === "Xung đột") xungDot.push(sp);
            else nhan.push(sp);
            continue;
          }

          // Validate trường bắt buộc & ràng buộc nghiệp vụ.
          if (!hvSet.has(p.maHV)) {
            tuChoi.push({ soPhieu: sp, lyDo: `Không tìm thấy học viên ${p.maHV}` });
            continue;
          }
          if (p.lanKT !== 1 && p.lanKT !== 2) {
            tuChoi.push({ soPhieu: sp, lyDo: "Lần kiểm tra phải là 1 hoặc 2" });
            continue;
          }
          if (!cbSet.has(p.maCB) || !cbSet.has(p.maCBXacNhan)) {
            tuChoi.push({ soPhieu: sp, lyDo: "Cán bộ chấm hoặc tổ trưởng xác nhận không hợp lệ" });
            continue;
          }
          if (p.maCB === p.maCBXacNhan) {
            tuChoi.push({ soPhieu: sp, lyDo: "Người xác nhận không được trùng giám khảo chấm" });
            continue;
          }
          const mucDau = Array.isArray(p.chiTiet) && p.chiTiet[0] ? maDeCuaMucMap.get(p.chiTiet[0].maDT) : undefined;
          const maDe = (typeof (p as { maDe?: unknown }).maDe === "string" && (p as { maDe?: string }).maDe!.trim()) || mucDau || "DE01";
          const soMucBatBuoc = soMucTheoDe.get(maDe) ?? 7;

          const hopLeSoDT =
            p.lanKT === 1
              ? Array.isArray(p.chiTiet) && p.chiTiet.length === soMucBatBuoc
              : Array.isArray(p.chiTiet) && p.chiTiet.length >= 1 && p.chiTiet.length <= soMucBatBuoc;
          if (!hopLeSoDT) {
            tuChoi.push({
              soPhieu: sp,
              lyDo:
                p.lanKT === 1
                  ? `Phiếu chấm lần 1 (${maDe}) phải có đủ ${soMucBatBuoc} mục chấm`
                  : `Phiếu chấm lại (${maDe}) phải có từ 1 đến ${soMucBatBuoc} mục`,
            });
            continue;
          }

          const seenDT = new Set<string>();
          let loiChiTiet: string | null = null;
          const diemPairs: Array<[string, number]> = [];
          for (const ct of p.chiTiet) {
            const maxDiem = diemToiDaMap.get(ct.maDT);
            if (maxDiem === undefined) {
              loiChiTiet = `Mã mục/động tác không hợp lệ: ${ct.maDT}`;
              break;
            }
            const deMuc = maDeCuaMucMap.get(ct.maDT);
            if (deMuc && deMuc !== maDe) {
              loiChiTiet = `Mục ${ct.maDT} không thuộc đề ${maDe}`;
              break;
            }
            if (seenDT.has(ct.maDT)) {
              loiChiTiet = `Trùng mục chấm ${ct.maDT}`;
              break;
            }
            seenDT.add(ct.maDT);
            if (typeof ct.diem !== "number" || !Number.isFinite(ct.diem) || ct.diem < 0 || ct.diem > maxDiem) {
              loiChiTiet = `Điểm động tác ${ct.maDT} không hợp lệ (0..${maxDiem})`;
              break;
            }
            if (ct.maLoi && !loiSet.has(ct.maLoi)) {
              loiChiTiet = `Mã lỗi không hợp lệ: ${ct.maLoi}`;
              break;
            }
            diemPairs.push([ct.maDT, ct.diem]);
          }
          if (loiChiTiet) {
            tuChoi.push({ soPhieu: sp, lyDo: loiChiTiet });
            continue;
          }

          if (!p.minhChung || !p.minhChung.tenTep || !HEX64.test(p.minhChung.maBamTep ?? "")) {
            tuChoi.push({ soPhieu: sp, lyDo: "Thiếu thông tin ảnh minh chứng hoặc mã băm SHA-256 không hợp lệ" });
            continue;
          }

          const safeName = tenTepAnToan(`${sp}_${p.minhChung.tenTep}`);
          const relPath = path.posix.join("minhchung", body.soKH!, safeName);
          const absPath = path.join(dirDot, safeName);

          if (p.minhChung.duLieuBase64) {
            const rawB64 = p.minhChung.duLieuBase64.includes(",")
              ? p.minhChung.duLieuBase64.split(",").pop()!
              : p.minhChung.duLieuBase64;
            const buf = Buffer.from(rawB64, "base64");
            const actualHash = sha256(buf);
            if (actualHash !== p.minhChung.maBamTep.toLowerCase()) {
              tuChoi.push({ soPhieu: sp, lyDo: "Mã băm tệp ảnh minh chứng không khớp dữ liệu gửi lên" });
              continue;
            }
            tepCanGhi.push({ duongDanTuyetDoi: absPath, buffer: buf });
          }

          const ngayCham = p.thoiDiemXacNhan?.slice(0, 10) || homNay;
          const mktServer = maKiemTraPhieu(sp, body.soKH!, p.maHV, p.lanKT, diemPairs, "Đã xác nhận");

          // Kiểm tra trùng (SoKH, MaHV, LanKT) với phiếu chưa phải 'Xung đột'.
          const trung = stmtTimTrung.get(body.soKH!, p.maHV, p.lanKT) as
            | { SoPhieu: string; ThoiDiemXacNhan: string | null; MaBan: string | null }
            | undefined;

          if (trung) {
            // Giữ phiếu xác nhận sớm hơn (đã lưu và bị khoá trigger), đưa phiếu sau vào trạng thái 'Xung đột'.
            stmtInsPhieu.run(
              sp,
              body.soKH!,
              p.maHV,
              p.lanKT,
              p.maCB,
              ban.MaBai,
              maDe,
              ngayCham,
              "Xung đột",
              p.maCBXacNhan,
              ban.MaBan,
              p.thoiDiemXacNhan,
              mktServer,
              p.maCB,
              thoiDiemDongBo,
            );
            for (const ct of p.chiTiet) {
              stmtInsCT.run(sp, ct.maDT, ct.diem, ct.maLoi ?? null);
            }
            stmtInsMC.run(
              `MC-${sp}`,
              sp,
              relPath,
              p.thoiDiemXacNhan || thoiDiemDongBo,
              p.minhChung.maBamTep.toLowerCase(),
              "SHA256-LOCAL",
              hanLuuTru,
            );
            if (req.nd) {
              ghiThayDoi(
                db,
                "PHIEUCHAM",
                sp,
                "TrangThai",
                null,
                "Xung đột",
                req.nd.maND,
                `Trùng với ${trung.SoPhieu} (${trung.MaBan ?? "?"})`,
              );
            }
            xungDot.push(sp);
            continue;
          }

          // Thứ tự bắt buộc theo Migration 013:
          // 1. Ghi PHIEUCHAM trạng thái 'Chưa xác nhận'
          // 2. Ghi đủ 7 CT_PHIEUCHAM và 1 MINHCHUNG
          // 3. UPDATE PHIEUCHAM sang 'Đã xác nhận' kèm MaKiemTra tính bằng MUOI_TOAN_VEN
          stmtInsPhieu.run(
            sp,
            body.soKH!,
            p.maHV,
            p.lanKT,
            p.maCB,
            ban.MaBai,
            maDe,
            ngayCham,
            "Chưa xác nhận",
            p.maCBXacNhan,
            ban.MaBan,
            p.thoiDiemXacNhan,
            null,
            p.maCB,
            thoiDiemDongBo,
          );
          for (const ct of p.chiTiet) {
            stmtInsCT.run(sp, ct.maDT, ct.diem, ct.maLoi ?? null);
          }
          stmtInsMC.run(
            `MC-${sp}`,
            sp,
            relPath,
            p.thoiDiemXacNhan || thoiDiemDongBo,
            p.minhChung.maBamTep.toLowerCase(),
            "SHA256-LOCAL",
            hanLuuTru,
          );
          stmtXacNhan.run(mktServer, sp);
          nhan.push(sp);
        }

        // Đồng bộ danh sách vắng có lý do từ bàn chấm -> cập nhật CT_DSDUKIEMTRA sang 'Kiểm tra bù'.
        if (Array.isArray(body.vangCoLyDo) && body.vangCoLyDo.length > 0) {
          const stmtTimCTDS = db.prepare(
            `SELECT ct.SoDS, ct.TrangThai
               FROM CT_DSDUKIEMTRA ct
               JOIN DSDUKIEMTRA ds ON ds.SoDS = ct.SoDS
              WHERE ds.SoKH = ? AND ct.MaHV = ?
              LIMIT 1`,
          );
          const stmtCapNhatVang = db.prepare(
            "UPDATE CT_DSDUKIEMTRA SET TrangThai = 'Kiểm tra bù', LyDoVang = ? WHERE SoDS = ? AND MaHV = ?",
          );
          for (const v of body.vangCoLyDo) {
            const maHV = String(v.maHV ?? "").trim();
            const lyDoVang = String(v.lyDoVang ?? "").trim();
            if (!maHV || !lyDoVang) continue;
            const ctRow = stmtTimCTDS.get(body.soKH!, maHV) as { SoDS: string; TrangThai: string } | undefined;
            if (!ctRow) continue;
            stmtCapNhatVang.run(lyDoVang, ctRow.SoDS, maHV);
            if (nguoiDongBo.maND) {
              ghiThayDoi(db, "CT_DSDUKIEMTRA", `${ctRow.SoDS}:${maHV}`, "TrangThai", ctRow.TrangThai, "Kiểm tra bù", nguoiDongBo.maND, lyDoVang);
            }
            vangDaCapNhat.push(v.soPhieu || maHV);
          }
        }

        // Cập nhật trạng thái bàn chấm và nhật ký bàn.
        db.prepare(
          "UPDATE BANCHAM SET TrangThai = CASE WHEN TrangThai IN ('Ngoại tuyến', 'Hỏng') THEN TrangThai ELSE 'Trực tuyến' END, LanDongBoCuoi = ? WHERE MaBan = ?",
        ).run(
          thoiDiemDongBo,
          ban.MaBan,
        );
        db.prepare(
          "INSERT OR REPLACE INTO NHATKY_BAN (MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo) VALUES (?,?,?,?)",
        ).run(ban.MaBan, thoiDiemDongBo, "Trực tuyến", 0);
        ghiTruyCap(db, nguoiDongBo.maND ?? req.nd?.maND ?? null, mayTram(req), `DONG_BO_${body.maLo}`.slice(0, 60), "Thành công");
      })();

      // Sau khi transaction SQLite thành công mới ghi tệp ảnh xuống đĩa.
      if (tepCanGhi.length > 0) {
        fs.mkdirSync(dirDot, { recursive: true });
        for (const tep of tepCanGhi) {
          fs.writeFileSync(tep.duongDanTuyetDoi, tep.buffer);
        }
      }

      res.json({ nhan, xungDot, tuChoi, vangDaCapNhat });
    } catch (err) {
      next(err);
    }
  });

  /** Tín hiệu bàn chấm 60 giây: cập nhật BANCHAM.TrangThai và ghi NHATKY_BAN. */
  r.post("/desk/heartbeat", (req, res, next) => {
    try {
      const db = getDb();
      const body = (req.body ?? {}) as {
        maBan?: string;
        trangThai?: string;
        soLuotChoDongBo?: number;
        thoiDiem?: string;
        chuKy?: string;
      };
      const maBan = typeof body.maBan === "string" ? body.maBan : "";
      if (!maBan.trim()) throw duLieuSai("Thiếu mã bàn chấm");

      const ban = db.prepare("SELECT MaBan FROM BANCHAM WHERE MaBan = ?").get(maBan) as { MaBan: string } | undefined;
      if (!ban) throw khongTimThay(`bàn chấm ${maBan}`);

      // Migration 018: tín hiệu phải có chữ ký của bàn và thời điểm lệch không quá 5 phút (chống phát lại).
      const t = typeof body.thoiDiem === "string" ? Date.parse(body.thoiDiem) : NaN;
      if (!Number.isFinite(t) || Math.abs(Date.now() - t) > LECH_GIO_TOI_DA_MS) {
        throw new ApiError(401, "SAI_THOI_DIEM", "Tín hiệu bàn chấm thiếu thời điểm hoặc lệch giờ quá 5 phút");
      }
      kiemChuKy(db, maBan, noiDungTinHieu({ ...body, maBan, thoiDiem: body.thoiDiem! }), body.chuKy);

      const trangThai = body.trangThai && TRANG_THAI_BAN_HOP_LE.has(body.trangThai) ? body.trangThai : "Trực tuyến";
      const soCho =
        typeof body.soLuotChoDongBo === "number" && Number.isInteger(body.soLuotChoDongBo) && body.soLuotChoDongBo >= 0
          ? body.soLuotChoDongBo
          : 0;
      const ts = nowIso();

      db.transaction(() => {
        // Bàn quản trị đã đặt "Ngoại tuyến" (không dùng) hoặc "Hỏng" giữ nguyên trạng thái đó; chỉ ghi nhật ký tín hiệu.
        db.prepare("UPDATE BANCHAM SET TrangThai = ? WHERE MaBan = ? AND TrangThai NOT IN ('Ngoại tuyến', 'Hỏng')").run(trangThai, maBan);
        db.prepare(
          "INSERT OR REPLACE INTO NHATKY_BAN (MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo) VALUES (?,?,?,?)",
        ).run(maBan, ts, trangThai, soCho);
      })();

      const banSau = db.prepare("SELECT TrangThai FROM BANCHAM WHERE MaBan = ?").get(maBan) as { TrangThai: string } | undefined;
      res.json({
        ok: true,
        maBan,
        trangThai: banSau?.TrangThai ?? trangThai,
        trangThaiTinHieu: trangThai,
        soLuotChoDongBo: soCho,
        thoiDiem: ts,
      });
    } catch (err) {
      next(err);
    }
  });

  /**
   * Xem ảnh minh chứng (TH3): đọc tệp trên đĩa và kiểm tra lại SHA-256 khớp MINHCHUNG.MaBamTep.
   * Nếu lệch trả 409 MINHCHUNG_BI_THAY_DOI; mọi lần xem đều ghi NHATKY_TRUYCAP.
   */
  r.get("/minhchung/:maMC", requireAuth, requireQuyen("MINHCHUNG.XEM"), (req, res, next) => {
    try {
      const db = getDb();
      const maMC = String(req.params.maMC ?? "").trim();
      const mc = db
        .prepare("SELECT MaMC, SoPhieu, DuongDan, MaBamTep FROM MINHCHUNG WHERE MaMC = ?")
        .get(maMC) as { MaMC: string; SoPhieu: string; DuongDan: string; MaBamTep: string } | undefined;
      if (!mc) {
        ghiTruyCap(db, req.nd!.maND, mayTram(req), `XEM_MINHCHUNG_${maMC}`.slice(0, 60), "Thất bại");
        throw khongTimThay("ảnh minh chứng");
      }

      const absPath = path.isAbsolute(mc.DuongDan)
        ? mc.DuongDan
        : mc.DuongDan.startsWith("minhchung/") || mc.DuongDan.startsWith("minhchung\\")
          ? path.join(thuMucMinhChung(), mc.DuongDan.replace(/^minhchung[\\/]/, ""))
          : path.join(BACKEND_DIR, "data", mc.DuongDan);

      if (!fs.existsSync(absPath)) {
        ghiTruyCap(db, req.nd!.maND, mayTram(req), `XEM_MINHCHUNG_${maMC}`.slice(0, 60), "Thất bại");
        throw khongTimThay("tệp ảnh minh chứng trên đĩa");
      }

      const buf = fs.readFileSync(absPath);
      const actualHash = sha256(buf);
      if (actualHash !== mc.MaBamTep.toLowerCase()) {
        ghiTruyCap(db, req.nd!.maND, mayTram(req), `TH3_LECH_BAM_${maMC}`.slice(0, 60), "Thất bại");
        throw new ApiError(
          409,
          "MINHCHUNG_BI_THAY_DOI",
          "Tệp ảnh minh chứng không khớp mã băm SHA-256 (phát hiện thay đổi trái phép — TH3)",
        );
      }

      ghiTruyCap(db, req.nd!.maND, mayTram(req), `XEM_MINHCHUNG_${maMC}`.slice(0, 60), "Thành công");
      res.setHeader("Content-Type", contentTypeTuDuongDan(absPath));
      res.setHeader("X-Ma-Bam-Tep", actualHash);
      res.send(buf);
    } catch (err) {
      next(err);
    }
  });

  return r;
}
