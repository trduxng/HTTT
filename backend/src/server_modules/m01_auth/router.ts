/**
 * M01 Đăng nhập (mục 5A.1, 5A.5): login, logout, me, đổi mật khẩu.
 */
import { Router } from "express";

import { ghiThayDoi, ghiTruyCap, nowIso } from "../../core/audit.js";
import {
  capPhien, docCookie, docToken, mayTram, meJson, napNguoiDung, parseThoiDiem, requireAuth, xoaCookie,
} from "../../core/auth.js";
import { KHOA_TAM_PHUT, SO_LAN_SAI_TOI_DA } from "../../core/config.js";
import { bamGia, bamMatKhau, kiemMatKhau } from "../../core/crypto.js";
import { getDb } from "../../core/db.js";
import { ApiError, duLieuSai } from "../../core/errors.js";

const SAI = () => new ApiError(401, "SAI_DANG_NHAP", "Sai tên đăng nhập hoặc mật khẩu");
const p2 = (n: number) => String(n).padStart(2, "0");
const gioPhut = (ms: number) => {
  const d = new Date(ms);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
};

/** Giới hạn 10 yêu cầu đăng nhập/phút mỗi IP (bộ nhớ trong, đủ cho mạng nội bộ). */
const demIp = new Map<string, number[]>();
export function datLaiGioiHan(): void {
  demIp.clear();
}
function vuotGioiHan(ip: string): boolean {
  const now = Date.now();
  const ds = (demIp.get(ip) ?? []).filter((t) => now - t < 60_000);
  ds.push(now);
  demIp.set(ip, ds);
  return ds.length > 10;
}

type TaiKhoan = { MaND: string; MatKhauBam: string; Muoi: string; TrangThai: string; SoLanSai: number; KhoaDen: string | null };

