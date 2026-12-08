/** Thẻ 2 của MC-0 Quản trị: Tài khoản người dùng & Nhật ký truy cập / thay đổi. */
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { api, LoiApi } from "../../shared/api";
import { TEN_HO_SO } from "../../shared/auth";
import { Button, Card, ConfirmDialog, DataTable, Dialog, O, StatusBadge, kieuInput, type Cot } from "../../shared/ui";

type NguoiDung = {
  maND: string;
  tenDangNhap: string;
  hoTen: string;
  maCB: string | null;
  maHV: string | null;
  trangThai: string;
  soLanSai: number;
  khoaDen: string | null;
  dangBiKhoaTam: boolean;
  maVT: string | null;
  tenVT: string | null;
  hoSo: string;
  maDVPhamVi: string | null;
  tenDVPhamVi: string | null;
};

type ThamChieuND = {
  vaiTro: Array<{ ma: string; ten: string }>;
  hoSo: string[];
  donVi: Array<{ ma: string; ten: string }>;
  canBo: Array<{ ma: string; hoTen: string; chucVu: string }>;
};

type NhatKyTruyCap = {
  maNK: number;
  tenDangNhap: string | null;
  thoiDiem: string;
  mayTram: string;
  hanhDong: string;
  ketQua: string;
};

type NhatKyThayDoi = {
  maTD: number;
  tenBang: string;
  khoaBanGhi: string;
  tenTruong: string;
  giaTriCu: string | null;
  giaTriMoi: string | null;
  tenDangNhap: string | null;
  thoiDiem: string;
  canCu: string | null;
};

type ChuoiInfo = { hopLe: boolean; tong: number; dongLoi: number[] };

