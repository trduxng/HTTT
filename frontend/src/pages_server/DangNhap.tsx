/** Trang đăng nhập (mục 5A.1): đứng riêng, không nằm trong thực đơn. */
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
    <div className="flex min-h-full items-center justify-center bg-slate-900 p-4">
      <form onSubmit={gui} className="w-full max-w-md rounded-lg bg-white p-7 shadow-xl">
        <h1 className="text-xl font-semibold leading-snug text-slate-900">
          Hệ thống Quản lý kiểm tra Điều lệnh
          <br />
          cấp Tiểu đoàn
        </h1>
        <p className="mt-1 flex items-center gap-2 text-sm text-slate-700">
          Chế độ: Máy chủ tiểu đoàn
          <span className="inline-flex items-center gap-1">
            <span className={`h-2.5 w-2.5 rounded-full ${mayChu === "ok" ? "bg-green-600" : mayChu === "loi" ? "bg-red-600" : "bg-slate-400"}`} />
            {mayChu === "ok" ? "Máy chủ sẵn sàng" : mayChu === "loi" ? "Không kết nối được máy chủ" : "Đang kiểm tra"}
          </span>
        </p>

        {lyDo && <p className="mt-4 rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-300">{lyDo}</p>}

        <div className="mt-6 space-y-4">
          <O nhan="Tên đăng nhập">
            <input className={kieuInput} value={ten} onChange={(e) => setTen(e.target.value)} autoComplete="username" autoFocus required />
          </O>
          <O nhan="Mật khẩu">
            <div className="flex gap-2">
              <input type={hien ? "text" : "password"} className={kieuInput} value={mk} onChange={(e) => setMk(e.target.value)} autoComplete="current-password" required />
              <Button type="button" onClick={() => setHien(!hien)} aria-label={hien ? "Ẩn mật khẩu" : "Hiện mật khẩu"}>
                {hien ? "Ẩn" : "Hiện"}
              </Button>
            </div>
          </O>
        </div>

        <Button type="submit" bien="chinh" disabled={dangGui} className="mt-6 w-full py-2.5 text-base">
          {dangGui ? "Đang đăng nhập..." : "Đăng nhập"}
        </Button>

        {loi && (
          <p className="mt-4 rounded bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200" role="alert">
            {loi}
          </p>
        )}
        <p className="mt-5 text-sm text-slate-600">Học viên đăng nhập bằng mã học viên.</p>
        <p className="text-sm text-slate-600">Quên mật khẩu: liên hệ quản trị Phòng Đào tạo.</p>
        <div className="mt-5 border-t border-slate-200 pt-4">
          <Link to="/ban-cham" className="text-sm font-medium text-blue-800 hover:underline">
            Mở chế độ bàn chấm (giám khảo chấm ngoại tuyến) →
          </Link>
        </div>
      </form>
    </div>
  );
}