export function m01Auth(): Router {
  const r = Router();

  r.post("/auth/login", async (req, res, next) => {
    try {
      const db = getDb();
      const ip = mayTram(req);
      if (vuotGioiHan(ip)) throw new ApiError(429, "QUA_NHIEU_YEU_CAU", "Thử đăng nhập quá nhiều lần. Đợi 1 phút rồi thử lại");
      const { tenDangNhap, matKhau } = (req.body ?? {}) as { tenDangNhap?: unknown; matKhau?: unknown };
      if (typeof tenDangNhap !== "string" || typeof matKhau !== "string" || !tenDangNhap.trim() || !matKhau) {
        throw duLieuSai("Nhập tên đăng nhập và mật khẩu");
      }
      const tk = db
        .prepare("SELECT MaND, MatKhauBam, Muoi, TrangThai, SoLanSai, KhoaDen FROM NGUOIDUNG WHERE TenDangNhap = ?")
        .get(tenDangNhap.trim()) as TaiKhoan | undefined;

      // 1. Không có tài khoản: vẫn chạy PBKDF2 giả để thời gian trả lời như nhau.
      if (!tk) {
        await bamGia(matKhau);
        ghiTruyCap(db, null, ip, "DANG_NHAP", "Thất bại");
        throw SAI();
      }
      // 2. Trạng thái
      const now = Date.now();
      if (tk.TrangThai !== "Hoạt động") {
        ghiTruyCap(db, tk.MaND, ip, "DANG_NHAP", "Thất bại");
        throw new ApiError(423, "TAI_KHOAN_KHOA",
          tk.TrangThai === "Ngừng" ? "Tài khoản đã ngừng sử dụng" : "Tài khoản đã bị khoá. Liên hệ quản trị Phòng Đào tạo");
      }
      const khoaDen = parseThoiDiem(tk.KhoaDen);
      if (khoaDen !== null && khoaDen > now) {
        ghiTruyCap(db, tk.MaND, ip, "DANG_NHAP", "Thất bại");
        throw new ApiError(423, "TAI_KHOAN_KHOA", `Tài khoản tạm khoá đến ${gioPhut(khoaDen)}`);
      }
      // 3–4. Băm và so sánh
      const dung = await kiemMatKhau(matKhau, tk.Muoi, tk.MatKhauBam);
      if (!dung) {
        const sai = tk.SoLanSai + 1;
        if (sai >= SO_LAN_SAI_TOI_DA) {
          const den = now + KHOA_TAM_PHUT * 60_000;
          db.prepare("UPDATE NGUOIDUNG SET SoLanSai = 0, KhoaDen = ? WHERE MaND = ?").run(nowIso(new Date(den)), tk.MaND);
          ghiTruyCap(db, tk.MaND, ip, "DANG_NHAP", "Thất bại");
          ghiTruyCap(db, tk.MaND, ip, "KHOA_TAM", "Thành công");
          throw new ApiError(423, "TAI_KHOAN_KHOA", `Sai ${SO_LAN_SAI_TOI_DA} lần liên tiếp. Tài khoản tạm khoá đến ${gioPhut(den)}`);
        }
        db.prepare("UPDATE NGUOIDUNG SET SoLanSai = ? WHERE MaND = ?").run(sai, tk.MaND);
        ghiTruyCap(db, tk.MaND, ip, "DANG_NHAP", "Thất bại");
        throw SAI();
      }
      // 5. Đúng mật khẩu
      db.prepare("UPDATE NGUOIDUNG SET SoLanSai = 0, KhoaDen = NULL WHERE MaND = ?").run(tk.MaND);
      const nd = napNguoiDung(db, tk.MaND);
      if (!nd) {
        ghiTruyCap(db, tk.MaND, ip, "DANG_NHAP", "Thất bại");
        throw new ApiError(403, "KHONG_CO_VAI_TRO", "Tài khoản chưa được gán vai trò còn hiệu lực. Liên hệ quản trị Phòng Đào tạo");
      }
      // 6–7. Tạo phiên, ghi nhật ký
      const p = capPhien(res, nd);
      ghiTruyCap(db, tk.MaND, ip, "DANG_NHAP", "Thành công");
      res.json(meJson(nd, p));
    } catch (e) {
      next(e);
    }
  });

  r.post("/auth/logout", (req, res) => {
    const p = docToken(docCookie(req));
    if (p) ghiTruyCap(getDb(), p.nd, mayTram(req), "DANG_XUAT", "Thành công");
    xoaCookie(res);
    res.json({ ok: true });
  });

  r.get("/auth/me", requireAuth, (req, res) => {
    res.json(meJson(req.nd!, req.phien!));
  });

  r.post("/auth/doi-mat-khau", requireAuth, async (req, res, next) => {
    try {
      const db = getDb();
      const nd = req.nd!;
      const { matKhauCu, matKhauMoi } = (req.body ?? {}) as { matKhauCu?: unknown; matKhauMoi?: unknown };
      if (typeof matKhauCu !== "string" || typeof matKhauMoi !== "string") throw duLieuSai("Thiếu mật khẩu");
      if (matKhauMoi.length < 8) throw duLieuSai("Mật khẩu mới phải có ít nhất 8 ký tự");
      if (matKhauMoi === matKhauCu) throw duLieuSai("Mật khẩu mới phải khác mật khẩu cũ");
      const tk = db.prepare("SELECT MatKhauBam, Muoi FROM NGUOIDUNG WHERE MaND = ?").get(nd.maND) as { MatKhauBam: string; Muoi: string };
      if (!(await kiemMatKhau(matKhauCu, tk.Muoi, tk.MatKhauBam))) {
        ghiTruyCap(db, nd.maND, mayTram(req), "DOI_MAT_KHAU", "Thất bại");
        throw new ApiError(400, "SAI_MAT_KHAU_CU", "Mật khẩu hiện tại không đúng");
      }
      const { matKhauBam, muoi } = await bamMatKhau(matKhauMoi);
      const luc = new Date();
      const lucStr = `${nowIso(luc)}.${String(luc.getMilliseconds()).padStart(3, "0")}`;
      db.transaction(() => {
        db.prepare("UPDATE NGUOIDUNG SET MatKhauBam = ?, Muoi = ?, DoiMatKhauLuc = ? WHERE MaND = ?").run(matKhauBam, muoi, lucStr, nd.maND);
        ghiThayDoi(db, "NGUOIDUNG", nd.maND, "MatKhauBam", "***", "***", nd.maND, "Tự đổi mật khẩu");
        ghiTruyCap(db, nd.maND, mayTram(req), "DOI_MAT_KHAU", "Thành công");
      })();
      // Phiên hiện tại được cấp lại (iat mới), mọi phiên cũ khác bị cắt.
      await new Promise((ok) => setTimeout(ok, 2));
      const p = capPhien(res, nd, req.phien!.bd);
      res.json(meJson(nd, p));
    } catch (e) {
      next(e);
    }
  });

  return r;
}
