/** Thẻ Tài khoản & nhật ký: danh sách tài khoản, tạo, sửa hồ sơ và phạm vi, mở khoá, đặt lại mật khẩu; nhật ký truy cập. */
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { api } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import { Button, Card, ConfirmDialog, DataTable, Dialog, O, StatusBadge, kieuInput } from "../../shared/ui";

type ND = {
  maND: string; tenDangNhap: string; hoTen: string; maCB: string | null; maHV: string | null; trangThai: string; soLanSai: number;
  khoaDen: string | null; maVT: string; tenVT: string; hoSo: string; maDVPhamVi: string | null; denNgay: string | null; dangNhapCuoi: string | null;
};
type NK = { tong: number; trang: number; coTrang: number; dong: Array<{ maNK: number; thoiDiem: string; tenDangNhap: string | null; mayTram: string; hanhDong: string; ketQua: string }> };

const TEN_HO_SO: Record<string, string> = { MacDinh: "Mặc định", TroLy: "Trợ lý", QuanTri: "Quản trị", BanGiamDoc: "Ban Giám đốc", ChiHuy: "Chỉ huy đơn vị", ToTruong: "Tổ trưởng" };
const HO_SO_THEO_VT: Record<string, string[]> = { VT01: ["MacDinh"], VT02: ["MacDinh", "ToTruong"], VT03: ["MacDinh", "TroLy", "QuanTri", "BanGiamDoc", "ChiHuy"] };
const DON_VI = ["d1", "c1", "c2", "c3", "c4", "c5", "c6"];
const gio = (s: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)} ${s.slice(11, 16)}` : "–");
const dangKhoa = (n: ND) => n.trangThai === "Khoá" || (!!n.khoaDen && n.khoaDen > new Date().toISOString().replace("T", " ").slice(0, 19));

function TrangThai({ n }: { n: ND }) {
  if (n.trangThai === "Ngừng") return <StatusBadge mau="xam">Ngừng</StatusBadge>;
  if (dangKhoa(n)) return <StatusBadge mau="do">{n.trangThai === "Khoá" ? "Khoá" : `Khoá tạm đến ${n.khoaDen?.slice(11, 16)}`}</StatusBadge>;
  return <StatusBadge mau="xanh">Hoạt động</StatusBadge>;
}

function MatKhauTam({ mk, ten, onDong }: { mk: string | null; ten: string; onDong: () => void }) {
  return (
    <Dialog mo={!!mk} tieuDe="Mật khẩu tạm" onDong={onDong} chan={<Button bien="chinh" onClick={onDong}>Đã ghi lại</Button>}>
      <p className="text-sm text-slate-700">Mật khẩu tạm của <b>{ten}</b>. Chỉ hiện một lần; người dùng đổi ngay sau khi đăng nhập.</p>
      <p className="mt-3 rounded-md bg-slate-100 px-3 py-2 text-center font-mono text-xl tracking-wider">{mk}</p>
    </Dialog>
  );
}

export default function TaiKhoan() {
  const { me } = useAuth();
  const [maVT, setMaVT] = useState("VT03");
  const [q, setQ] = useState("");
  const [ds, setDs] = useState<ND[]>([]);
  const [chon, setChon] = useState<ND | null>(null);
  const [sua, setSua] = useState<{ trangThai: string; hoSo: string; maDVPhamVi: string; denNgay: string }>({ trangThai: "", hoSo: "", maDVPhamVi: "", denNgay: "" });
  const [tao, setTao] = useState<{ tenDangNhap: string; ma: string; maVT: string; hoSo: string; maDVPhamVi: string } | null>(null);
  const [mk, setMk] = useState<{ mk: string; ten: string } | null>(null);
  const [hoiDatLai, setHoiDatLai] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [tb, setTb] = useState<string | null>(null);
  const [nk, setNk] = useState<NK | null>(null);
  const [locNk, setLocNk] = useState({ ketQua: "", maND: "", trang: 1 });

  const tai = useCallback(() => {
    const p = new URLSearchParams();
    if (maVT) p.set("maVT", maVT);
    if (q.trim()) p.set("q", q.trim());
    api<ND[]>(`/quan-tri/nguoi-dung?${p}`).then(setDs).catch((e: Error) => setLoi(e.message));
  }, [maVT, q]);
  useEffect(() => {
    const id = setTimeout(tai, 200);
    return () => clearTimeout(id);
  }, [tai]);
  const taiNk = useCallback(() => {
    const p = new URLSearchParams({ trang: String(locNk.trang), coTrang: "15" });
    if (locNk.ketQua) p.set("ketQua", locNk.ketQua);
    if (locNk.maND.trim()) p.set("maND", locNk.maND.trim());
    api<NK>(`/quan-tri/nhat-ky-truy-cap?${p}`).then(setNk).catch(() => undefined);
  }, [locNk]);
  useEffect(() => {
    const id = setTimeout(taiNk, 200);
    return () => clearTimeout(id);
  }, [taiNk]);

  const moSua = (n: ND) => {
    setLoi(null);
    setChon(n);
    setSua({ trangThai: n.trangThai, hoSo: n.hoSo, maDVPhamVi: n.maDVPhamVi ?? "", denNgay: n.denNgay ?? "" });
  };
  const thucHien = async (fn: () => Promise<unknown>, xong: string) => {
    setLoi(null);
    try {
      await fn();
      setTb(xong);
      setChon(null);
      tai();
      taiNk();
    } catch (e) {
      setLoi((e as Error).message);
    }
  };
  const luuSua = (e: FormEvent) => {
    e.preventDefault();
    if (chon) void thucHien(() => api(`/quan-tri/nguoi-dung/${chon.maND}`, { method: "PATCH", body: sua }), `Đã lưu tài khoản ${chon.tenDangNhap}.`);
  };
  const luuTao = async (e: FormEvent) => {
    e.preventDefault();
    if (!tao) return;
    setLoi(null);
    try {
      const r = await api<{ maND: string; tenDangNhap: string; matKhauTam: string }>("/quan-tri/nguoi-dung", {
        body: { tenDangNhap: tao.tenDangNhap, [tao.maVT === "VT01" ? "maHV" : "maCB"]: tao.ma, maVT: tao.maVT, hoSo: tao.hoSo, maDVPhamVi: tao.maDVPhamVi || null },
      });
      setTao(null);
      setMk({ mk: r.matKhauTam, ten: r.tenDangNhap });
      tai();
    } catch (err) {
      setLoi((err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <label className="text-sm text-slate-700">
            <span className="mb-1 block">Vai trò</span>
            <select className={`${kieuInput} w-auto py-1.5 text-sm`} value={maVT} onChange={(e) => setMaVT(e.target.value)}>
              <option value="VT03">Phòng Đào tạo</option>
              <option value="VT02">Khoa Quân sự chung</option>
              <option value="VT01">Học viên</option>
              <option value="">Tất cả</option>
            </select>
          </label>
          <label className="text-sm text-slate-700">
            <span className="mb-1 block">Tìm</span>
            <input className={`${kieuInput} w-56 py-1.5 text-sm`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tên đăng nhập, họ tên, mã" />
          </label>
          <span className="text-sm text-slate-600">{ds.length} tài khoản</span>
          <Button bien="chinh" className="ml-auto" onClick={() => { setLoi(null); setTao({ tenDangNhap: "", ma: "", maVT: "VT03", hoSo: "TroLy", maDVPhamVi: "" }); }}>Tạo tài khoản</Button>
        </div>
        {tb && <p role="status" className="mb-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-900">{tb}</p>}
        <div className="max-h-[50vh] overflow-y-auto">
          <DataTable
            khoa={(n) => n.maND}
            dong={ds}
            onChon={moSua}
            cot={[
              { tieuDe: "Tên đăng nhập", o: (n) => <span className="font-medium">{n.tenDangNhap}</span> },
              { tieuDe: "Họ tên", o: (n) => <span className="whitespace-nowrap">{n.hoTen || "–"}</span> },
              { tieuDe: "Hồ sơ", o: (n) => `${TEN_HO_SO[n.hoSo] ?? n.hoSo}` },
              { tieuDe: "Phạm vi", o: (n) => n.maDVPhamVi ?? (n.maVT === "VT01" ? "Của mình" : "Toàn tiểu đoàn") },
              { tieuDe: "Trạng thái", o: (n) => <TrangThai n={n} /> },
              { tieuDe: "Sai liên tiếp", o: (n) => n.soLanSai, canPhai: true },
              { tieuDe: "Đăng nhập cuối", o: (n) => <span className="whitespace-nowrap tabular-nums">{gio(n.dangNhapCuoi)}</span> },
            ]}
          />
        </div>
      </Card>

      <Card tieuDe="Nhật ký truy cập" phai={nk && <span className="text-sm text-slate-600">{nk.tong} dòng</span>}>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <label className="text-sm text-slate-700">
            <span className="mb-1 block">Kết quả</span>
            <select className={`${kieuInput} w-auto py-1.5 text-sm`} value={locNk.ketQua} onChange={(e) => setLocNk({ ...locNk, ketQua: e.target.value, trang: 1 })}>
              <option value="">Tất cả</option>
              <option>Thành công</option>
              <option>Thất bại</option>
            </select>
          </label>
          <label className="text-sm text-slate-700">
            <span className="mb-1 block">Tài khoản</span>
            <input className={`${kieuInput} w-48 py-1.5 text-sm`} placeholder="Tên đăng nhập" value={locNk.maND} onChange={(e) => setLocNk({ ...locNk, maND: e.target.value, trang: 1 })} />
          </label>
          {nk && nk.tong > nk.coTrang && (
            <span className="ml-auto flex items-center gap-2 text-sm">
              <Button disabled={nk.trang <= 1} onClick={() => setLocNk({ ...locNk, trang: nk.trang - 1 })}>Trước</Button>
              Trang {nk.trang}/{Math.ceil(nk.tong / nk.coTrang)}
              <Button disabled={nk.trang * nk.coTrang >= nk.tong} onClick={() => setLocNk({ ...locNk, trang: nk.trang + 1 })}>Sau</Button>
            </span>
          )}
        </div>
        <DataTable
          khoa={(r) => String(r.maNK)}
          dong={nk?.dong ?? []}
          cot={[
            { tieuDe: "Thời điểm", o: (r) => <span className="whitespace-nowrap tabular-nums">{r.thoiDiem}</span> },
            { tieuDe: "Tài khoản", o: (r) => r.tenDangNhap ?? "–" },
            { tieuDe: "Máy trạm", o: (r) => r.mayTram },
            { tieuDe: "Hành động", o: (r) => r.hanhDong },
            { tieuDe: "Kết quả", o: (r) => <StatusBadge mau={r.ketQua === "Thành công" ? "xanh" : "do"}>{r.ketQua}</StatusBadge> },
          ]}
        />
      </Card>

      <Dialog mo={!!chon} tieuDe={`Tài khoản ${chon?.tenDangNhap ?? ""}`} onDong={() => setChon(null)}>
        {chon && (
          <form onSubmit={luuSua} className="space-y-3">
            <p className="text-sm text-slate-700">{chon.hoTen} · {chon.tenVT}</p>
            <O nhan="Trạng thái">
              <select className={kieuInput} value={sua.trangThai} onChange={(e) => setSua({ ...sua, trangThai: e.target.value })} disabled={chon.maND === me?.maND}>
                <option>Hoạt động</option><option>Khoá</option><option>Ngừng</option>
              </select>
            </O>
            <O nhan="Hồ sơ quyền">
              <select className={kieuInput} value={sua.hoSo} onChange={(e) => setSua({ ...sua, hoSo: e.target.value })} disabled={chon.maND === me?.maND}>
                {(HO_SO_THEO_VT[chon.maVT] ?? []).map((h) => <option key={h} value={h}>{TEN_HO_SO[h]}</option>)}
              </select>
            </O>
            {chon.maVT !== "VT01" && (
              <O nhan="Phạm vi đơn vị">
                <select className={kieuInput} value={sua.maDVPhamVi} onChange={(e) => setSua({ ...sua, maDVPhamVi: e.target.value })}>
                  <option value="">Toàn tiểu đoàn</option>
                  {DON_VI.map((d) => <option key={d}>{d}</option>)}
                </select>
              </O>
            )}
            <O nhan="Hết hạn vai trò (để trống nếu không hạn)">
              <input type="date" className={kieuInput} value={sua.denNgay} onChange={(e) => setSua({ ...sua, denNgay: e.target.value })} />
            </O>
            {loi && <p role="alert" className="text-sm text-red-700">{loi}</p>}
            <div className="flex flex-wrap justify-between gap-2 pt-1">
              <div className="flex gap-2">
                {(dangKhoa(chon) || chon.soLanSai > 0) && <Button type="button" onClick={() => void thucHien(() => api(`/quan-tri/nguoi-dung/${chon.maND}/mo-khoa`, { body: {} }), `Đã mở khoá ${chon.tenDangNhap}.`)}>Mở khoá</Button>}
                <Button type="button" onClick={() => setHoiDatLai(true)}>Đặt lại mật khẩu</Button>
              </div>
              <Button bien="chinh" type="submit">Lưu</Button>
            </div>
          </form>
        )}
      </Dialog>

      <ConfirmDialog
        mo={hoiDatLai}
        tieuDe="Đặt lại mật khẩu"
        nhanXacNhan="Đặt lại"
        onDong={() => setHoiDatLai(false)}
        onXacNhan={async () => {
          setHoiDatLai(false);
          if (!chon) return;
          try {
            const r = await api<{ matKhauTam: string }>(`/quan-tri/nguoi-dung/${chon.maND}/dat-lai-mat-khau`, { body: {} });
            setMk({ mk: r.matKhauTam, ten: chon.tenDangNhap });
            setChon(null);
          } catch (e) {
            setLoi((e as Error).message);
          }
        }}
        noiDung={<>Sinh mật khẩu tạm mới cho <b>{chon?.tenDangNhap}</b>. Mọi phiên đang mở của tài khoản này bị cắt.</>}
      />

      <Dialog mo={!!tao} tieuDe="Tạo tài khoản" onDong={() => setTao(null)}>
        {tao && (
          <form onSubmit={luuTao} className="space-y-3">
            <O nhan="Tên đăng nhập *"><input className={kieuInput} required value={tao.tenDangNhap} onChange={(e) => setTao({ ...tao, tenDangNhap: e.target.value })} /></O>
            <O nhan="Vai trò">
              <select className={kieuInput} value={tao.maVT} onChange={(e) => setTao({ ...tao, maVT: e.target.value, hoSo: HO_SO_THEO_VT[e.target.value]![0]! })}>
                <option value="VT03">Phòng Đào tạo</option><option value="VT02">Khoa Quân sự chung</option><option value="VT01">Học viên</option>
              </select>
            </O>
            <O nhan={tao.maVT === "VT01" ? "Mã học viên *" : "Mã cán bộ *"}><input className={kieuInput} required value={tao.ma} onChange={(e) => setTao({ ...tao, ma: e.target.value.toUpperCase() })} /></O>
            <O nhan="Hồ sơ quyền">
              <select className={kieuInput} value={tao.hoSo} onChange={(e) => setTao({ ...tao, hoSo: e.target.value })}>
                {(HO_SO_THEO_VT[tao.maVT] ?? []).map((h) => <option key={h} value={h}>{TEN_HO_SO[h]}</option>)}
              </select>
            </O>
            {tao.maVT !== "VT01" && (
              <O nhan="Phạm vi đơn vị">
                <select className={kieuInput} value={tao.maDVPhamVi} onChange={(e) => setTao({ ...tao, maDVPhamVi: e.target.value })}>
                  <option value="">Toàn tiểu đoàn</option>
                  {DON_VI.map((d) => <option key={d}>{d}</option>)}
                </select>
              </O>
            )}
            <p className="text-xs text-slate-600">Mật khẩu tạm sinh tự động và chỉ hiện một lần sau khi tạo.</p>
            {loi && <p role="alert" className="text-sm text-red-700">{loi}</p>}
            <div className="flex justify-end gap-2"><Button type="button" onClick={() => setTao(null)}>Huỷ</Button><Button bien="chinh" type="submit">Tạo</Button></div>
          </form>
        )}
      </Dialog>

      <MatKhauTam mk={mk?.mk ?? null} ten={mk?.ten ?? ""} onDong={() => setMk(null)} />
    </div>
  );
}