export function TheTaiKhoanNhatKy() {
  const [muc, setMuc] = useState<"tai-khoan" | "truy-cap" | "thay-doi">("tai-khoan");
  const [q, setQ] = useState("");
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

  const [dsND, setDsND] = useState<NguoiDung[]>([]);
  const [tc, setTc] = useState<ThamChieuND>({ vaiTro: [], hoSo: [], donVi: [], canBo: [] });
  const [dsTruyCap, setDsTruyCap] = useState<NhatKyTruyCap[]>([]);
  const [dsThayDoi, setDsThayDoi] = useState<NhatKyThayDoi[]>([]);
  const [chuoi, setChuoi] = useState<ChuoiInfo | null>(null);

  const [moForm, setMoForm] = useState(false);
  const [suaMaND, setSuaMaND] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [xacNhanReset, setXacNhanReset] = useState<NguoiDung | null>(null);
  const [matKhauHienMotLan, setMatKhauHienMotLan] = useState<{ tenDangNhap: string; matKhauMoi: string } | null>(null);

  useEffect(() => {
    void api<ThamChieuND>("/quan-tri/tham-chieu").then(setTc).catch(() => undefined);
  }, []);

  const tai = useCallback(async () => {
    setLoi(null);
    const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
    try {
      if (muc === "tai-khoan") {
        const res = await api<{ danhSach: NguoiDung[] }>(`/quan-tri/nguoi-dung${qs}`);
        setDsND(res.danhSach);
      } else if (muc === "truy-cap") {
        const res = await api<{ danhSach: NhatKyTruyCap[] }>(`/quan-tri/nhat-ky-truy-cap${qs}`);
        setDsTruyCap(res.danhSach);
      } else {
        const res = await api<{ danhSach: NhatKyThayDoi[]; chuoi: ChuoiInfo }>(`/quan-tri/nhat-ky-thay-doi${qs}`);
        setDsThayDoi(res.danhSach);
        setChuoi(res.chuoi);
      }
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không tải được dữ liệu");
    }
  }, [muc, q]);

  useEffect(() => {
    void tai();
  }, [tai]);

  const moTaoMoi = () => {
    setSuaMaND(null);
    setForm({ tenDangNhap: "", matKhau: "", maCB: "", maVT: "VT03", hoSo: "ChiHuy", maDVPhamVi: "", trangThai: "Hoạt động" });
    setMoForm(true);
  };

  const moSua = (u: NguoiDung) => {
    setSuaMaND(u.maND);
    setForm({
      tenDangNhap: u.tenDangNhap,
      maVT: u.maVT ?? "VT03",
      hoSo: u.hoSo ?? "MacDinh",
      maDVPhamVi: u.maDVPhamVi ?? "",
      trangThai: u.trangThai,
    });
    setMoForm(true);
  };

  const luuTaiKhoan = async (e: FormEvent) => {
    e.preventDefault();
    setLoi(null);
    setThongBao(null);
    try {
      if (suaMaND) {
        await api(`/quan-tri/nguoi-dung/${encodeURIComponent(suaMaND)}`, { method: "PUT", body: form });
        setThongBao("Đã cập nhật tài khoản");
      } else {
        const kq = await api<{ tenDangNhap: string; matKhauMoi: string }>("/quan-tri/nguoi-dung", { method: "POST", body: form });
        setMatKhauHienMotLan({ tenDangNhap: kq.tenDangNhap, matKhauMoi: kq.matKhauMoi });
        setThongBao(`Đã tạo tài khoản ${kq.tenDangNhap}`);
      }
      setMoForm(false);
      await tai();
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không lưu được tài khoản");
    }
  };

  const moKhoa = async (u: NguoiDung) => {
    setLoi(null);
    try {
      await api(`/quan-tri/nguoi-dung/${encodeURIComponent(u.maND)}/mo-khoa`, { method: "POST" });
      setThongBao(`Đã mở khoá tài khoản ${u.tenDangNhap}`);
      await tai();
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không mở khoá được tài khoản");
    }
  };

  const datLaiMK = async () => {
    if (!xacNhanReset) return;
    setLoi(null);
    try {
      const kq = await api<{ tenDangNhap: string; matKhauMoi: string }>(
        `/quan-tri/nguoi-dung/${encodeURIComponent(xacNhanReset.maND)}/dat-lai-mat-khau`,
        { method: "POST" },
      );
      setXacNhanReset(null);
      setMatKhauHienMotLan(kq);
      setThongBao(`Đã đặt lại mật khẩu cho ${kq.tenDangNhap}`);
      await tai();
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không đặt lại được mật khẩu");
    }
  };

  const cotND: Cot<NguoiDung>[] = [
    { tieuDe: "Tên đăng nhập", o: (u) => <span className="font-medium">{u.tenDangNhap}</span> },
    { tieuDe: "Họ và tên", o: (u) => u.hoTen },
    { tieuDe: "Nhóm quyền", o: (u) => u.tenVT ?? "Chưa gán" },
    { tieuDe: "Hồ sơ", o: (u) => TEN_HO_SO[u.hoSo] || "Mặc định" },
    { tieuDe: "Phạm vi", o: (u) => u.tenDVPhamVi ?? (u.maVT === "VT01" ? "Của mình" : "Toàn tiểu đoàn") },
    {
      tieuDe: "Trạng thái",
      o: (u) => {
        if (u.dangBiKhoaTam) return <StatusBadge mau="vang">Tạm khoá</StatusBadge>;
        if (u.trangThai === "Hoạt động") return <StatusBadge mau="xanh">Hoạt động</StatusBadge>;
        return <StatusBadge mau="do">{u.trangThai}</StatusBadge>;
      },
    },
    {
      tieuDe: "Thao tác",
      canPhai: true,
      o: (u) => (
        <div className="flex justify-end gap-1.5">
          <Button type="button" onClick={() => moSua(u)} className="px-2.5 py-1 text-xs">
            Sửa
          </Button>
          {(u.trangThai !== "Hoạt động" || u.dangBiKhoaTam) && (
            <Button type="button" onClick={() => void moKhoa(u)} className="px-2.5 py-1 text-xs">
              Mở khoá
            </Button>
          )}
          <Button type="button" onClick={() => setXacNhanReset(u)} className="px-2.5 py-1 text-xs">
            Đặt lại MK
          </Button>
        </div>
      ),
    },
  ];

  const cotTruyCap: Cot<NhatKyTruyCap>[] = [
    { tieuDe: "Thời điểm", o: (r) => <span className="tabular-nums">{r.thoiDiem}</span> },
    { tieuDe: "Tài khoản", o: (r) => r.tenDangNhap ?? "—" },
    { tieuDe: "Hành động", o: (r) => r.hanhDong },
    { tieuDe: "Máy trạm", o: (r) => <span className="font-mono text-xs">{r.mayTram}</span> },
    { tieuDe: "Kết quả", o: (r) => <StatusBadge mau={r.ketQua === "Thành công" ? "xanh" : "do"}>{r.ketQua}</StatusBadge> },
  ];

  const cotThayDoi: Cot<NhatKyThayDoi>[] = [
    { tieuDe: "Thời điểm", o: (r) => <span className="tabular-nums">{r.thoiDiem}</span> },
    { tieuDe: "Người thực hiện", o: (r) => r.tenDangNhap ?? "—" },
    { tieuDe: "Đối tượng", o: (r) => `${r.tenBang} (${r.khoaBanGhi})` },
    { tieuDe: "Trường thay đổi", o: (r) => r.tenTruong },
    { tieuDe: "Nội dung mới", o: (r) => <span className="max-w-xs truncate block">{r.giaTriMoi ?? "—"}</span> },
    { tieuDe: "Căn cứ", o: (r) => r.canCu ?? "—" },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["tai-khoan", "Tài khoản"],
                ["truy-cap", "Nhật ký truy cập"],
                ["thay-doi", "Nhật ký thay đổi"],
              ] as const
            ).map(([k, nhan]) => (
              <Button key={k} type="button" bien={muc === k ? "chinh" : "phu"} onClick={() => { setMuc(k); setQ(""); }}>
                {nhan}
              </Button>
            ))}
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm kiếm..."
              className="w-56 rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {muc === "tai-khoan" && (
            <Button type="button" bien="chinh" onClick={moTaoMoi}>
              Tạo tài khoản
            </Button>
          )}
        </div>
      </Card>

      {loi && <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{loi}</div>}
      {thongBao && <div role="status" className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">{thongBao}</div>}

      {muc === "tai-khoan" && (
        <Card tieuDe={`Danh sách tài khoản (${dsND.length})`}>
          <DataTable cot={cotND} dong={dsND} khoa={(u) => u.maND} />
        </Card>
      )}

      {muc === "truy-cap" && (
        <Card tieuDe="Nhật ký truy cập gần nhất">
          <DataTable cot={cotTruyCap} dong={dsTruyCap} khoa={(r) => String(r.maNK)} />
        </Card>
      )}

      {muc === "thay-doi" && (
        <Card
          tieuDe="Nhật ký thay đổi dữ liệu"
          phai={
            chuoi && (
              <StatusBadge mau={chuoi.hopLe ? "xanh" : "do"}>
                {chuoi.hopLe ? `Chuỗi băm hợp lệ (${chuoi.tong} dòng)` : `Phát hiện ${chuoi.dongLoi.length} dòng lệch chuỗi băm`}
              </StatusBadge>
            )
          }
        >
          <DataTable cot={cotThayDoi} dong={dsThayDoi} khoa={(r) => String(r.maTD)} />
        </Card>
      )}

      <Dialog
        mo={moForm}
        tieuDe={suaMaND ? `Sửa tài khoản ${form.tenDangNhap}` : "Tạo tài khoản mới"}
        onDong={() => setMoForm(false)}
        chan={
          <>
            <Button type="button" onClick={() => setMoForm(false)}>Huỷ</Button>
            <Button type="submit" form="form-tai-khoan" bien="chinh">Lưu</Button>
          </>
        }
      >
        <form id="form-tai-khoan" onSubmit={(e) => void luuTaiKhoan(e)} className="space-y-3">
          {!suaMaND && (
            <>
              <O nhan="Tên đăng nhập">
                <input value={form.tenDangNhap ?? ""} onChange={(e) => setForm((p) => ({ ...p, tenDangNhap: e.target.value }))} className={kieuInput} required />
              </O>
              <O nhan="Mật khẩu ban đầu (để trống để tự sinh)">
                <input type="text" value={form.matKhau ?? ""} onChange={(e) => setForm((p) => ({ ...p, matKhau: e.target.value }))} className={kieuInput} placeholder="Tối thiểu 8 ký tự" />
              </O>
              <O nhan="Gắn cán bộ (nếu có)">
                <select value={form.maCB ?? ""} onChange={(e) => setForm((p) => ({ ...p, maCB: e.target.value }))} className={kieuInput}>
                  <option value="">-- Không gắn --</option>
                  {tc.canBo.map((c) => <option key={c.ma} value={c.ma}>{c.hoTen} ({c.chucVu})</option>)}
                </select>
              </O>
            </>
          )}
          <O nhan="Nhóm quyền">
            <select value={form.maVT ?? "VT03"} onChange={(e) => setForm((p) => ({ ...p, maVT: e.target.value }))} className={kieuInput}>
              {tc.vaiTro.map((v) => <option key={v.ma} value={v.ma}>{v.ten}</option>)}
            </select>
          </O>
          <O nhan="Hồ sơ quyền">
            <select value={form.hoSo ?? "MacDinh"} onChange={(e) => setForm((p) => ({ ...p, hoSo: e.target.value }))} className={kieuInput}>
              {tc.hoSo.map((h) => <option key={h} value={h}>{TEN_HO_SO[h] || "Mặc định"}</option>)}
            </select>
          </O>
          <O nhan="Phạm vi đơn vị">
            <select value={form.maDVPhamVi ?? ""} onChange={(e) => setForm((p) => ({ ...p, maDVPhamVi: e.target.value }))} className={kieuInput}>
              <option value="">Toàn tiểu đoàn</option>
              {tc.donVi.map((d) => <option key={d.ma} value={d.ma}>{d.ten}</option>)}
            </select>
          </O>
          {suaMaND && (
            <O nhan="Trạng thái tài khoản">
              <select value={form.trangThai ?? "Hoạt động"} onChange={(e) => setForm((p) => ({ ...p, trangThai: e.target.value }))} className={kieuInput}>
                <option value="Hoạt động">Hoạt động</option>
                <option value="Khoá">Khoá</option>
                <option value="Ngừng">Ngừng</option>
              </select>
            </O>
          )}
        </form>
      </Dialog>

      <ConfirmDialog
        mo={!!xacNhanReset}
        tieuDe="Đặt lại mật khẩu"
        noiDung={`Đặt lại mật khẩu mới cho tài khoản ${xacNhanReset?.tenDangNhap}? Mọi phiên đăng nhập cũ của tài khoản này sẽ bị cắt ngay.`}
        nhanXacNhan="Đặt lại mật khẩu"
        onDong={() => setXacNhanReset(null)}
        onXacNhan={() => void datLaiMK()}
      />

      <Dialog
        mo={!!matKhauHienMotLan}
        tieuDe="Mật khẩu mới (chỉ hiển thị một lần)"
        onDong={() => setMatKhauHienMotLan(null)}
        chan={<Button type="button" bien="chinh" onClick={() => setMatKhauHienMotLan(null)}>Đã ghi lại</Button>}
      >
        <div className="space-y-2 text-sm text-slate-700">
          <p>Tài khoản: <b>{matKhauHienMotLan?.tenDangNhap}</b></p>
          <p className="rounded-md bg-slate-100 p-3 text-center font-mono text-lg font-semibold text-slate-900 select-all">
            {matKhauHienMotLan?.matKhauMoi}
          </p>
          <p className="text-xs text-slate-600">Hãy trao trực tiếp mật khẩu này cho người dùng và yêu cầu đổi sau khi đăng nhập.</p>
        </div>
      </Dialog>
    </div>
  );
}
