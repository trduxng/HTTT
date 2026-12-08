/** Trang đăng nhập (mục 5A.1): đứng riêng, nhận diện Học viện Kỹ thuật Quân sự (MTA), 100% ngoại tuyến. */
import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { api, LoiApi } from "../shared/api";
import { useAuth } from "../shared/auth";
import { Button, O, kieuInput } from "../shared/ui";

export default function DangNhap() {
  const { dangNhap } = useAuth();
  const [sp] = useSearchParams();
  const [ten, setTen] = useState("");
  const [mk, setMk] = useState("");
  const [hien, setHien] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [dangGui, setDangGui] = useState(false);
  const [mayChu, setMayChu] = useState<"dang-kiem" | "ok" | "loi">("dang-kiem");
  const lyDo = sp.get("ly-do");

  useEffect(() => {
    api("/suc-khoe", { boQuaChuyenHuong: true })
      .then(() => setMayChu("ok"))
      .catch(() => setMayChu("loi"));
  }, []);

  const gui = async (e: FormEvent) => {
    e.preventDefault();
    setLoi(null);
    setDangGui(true);
    try {
      // Đăng nhập xong, CongVao chuyển tới trang đang giữ (nếu được phép) hoặc trang mặc định.
      await dangNhap(ten.trim(), mk);
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không kết nối được máy chủ tiểu đoàn");
    } finally {
      setDangGui(false);
    }
  };

  return (
    <div className="grid min-h-full grid-cols-1 bg-[#f3f5f4] lg:grid-cols-[1.15fr_1fr]">
      {/* Cột trái: Ảnh khuôn viên & nhận diện Học viện Kỹ thuật Quân sự (đóng gói cục bộ 100% offline) */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-[#072B1C] p-10 text-white lg:flex">
        <img
          src="/mta-campus.jpg"
          alt="Tòa nhà Học viện Kỹ thuật Quân sự — 236 Hoàng Quốc Việt"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#052015]/86 via-[#083823]/62 to-[#041810]/88" />
        <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#B91C1C] via-[#EAB308] to-[#0B5D38]" />

        <div className="relative z-10 flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white p-1 shadow-lg ring-2 ring-[#EAB308]">
            <img src="/logo-mta.png" alt="Logo Học viện Kỹ thuật Quân sự" className="h-full w-full rounded-full object-contain" />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.16em] text-[#FACC15]">Bộ Quốc phòng</div>
            <div className="text-lg font-bold tracking-wide text-white">HỌC VIỆN KỸ THUẬT QUÂN SỰ</div>
            <div className="text-xs text-emerald-100/90">Military Technical Academy · Phòng Đào tạo</div>
          </div>
        </div>

        <div className="relative z-10 my-auto max-w-xl py-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#EAB308]/50 bg-[#052015]/70 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#FDE047]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FACC15]" />
            Hệ thống quản lý nội bộ
          </span>
          <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
            Quản lý kiểm tra, đánh giá điều lệnh đội ngũ cấp Tiểu đoàn
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-emerald-50/90">
            Hỗ trợ lập Kế hoạch kiểm tra điều lệnh, chấm điểm ngoại tuyến tại thao trường bằng máy tính bảng (PWA),
            đồng bộ và đối chiếu toàn vẹn minh chứng SHA-256, tổng hợp Bảng kết quả kiểm tra và báo cáo điều hành.
          </p>

          <div className="mt-7 grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-white/15 bg-black/25 p-3 backdrop-blur-xs">
              <div className="text-lg font-bold text-[#FACC15]">6 Đại đội</div>
              <div className="mt-0.5 text-xs text-emerald-100/85">Tiểu đoàn 1 · 450 HV</div>
            </div>
            <div className="rounded-lg border border-white/15 bg-black/25 p-3 backdrop-blur-xs">
              <div className="text-lg font-bold text-[#FACC15]">4 Bàn chấm</div>
              <div className="mt-0.5 text-xs text-emerald-100/85">Chấm PWA ngoại tuyến</div>
            </div>
            <div className="rounded-lg border border-white/15 bg-black/25 p-3 backdrop-blur-xs">
              <div className="text-lg font-bold text-[#FACC15]">SHA-256</div>
              <div className="mt-0.5 text-xs text-emerald-100/85">Kiểm soát toàn vẹn</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/15 pt-4 text-xs text-emerald-100/80">
          <span>236 Hoàng Quốc Việt, Hà Nội</span>
          <span>Vận hành mạng LAN nội bộ · Không phụ thuộc Internet</span>
        </div>
      </section>

      {/* Cột phải: Biểu mẫu đăng nhập */}
      <section className="flex flex-col items-center justify-center p-5 sm:p-8">
        <form onSubmit={gui} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-lg sm:p-8">
          <div className="flex items-center gap-3.5 border-b border-slate-100 pb-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-50 p-0.5 ring-2 ring-[#0B5D38]/25">
              <img src="/logo-mta.png" alt="Logo Học viện Kỹ thuật Quân sự" className="h-full w-full rounded-full object-contain" />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D38]">Học viện Kỹ thuật Quân sự</div>
              <h2 className="text-lg font-bold leading-snug text-slate-900">Đăng nhập hệ thống</h2>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <span className="font-medium">Chế độ: Máy chủ tiểu đoàn</span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  mayChu === "ok" ? "bg-emerald-600" : mayChu === "loi" ? "bg-red-600" : "bg-slate-400"
                }`}
              />
              {mayChu === "ok" ? "Máy chủ sẵn sàng" : mayChu === "loi" ? "Không kết nối được máy chủ" : "Đang kiểm tra"}
            </span>
          </div>

          {lyDo && (
            <p className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-300">{lyDo}</p>
          )}

          <div className="mt-5 space-y-4">
            <O nhan="Tên đăng nhập">
              <input
                className={kieuInput}
                value={ten}
                onChange={(e) => setTen(e.target.value)}
                placeholder="Ví dụ: troly, truongphong, HV0001..."
                autoComplete="username"
                autoFocus
                required
              />
            </O>
            <O nhan="Mật khẩu">
              <div className="flex gap-2">
                <input
                  type={hien ? "text" : "password"}
                  className={kieuInput}
                  value={mk}
                  onChange={(e) => setMk(e.target.value)}
                  autoComplete="current-password"
                  required
                />
                <Button type="button" onClick={() => setHien(!hien)} aria-label={hien ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                  {hien ? "Ẩn" : "Hiện"}
                </Button>
              </div>
            </O>
          </div>

          <Button type="submit" bien="chinh" disabled={dangGui} className="mt-6 w-full py-2.5 text-base font-semibold">
            {dangGui ? "Đang đăng nhập..." : "Đăng nhập"}
          </Button>

          {loi && (
            <p className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200" role="alert">
              {loi}
            </p>
          )}

          <div className="mt-5 space-y-1 text-xs text-slate-600">
            <p>Học viên đăng nhập bằng mã học viên (ví dụ: HV0001).</p>
            <p>Quên mật khẩu: liên hệ quản trị Phòng Đào tạo.</p>
          </div>

          <div className="mt-5 border-t border-slate-200 pt-4">
            <Link
              to="/ban-cham"
              className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-sm font-semibold text-[#084429] transition-colors hover:bg-emerald-100/80"
            >
              <span>Mở chế độ Bàn chấm (ngoại tuyến)</span>
              <span aria-hidden>→</span>
            </Link>
          </div>
        </form>
      </section>
    </div>
  );
}
