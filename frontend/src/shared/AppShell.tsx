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
      <button onClick={() => setMo(!mo)} className="flex items-center gap-3 rounded-md px-3 py-1.5 text-left hover:bg-slate-100" aria-haspopup="menu" aria-expanded={mo}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-800 text-sm font-semibold text-white">{me.hoTen.split(" ").pop()?.[0] ?? "?"}</span>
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
        <aside className="khong-in hidden w-60 shrink-0 flex-col bg-slate-900 text-slate-200 md:flex">
          <div className="border-b border-slate-800 px-5 py-4">
            <div className="text-sm font-semibold leading-snug text-white">Hệ thống Quản lý kiểm tra Điều lệnh cấp Tiểu đoàn</div>
            <div className="text-xs text-slate-400">Máy chủ tiểu đoàn</div>
          </div>
          <nav className="flex-1 space-y-0.5 p-3">
            {me?.menu.map((m) => (
              <NavLink
                key={m.ma}
                to={m.duongDan}
                className={({ isActive }) => `block rounded-md px-3 py-2 text-sm ${isActive ? "bg-blue-800 font-medium text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}
              >
                {m.nhan}
              </NavLink>
            ))}
          </nav>
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="khong-in">
          <DaiCanhBaoPhien />
        </div>
        <header className="khong-in flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-2">
          <div className="text-sm text-slate-600">
            {coThanhBen ? (
              <nav className="flex gap-1 md:hidden">
                {me?.menu.map((m) => (
                  <NavLink key={m.ma} to={m.duongDan} className={({ isActive }) => `rounded px-2 py-1 ${isActive ? "bg-blue-800 text-white" : ""}`}>
                    {m.nhan}
                  </NavLink>
                ))}
              </nav>
            ) : (
              <span className="font-semibold text-slate-900">Hệ thống Quản lý kiểm tra Điều lệnh cấp Tiểu đoàn</span>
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
