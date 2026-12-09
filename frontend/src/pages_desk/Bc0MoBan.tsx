/**
 * BC-0: Mở bàn (đưa máy tính bảng vào trạng thái sẵn sàng chấm ngoại tuyến).
 * - Tải gói danh mục từ máy chủ (GET /api/desk/package/:maBan) hoặc chọn tệp JSON ngoại tuyến.
 * - Kiểm tra mã băm SHA-256 toàn gói (maBam): sai băm thì từ chối ngay.
 * - Đăng nhập giám khảo ngoại tuyến bằng Web Crypto PBKDF2-SHA256 (200.000 vòng);
 *   sai 5 lần liên tiếp khoá 15 phút (lưu trong IndexedDB KHOA_DANGNHAP).
 * - Nút chính duy nhất: "Vào bàn chấm".
 */
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

import { canonicalJson, sha256Hex, verifyPbkdf2 } from "./cryptoUtils";
import { deskDb, type GoiDanhMucRecord } from "./db";
import type { GiamKhaoGoi, GoiDanhMuc } from "./types";

const SO_LAN_SAI_TOI_DA = 5;
const KHOA_PHUT = 15;
const DS_BAN_MAC_DINH = ["BAN01", "BAN02", "BAN03", "BAN04"];

type Props = {
  goiHienTai: GoiDanhMucRecord | null;
  onNapGoi: (goi: GoiDanhMucRecord) => void;
  onDangNhapThanhCong: (gk: GiamKhaoGoi) => void;
};

export async function kiemTraHopLeGoi(raw: unknown): Promise<GoiDanhMuc> {
  if (!raw || typeof raw !== "object") {
    throw new Error("Tệp không phải JSON gói danh mục hợp lệ");
  }
  const obj = raw as Record<string, unknown>;
  const batBuoc = ["phienBan", "soKH", "maBan", "maBai", "giamKhao", "dongTac", "loi", "hocVien", "taoLuc", "maBam"];
  for (const k of batBuoc) {
    if (obj[k] === undefined || obj[k] === null) {
      throw new Error(`Gói danh mục thiếu trường bắt buộc: ${k}`);
    }
  }
  const { maBam, ...khongMaBam } = obj;
  const expected = await sha256Hex(canonicalJson(khongMaBam));
  if (typeof maBam !== "string" || expected !== maBam.toLowerCase()) {
    throw new Error("Sai mã băm toàn vẹn (SHA-256) của gói danh mục — từ chối nạp!");
  }
  return obj as unknown as GoiDanhMuc;
}

export function laGoiBoCu(goi: Pick<GoiDanhMuc, "deThi" | "dongTac">): boolean {
  const chuaCoDe = (!Array.isArray(goi.deThi) || goi.deThi.length === 0) && !goi.dongTac.some((d) => Boolean(d.maDe) || /^DE\d+_/.test(d.maDT));
  const banChuaThuGon = goi.deThi?.length === 10 && goi.dongTac.length !== 40;
  return chuaCoDe || banChuaThuGon;
}

export async function donDuLieuBoCuKhiNangCap(): Promise<void> {
  try {
    if (typeof localStorage !== "undefined") {
      const keysToDelete: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("httt_bc1_nhap:")) {
          const raw = localStorage.getItem(k) ?? "";
          if (!raw.includes('"maDe"') && /"DT0[1-7]"/.test(raw)) keysToDelete.push(k);
        }
      }
      for (const k of keysToDelete) localStorage.removeItem(k);
    }
  } catch {
    /* bỏ qua */
  }
  try {
    const chuaXN = await deskDb.PHIEUCHAM.where("TrangThai").equals("Chưa xác nhận").toArray();
    for (const p of chuaXN) {
      const cts = await deskDb.CT_PHIEUCHAM.where("SoPhieu").equals(p.SoPhieu).toArray();
      if (!p.MaDe && cts.length > 0 && cts.every((c) => /^DT0\d$/.test(c.MaDT))) {
        await deskDb.transaction("rw", deskDb.PHIEUCHAM, deskDb.CT_PHIEUCHAM, deskDb.MINHCHUNG, async () => {
          await deskDb.CT_PHIEUCHAM.where("SoPhieu").equals(p.SoPhieu).delete();
          await deskDb.MINHCHUNG.where("SoPhieu").equals(p.SoPhieu).delete();
          await deskDb.PHIEUCHAM.delete(p.SoPhieu);
        });
      }
    }
  } catch {
    /* bỏ qua */
  }
}

