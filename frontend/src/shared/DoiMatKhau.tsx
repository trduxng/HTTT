import { useState, type FormEvent } from "react";

import { api, LoiApi } from "./api";
import { useAuth, type Me } from "./auth";
import { Button, Dialog, O, kieuInput } from "./ui";

/** Hộp thoại đổi mật khẩu, mở từ tên người dùng ở góc phải. */
export function DoiMatKhau({ mo, onDong }: { mo: boolean; onDong: () => void }) {
  const { datMe, datThongBao } = useAuth();
  const [cu, setCu] = useState("");
  const [moi, setMoi] = useState("");
  const [lai, setLai] = useState("");
  const [loi, setLoi] = useState<string | null>(null);
  const [dangGui, setDangGui] = useState(false);

  const dong = () => {
    setCu("");
    setMoi("");
    setLai("");
    setLoi(null);
    onDong();
  };

  const gui = async (e: FormEvent) => {
    e.preventDefault();
    if (moi.length < 8) return setLoi("Mật khẩu mới phải có ít nhất 8 ký tự");
    if (moi !== lai) return setLoi("Nhập lại mật khẩu mới chưa khớp");
    setDangGui(true);
    try {
      const me = await api<Me>("/auth/doi-mat-khau", { body: { matKhauCu: cu, matKhauMoi: moi } });
      datMe(me);
      datThongBao("Đã đổi mật khẩu. Các phiên đăng nhập khác đã bị đăng xuất.");
      dong();
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không đổi được mật khẩu");
    } finally {
      setDangGui(false);
    }
  };

  return (
    <Dialog mo={mo} tieuDe="Đổi mật khẩu" onDong={dong}>
      <form onSubmit={gui} className="space-y-3">
        <O nhan="Mật khẩu hiện tại">
          <input type="password" className={kieuInput} value={cu} onChange={(e) => setCu(e.target.value)} autoComplete="current-password" required />
        </O>
        <O nhan="Mật khẩu mới (ít nhất 8 ký tự)">
          <input type="password" className={kieuInput} value={moi} onChange={(e) => setMoi(e.target.value)} autoComplete="new-password" required />
        </O>
        <O nhan="Nhập lại mật khẩu mới">
          <input type="password" className={kieuInput} value={lai} onChange={(e) => setLai(e.target.value)} autoComplete="new-password" required />
        </O>
        {loi && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">{loi}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" onClick={dong}>Huỷ</Button>
          <Button type="submit" bien="chinh" disabled={dangGui}>Đổi mật khẩu</Button>
        </div>
      </form>
    </Dialog>
  );
}
