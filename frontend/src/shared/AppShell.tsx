/**
 * Bố cục giữ theo integrated-node-react: thanh bên tối bên trái, thanh trên có tên người dùng và phạm vi, nội dung thẻ trắng.
 * Học viên không có thanh bên. Thực đơn dựng từ me.menu do máy chủ trả.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";

import { TEN_HO_SO, useAuth } from "./auth";
import { DoiMatKhau } from "./DoiMatKhau";

function DaiCanhBaoPhien() {
  const { hetHan, giaHan } = useAuth();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);
  if (!hetHan || hetHan - now > 2 * 60_000) return null;
  const giay = Math.max(0, Math.round((hetHan - now) / 1000));
  return (
    <button onClick={() => void giaHan()} className="w-full bg-amber-300 px-4 py-2 text-center text-sm font-medium text-amber-950 hover:bg-amber-200">
      Phiên sắp hết ({Math.floor(giay / 60)}:{String(giay % 60).padStart(2, "0")}). Bấm để tiếp tục.
    </button>
  );
}

function ThongBaoNho() {
  const { thongBao, datThongBao } = useAuth();
  useEffect(() => {
    if (!thongBao) return;
    const id = setTimeout(() => datThongBao(null), 5_000);
    return () => clearTimeout(id);
  }, [thongBao, datThongBao]);
  if (!thongBao) return null;
  return (
    <div role="status" className="fixed bottom-4 right-4 z-50 rounded-md bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">
      {thongBao}
    </div>
  );
}

function MenuNguoiDung() {
  const { me, dangXuat } = useAuth();
  const [mo, setMo] = useState(false);
  const [doiMK, setDoiMK] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setMo(false);
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, []);
  if (!me) return null;
  // Chỉ hiện tên vai trò đang đăng nhập (không ghép bộ phận, phạm vi).
  const tenVaiTro = TEN_HO_SO[me.hoSo] || (me.maVT === "VT01" ? "Học viên" : me.maVT === "VT02" ? "Giám khảo" : me.tenVT);
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setMo(!mo)} className="flex items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-emerald-50/70" aria-haspopup="menu" aria-expanded={mo}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B5D38] text-sm font-semibold text-white ring-2 ring-[#D4A017]/50">{me.hoTen.split(" ").pop()?.[0] ?? "?"}</span>
        <span className="hidden sm:block">
          <span className="block text-sm font-medium text-slate-900">{me.hoTen}</span>
          <span className="block text-xs text-slate-600">{tenVaiTro}</span>
        </span>
        <span aria-hidden className="text-slate-500">▾</span>
      </button>
      {mo && (
        <div role="menu" className="absolute right-0 z-40 mt-1 w-60 rounded-md border border-slate-200 bg-white py-1 shadow-lg">
          <div className="border-b border-slate-100 px-4 py-2 text-xs text-slate-600">
            Tên đăng nhập: <b className="text-slate-800">{me.tenDangNhap}</b>
          </div>
          <button role="menuitem" className="block w-full px-4 py-2 text-left text-sm hover:bg-slate-50" onClick={() => { setMo(false); setDoiMK(true); }}>
            Đổi mật khẩu
          </button>
          <button role="menuitem" className="block w-full px-4 py-2 text-left text-sm text-red-700 hover:bg-slate-50" onClick={() => void dangXuat()}>
            Đăng xuất
          </button>
        </div>
      )}
      <DoiMatKhau mo={doiMK} onDong={() => setDoiMK(false)} />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  const coThanhBen = me?.maVT !== "VT01";
  return (
    <div className="khung-in flex h-full">
      {coThanhBen && (
        <aside className="khong-in hidden w-64 shrink-0 flex-col border-r border-emerald-950 bg-gradient-to-b from-[#072B1C] via-[#093623] to-[#062216] text-emerald-50 md:flex">
          <div className="h-1 w-full bg-gradient-to-r from-[#B91C1C] via-[#EAB308] to-[#0B5D38]" />
          <div className="border-b border-emerald-900/80 px-4 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-2 ring-[#EAB308]/80">
                <img src="/logo-mta.png" alt="Logo Học viện Kỹ thuật Quân sự" className="h-full w-full rounded-full object-contain" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#FACC15]">Học viện KTQS · MTA</div>
                <div className="text-sm font-semibold leading-snug text-white">Quản lý Điều lệnh</div>
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between rounded-md bg-black/20 px-2.5 py-1 text-[11px] text-emerald-200">
              <span>Tiểu đoàn 1</span>
              <span className="inline-flex items-center gap-1 font-medium text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Nội bộ
              </span>
            </div>
          </div>
          <nav className="flex-1 space-y-1 overflow-y-auto p-3">
            {me?.menu.map((m) => (
              <NavLink
                key={m.ma}
                to={m.duongDan}
                className={({ isActive }) =>
                  `block rounded-md px-3 py-2 text-sm transition-colors ${
                    isActive
                      ? "border-l-4 border-[#EAB308] bg-[#0E6A40] font-semibold text-white shadow-sm"
                      : "border-l-4 border-transparent text-emerald-100/85 hover:bg-emerald-900/60 hover:text-white"
                  }`
                }
              >
                {m.nhan}
              </NavLink>
            ))}
          </nav>
          <div className="border-t border-emerald-900/80 px-4 py-3 text-[11px] text-emerald-200/75">
            <div className="font-medium text-emerald-100">236 Hoàng Quốc Việt, Hà Nội</div>
            <div>Phòng Đào tạo · Kiểm tra điều lệnh</div>
          </div>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="khong-in">
          <DaiCanhBaoPhien />
        </div>
        <header className="khong-in flex items-center justify-between gap-3 border-b-2 border-[#D4A017]/40 bg-white px-5 py-2 shadow-xs">
          <div className="flex items-center gap-3 text-sm text-slate-700">
            {coThanhBen ? (
              <>
                <div className="hidden items-center gap-2 md:flex">
                  <span className="h-2 w-2 rounded-full bg-[#0B5D38]" />
                  <span className="font-semibold text-slate-800">Học viện Kỹ thuật Quân sự</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600">Hệ thống Quản lý kiểm tra Điều lệnh cấp Tiểu đoàn</span>
                </div>
                <nav className="flex flex-wrap items-center gap-1 md:hidden">
                  <img src="/logo-mta.png" alt="MTA" className="mr-1 h-7 w-7 rounded-full object-contain" />
                  {me?.menu.map((m) => (
                    <NavLink
                      key={m.ma}
                      to={m.duongDan}
                      className={({ isActive }) =>
                        `rounded px-2 py-1 text-xs font-medium ${isActive ? "bg-[#0B5D38] text-white" : "text-slate-700 hover:bg-slate-100"}`
                      }
                    >
                      {m.nhan}
                    </NavLink>
                  ))}
                </nav>
              </>
            ) : (
              <div className="flex items-center gap-2.5">
                <img src="/logo-mta.png" alt="Logo Học viện Kỹ thuật Quân sự" className="h-9 w-9 rounded-full object-contain ring-1 ring-[#D4A017]/60" />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0B5D38]">Học viện Kỹ thuật Quân sự</div>
                  <div className="text-sm font-semibold text-slate-900">Cổng tra cứu Điều lệnh học viên</div>
                </div>
              </div>
            )}
          </div>
          <MenuNguoiDung />
        </header>
        <main className="vung-in flex-1 overflow-y-auto p-5 md:p-6">{children}</main>
      </div>
      <ThongBaoNho />
    </div>
  );
}