export default function Bc0MoBan({ goiHienTai, onNapGoi, onDangNhapThanhCong }: Props) {
  // Mở từ màn Danh sách (nút "Mở bàn chấm") thì /ban-cham?ban=BAN0x chọn sẵn bàn.
  const banTuDuongDan = new URLSearchParams(window.location.search).get("ban");
  const [maBanTai, setMaBanTai] = useState(
    goiHienTai?.maBan ?? (banTuDuongDan && DS_BAN_MAC_DINH.includes(banTuDuongDan) ? banTuDuongDan : "BAN01"),
  );
  const [dangTaiGoi, setDangTaiGoi] = useState(false);
  const [maCBChon, setMaCBChon] = useState(goiHienTai?.giamKhao[0]?.maCB ?? "");
  const [matKhau, setMatKhau] = useState("");
  const [hienMatKhau, setHienMatKhau] = useState(false);
  const [dangXacThuc, setDangXacThuc] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

  useEffect(() => {
    if (goiHienTai && !goiHienTai.giamKhao.some((g) => g.maCB === maCBChon)) {
      setMaCBChon(goiHienTai.giamKhao[0]?.maCB ?? "");
    }
  }, [goiHienTai, maCBChon]);

  const luuGoiVaoDb = async (goi: GoiDanhMuc) => {
    const rec: GoiDanhMucRecord = { ...goi, napLuc: new Date().toISOString() };
    await deskDb.GOI_DANHMUC.put(rec);
    if (!laGoiBoCu(goi)) {
      await donDuLieuBoCuKhiNangCap();
    }
    onNapGoi(rec);
    const thongTinDe = goi.deThi?.length ? ` · ${goi.deThi.length} đề (${goi.dongTac.length} mục)` : "";
    setThongBao(`Đã nạp gói bàn ${rec.maBan} · Đợt ${rec.soKH}${thongTinDe} (${rec.hocVien.length} học viên) — mã băm hợp lệ.`);
    setLoi(null);
  };

  const taiTuMayChu = async () => {
    setDangTaiGoi(true);
    setLoi(null);
    setThongBao(null);
    try {
      const res = await fetch(`/api/desk/package/${encodeURIComponent(maBanTai)}`, {
        credentials: "same-origin",
      });
      const data = (await res.json().catch(() => ({}))) as { thongBao?: string };
      if (res.status === 401 || res.status === 403) {
        // Xuất gói chứa khoá ký của bàn nên chỉ Trợ lý đã đăng nhập mới tải được.
        throw new Error(
          "Chỉ Trợ lý mới tải được gói từ máy chủ. Mở trang chế độ Máy chủ ở tab khác của cùng trình duyệt (cùng địa chỉ, bỏ /ban-cham), đăng nhập troly (mật khẩu 12345678) rồi bấm lại; hoặc bấm Chọn tệp JSON… để nạp tệp goi_BANxx.json Trợ lý đã xuất.",
        );
      }
      if (!res.ok) {
        throw new Error(data.thongBao || `Không tải được gói từ máy chủ (HTTP ${res.status}). Hãy chọn tệp JSON do Trợ lý xuất.`);
      }
      const goi = await kiemTraHopLeGoi(data);
      await luuGoiVaoDb(goi);
    } catch (err) {
      setLoi(err instanceof Error ? err.message : "Không tải được gói danh mục từ máy chủ");
    } finally {
      setDangTaiGoi(false);
    }
  };

  const chonTepJson = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setDangTaiGoi(true);
    setLoi(null);
    setThongBao(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const goi = await kiemTraHopLeGoi(parsed);
      await luuGoiVaoDb(goi);
    } catch (err) {
      setLoi(err instanceof Error ? err.message : "Tệp JSON không hợp lệ hoặc bị hỏng");
    } finally {
      setDangTaiGoi(false);
    }
  };

  const xuLyDangNhap = async (e: FormEvent) => {
    e.preventDefault();
    if (!goiHienTai) {
      setLoi("Vui lòng nạp gói danh mục trước khi đăng nhập giám khảo.");
      return;
    }
    const gk = goiHienTai.giamKhao.find((g) => g.maCB === maCBChon);
    if (!gk) {
      setLoi("Giám khảo không thuộc danh sách của bàn chấm này.");
      return;
    }
    if (!matKhau) {
      setLoi("Vui lòng nhập mật khẩu.");
      return;
    }

    setDangXacThuc(true);
    setLoi(null);
    try {
      const now = Date.now();
      const khoaRec = await deskDb.KHOA_DANGNHAP.get(gk.maCB);
      if (khoaRec?.khoaDen && khoaRec.khoaDen > now) {
        const d = new Date(khoaRec.khoaDen);
        const gio = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
        setLoi(`Tài khoản ${gk.maCB} tạm khoá do nhập sai nhiều lần đến ${gio}.`);
        return;
      }

      const dung = await verifyPbkdf2(matKhau, gk.muoi, gk.matKhauBam);
      if (!dung) {
        const lanSaiMoi = (khoaRec?.soLanSai ?? 0) + 1;
        if (lanSaiMoi >= SO_LAN_SAI_TOI_DA) {
          const khoaDen = now + KHOA_PHUT * 60_000;
          await deskDb.KHOA_DANGNHAP.put({ maCB: gk.maCB, soLanSai: 0, khoaDen });
          setLoi(`Sai mật khẩu ${SO_LAN_SAI_TOI_DA} lần liên tiếp. Tài khoản bị khoá ${KHOA_PHUT} phút trên máy này.`);
        } else {
          await deskDb.KHOA_DANGNHAP.put({ maCB: gk.maCB, soLanSai: lanSaiMoi, khoaDen: null });
          setLoi(`Sai mật khẩu (${lanSaiMoi}/${SO_LAN_SAI_TOI_DA} lần).`);
        }
        return;
      }

      await deskDb.KHOA_DANGNHAP.put({ maCB: gk.maCB, soLanSai: 0, khoaDen: null });
      onDangNhapThanhCong(gk);
    } catch (err) {
      setLoi(err instanceof Error ? err.message : "Lỗi xác thực mật khẩu ngoại tuyến");
    } finally {
      setDangXacThuc(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 sm:p-6">
      <div className="rounded-xl border-2 border-slate-300 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3.5">
          <img src="/logo-mta.png" alt="Logo Học viện Kỹ thuật Quân sự" className="h-12 w-12 shrink-0 rounded-full object-contain ring-2 ring-[#0B5D38]/30" />
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#0B5D38]">Học viện Kỹ thuật Quân sự · Thao trường</div>
            <h1 className="text-2xl font-bold text-slate-950">BC-0 · Mở bàn chấm</h1>
          </div>
        </div>
        <p className="mt-2 text-base text-slate-800">
          Nạp gói danh mục (từ máy chủ hoặc tệp JSON) và đăng nhập giám khảo ngoại tuyến.
        </p>

        {loi && (
          <div role="alert" className="mt-4 rounded-lg border-2 border-red-600 bg-red-50 px-4 py-3 text-base font-medium text-red-900">
            {loi}
          </div>
        )}
        {thongBao && (
          <div className="mt-4 rounded-lg border-2 border-green-700 bg-green-50 px-4 py-3 text-base font-medium text-green-900">
            {thongBao}
          </div>
        )}

        {/* Bước 1: Nạp gói danh mục */}
        <div className="mt-6 space-y-4 border-t border-slate-200 pt-5">
          <h2 className="text-lg font-bold text-slate-950">1. Nạp gói danh mục</h2>
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Chọn mã bàn chấm"
              value={maBanTai}
              onChange={(e) => setMaBanTai(e.target.value)}
              className="min-h-[48px] rounded-lg border-2 border-slate-400 bg-white px-4 text-base font-semibold text-slate-950"
            >
              {DS_BAN_MAC_DINH.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={dangTaiGoi}
              onClick={() => void taiTuMayChu()}
              className="min-h-[48px] rounded-lg border-2 border-slate-700 bg-white px-4 text-base font-semibold text-slate-950 hover:bg-slate-100 disabled:opacity-50"
            >
              {dangTaiGoi ? "Đang tải..." : "Tải gói từ máy chủ"}
            </button>
            <label className="inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-lg border-2 border-slate-700 bg-slate-100 px-4 text-base font-semibold text-slate-950 hover:bg-slate-200">
              <span>Chọn tệp JSON...</span>
              <input type="file" accept="application/json,.json" onChange={(e) => void chonTepJson(e)} className="hidden" />
            </label>
          </div>
          <p className="text-sm text-slate-700">
            Cách thường dùng: chọn tệp goi_BANxx.json do Trợ lý xuất ở màn Danh sách dự kiểm tra. Nút Tải gói từ máy chủ chỉ dùng
            được khi trình duyệt này đang đăng nhập tài khoản Trợ lý ở chế độ Máy chủ.
          </p>

          {goiHienTai && (
            <div className="rounded-lg border-2 border-[#0B5D38] bg-emerald-50 p-4 text-base text-slate-950">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div>
                  <div className="text-sm font-medium text-slate-700">Đợt kiểm tra</div>
                  <div className="font-bold">{goiHienTai.soKH}</div>
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-700">Bãi kiểm tra</div>
                  <div className="font-bold">{goiHienTai.maBai}</div>
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-700">Mã bàn</div>
                  <div className="font-bold">{goiHienTai.maBan}</div>
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-700">Học viên</div>
                  <div className="font-bold">{goiHienTai.hocVien.length}</div>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-mono text-slate-800">
                  SHA-256: {goiHienTai.maBam.slice(0, 24)}...
                </span>
                <span className={`rounded px-2 py-0.5 font-semibold ${laGoiBoCu(goiHienTai) ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-950"}`}>
                  {goiHienTai.deThi?.length
                    ? `Bộ ${goiHienTai.deThi.length} đề (${goiHienTai.dongTac.length} mục chấm)`
                    : "Gói cũ 7 động tác — hãy bấm Tải gói từ máy chủ hoặc Chọn tệp JSON mới"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Bước 2: Đăng nhập giám khảo ngoại tuyến */}
        <form onSubmit={(e) => void xuLyDangNhap(e)} className="mt-6 space-y-4 border-t border-slate-200 pt-5">
          <h2 className="text-lg font-bold text-slate-950">2. Đăng nhập giám khảo (ngoại tuyến)</h2>

          <div>
            <label htmlFor="bc0-gk" className="mb-1 block text-base font-semibold text-slate-950">
              Giám khảo / Tổ trưởng
            </label>
            <select
              id="bc0-gk"
              disabled={!goiHienTai}
              value={maCBChon}
              onChange={(e) => setMaCBChon(e.target.value)}
              className="min-h-[48px] w-full rounded-lg border-2 border-slate-400 bg-white px-4 text-base text-slate-950 disabled:bg-slate-100"
            >
              {!goiHienTai ? (
                <option value="">-- Chưa nạp gói danh mục --</option>
              ) : (
                goiHienTai.giamKhao.map((g) => (
                  <option key={g.maCB} value={g.maCB}>
                    {g.maCB} · {g.hoTen} {g.laToTruong ? "(Tổ trưởng)" : "(Giám khảo)"}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label htmlFor="bc0-mk" className="mb-1 block text-base font-semibold text-slate-950">
              Mật khẩu
            </label>
            <div className="flex gap-2">
              <input
                id="bc0-mk"
                type={hienMatKhau ? "text" : "password"}
                disabled={!goiHienTai}
                value={matKhau}
                onChange={(e) => setMatKhau(e.target.value)}
                placeholder="Nhập mật khẩu tài khoản Khoa QSC..."
                className="min-h-[48px] flex-1 rounded-lg border-2 border-slate-400 bg-white px-4 text-base text-slate-950 disabled:bg-slate-100"
              />
              <button
                type="button"
                onClick={() => setHienMatKhau((v) => !v)}
                className="min-h-[48px] rounded-lg border-2 border-slate-400 bg-white px-4 text-base font-semibold text-slate-900"
              >
                {hienMatKhau ? "Ẩn" : "Hiện"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={!goiHienTai || dangXacThuc}
            className="min-h-[52px] w-full rounded-lg bg-[#0B5D38] px-6 text-lg font-bold text-white shadow-sm hover:bg-[#084429] disabled:bg-slate-400"
          >
            {dangXacThuc ? "Đang xác thực PBKDF2..." : "Vào bàn chấm"}
          </button>
        </form>
      </div>
      <p className="text-center text-sm">
        <a href="/dang-nhap" className="font-semibold text-[#0B5D38] hover:underline">
          ← Về màn đăng nhập máy chủ tiểu đoàn
        </a>
      </p>
    </div>
  );
}
