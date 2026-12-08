/**
 * Trạng thái đăng nhập. Web chỉ dùng quyen[], menu[], trangMacDinh do máy chủ trả về, không tự suy quyền từ tên vai trò.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { api, dangKyNghe } from "./api";

export type MucMenu = { ma: string; nhan: string; duongDan: string };
export type Me = {
  maND: string;
  tenDangNhap: string;
  hoTen: string;
  maVT: string;
  tenVT: string;
  hoSo: string;
  maDVPhamVi: string | null;
  tenDVPhamVi: string | null;
  maHV: string | null;
  maCB: string | null;
  quyen: string[];
  menu: MucMenu[];
  trangMacDinh: string;
  hetHanLuc: string;
};

type AuthCtx = {
  me: Me | null;
  dangTai: boolean;
  hetHan: number | null;
  thongBao: string | null;
  datThongBao: (s: string | null) => void;
  dangNhap: (tenDangNhap: string, matKhau: string) => Promise<Me>;
  dangXuat: () => Promise<void>;
  giaHan: () => Promise<void>;
  datMe: (me: Me) => void;
  co: (quyen: string) => boolean;
};

const Ctx = createContext<AuthCtx | null>(null);

export const TEN_HO_SO: Record<string, string> = {
  MacDinh: "",
  TroLy: "Trợ lý",
  TruongPhong: "Trưởng phòng ĐT",
  QuanTri: "Quản trị",
  BanGiamDoc: "Ban Giám đốc",
  ChiHuy: "Chỉ huy đơn vị",
  ToTruong: "Tổ trưởng",
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [hetHan, setHetHan] = useState<number | null>(null);
  const [thongBao, datThongBao] = useState<string | null>(null);
  const nav = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    api<Me>("/auth/me", { boQuaChuyenHuong: true })
      .then(setMe)
      .catch(() => setMe(null))
      .finally(() => setDangTai(false));
  }, []);

  // Đăng ký xử lý 401/403 toàn cục.
  useEffect(() => {
    dangKyNghe({
      hanPhien: setHetHan,
      hetPhien: (tb) => {
        setMe(null);
        setHetHan(null);
        const tiep = loc.pathname + loc.search;
        const q = new URLSearchParams({ "ly-do": tb || "Phiên đã hết hạn" });
        if (tiep !== "/" && !tiep.startsWith("/dang-nhap")) q.set("tiep", tiep);
        nav(`/dang-nhap?${q.toString()}`, { replace: true });
      },
      khongCoQuyen: () => {
        datThongBao("Bạn không có quyền mở trang này");
        if (me) nav(me.trangMacDinh, { replace: true });
      },
    });
  }, [nav, loc.pathname, loc.search, me]);

  const dangNhap = useCallback(async (tenDangNhap: string, matKhau: string) => {
    const m = await api<Me>("/auth/login", { body: { tenDangNhap, matKhau }, boQuaChuyenHuong: true });
    setMe(m);
    setHetHan(new Date(m.hetHanLuc).getTime());
    return m;
  }, []);

  const dangXuat = useCallback(async () => {
    await api("/auth/logout", { method: "POST", boQuaChuyenHuong: true }).catch(() => undefined);
    setMe(null);
    setHetHan(null);
    nav("/dang-nhap", { replace: true });
  }, [nav]);

  const giaHan = useCallback(async () => {
    const m = await api<Me>("/auth/me");
    setMe(m);
  }, []);

  const value = useMemo<AuthCtx>(
    () => ({
      me,
      dangTai,
      hetHan,
      thongBao,
      datThongBao,
      dangNhap,
      dangXuat,
      giaHan,
      datMe: setMe,
      co: (q: string) => !!me?.quyen.includes(q),
    }),
    [me, dangTai, hetHan, thongBao, dangNhap, dangXuat, giaHan],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth phải nằm trong AuthProvider");
  return c;
}

/** Phạm vi dữ liệu của người dùng (MaDVPhamVi). */
export function useScope() {
  const { me } = useAuth();
  return {
    maDVPhamVi: me?.maDVPhamVi ?? null,
    nhan: me?.maVT === "VT01" ? "Của tôi" : me?.maVT === "VT02" ? "" : me?.maDVPhamVi ? `Phạm vi: ${me.maDVPhamVi}` : "Toàn tiểu đoàn",
    toanTieuDoan: !me?.maDVPhamVi && me?.maVT !== "VT01",
  };
}

/** Ẩn phần tử khi không có quyền (không vẽ rồi khoá). */
export function RoleGate({ quyen, children }: { quyen: string | string[]; children: ReactNode }) {
  const { co } = useAuth();
  const ds = Array.isArray(quyen) ? quyen : [quyen];
  return ds.every(co) ? <>{children}</> : null;
}
