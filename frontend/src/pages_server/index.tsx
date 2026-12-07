/**
 * Chế độ Máy chủ tiểu đoàn (Lương). Đăng nhập là màn riêng; vào trong thì AppShell.
 * URL không thuộc thực đơn của người dùng thì chuyển về trangMacDinh kèm thông báo, không hiện trang 403.
 */
import { useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { AppShell } from "../shared/AppShell";
import { AuthProvider, useAuth } from "../shared/auth";
import ChuaLam from "./ChuaLam";
import DangNhap from "./DangNhap";
import KetQuaCuaToi from "./ket-qua-cua-toi";
import TongQuan from "./tong-quan";

const MAN: Record<string, ReactNode> = {
  "/tong-quan": <TongQuan />,
  "/dot-kiem-tra": <ChuaLam tieuDe="Đợt kiểm tra" maBaoCao="MB01 rút gọn" pr="PR-02" nguoi="Lương" />,
  "/danh-sach": <ChuaLam tieuDe="Danh sách dự kiểm tra" maBaoCao="MB02" pr="PR-03" nguoi="Dũng" />,
  "/giam-sat": <ChuaLam tieuDe="Giám sát bàn chấm" maBaoCao="ISR-S" pr="PR-06" nguoi="Lương" />,
  "/ket-qua": <ChuaLam tieuDe="Kết quả đợt" maBaoCao="MH04 · MB03" pr="PR-07" nguoi="Lương" />,
  "/ket-qua-cua-toi": <KetQuaCuaToi />,
  "/phuc-tra": <ChuaLam tieuDe="Xét đơn phúc tra" maBaoCao="MH02" pr="PR-10" nguoi="Lương" />,
  "/luyen-tap": <ChuaLam tieuDe="Luyện tập" maBaoCao="MB06 · MB07" pr="PR-11" nguoi="Dũng" />,
  "/bao-cao": <ChuaLam tieuDe="Báo cáo" maBaoCao="MB08 · MB09" pr="PR-12" nguoi="Lương" />,
  "/bang-dieu-khien": <ChuaLam tieuDe="Bảng điều khiển" maBaoCao="MH03" pr="PR-12" nguoi="Lương" />,
  "/quan-tri": <ChuaLam tieuDe="Quản trị" pr="PR-08" nguoi="Lương" />,
};

function TrangDuocBaoVe() {
  const { me, datThongBao } = useAuth();
  const { pathname } = useLocation();
  const duocPhep = !!me?.menu.some((m) => pathname === m.duongDan || pathname.startsWith(`${m.duongDan}/`));
  const laGoc = pathname === "/" || pathname === "";
  useEffect(() => {
    if (me && !duocPhep && !laGoc) datThongBao("Bạn không có quyền mở trang này");
  }, [me, duocPhep, laGoc, datThongBao]);
  if (!me) return null;
  if (!duocPhep) return <Navigate to={me.trangMacDinh} replace />;
  const goc = "/" + pathname.split("/")[1];
  return <AppShell>{MAN[goc] ?? <Navigate to={me.trangMacDinh} replace />}</AppShell>;
}

function CongVao() {
  const { me, dangTai } = useAuth();
  const loc = useLocation();
  if (dangTai) return <div className="p-6 text-slate-600">Đang tải...</div>;
  if (loc.pathname === "/dang-nhap") {
    if (!me) return <DangNhap />;
    const tiep = new URLSearchParams(loc.search).get("tiep");
    const duocPhep = !!tiep && me.menu.some((m) => tiep === m.duongDan || tiep.startsWith(`${m.duongDan}/`) || tiep.startsWith(`${m.duongDan}?`));
    return <Navigate to={duocPhep ? tiep : me.trangMacDinh} replace />;
  }
  if (!me) {
    const tiep = loc.pathname + loc.search;
    return <Navigate to={tiep === "/" ? "/dang-nhap" : `/dang-nhap?tiep=${encodeURIComponent(tiep)}`} replace />;
  }
  return (
    <Routes>
      <Route path="*" element={<TrangDuocBaoVe />} />
    </Routes>
  );
}

export default function ServerApp() {
  return (
    <AuthProvider>
      <CongVao />
    </AuthProvider>
  );
}
