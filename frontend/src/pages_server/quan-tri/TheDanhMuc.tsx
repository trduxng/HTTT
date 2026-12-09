/** Thẻ 1 của MC-0 Quản trị: Danh mục dùng chung (8 loại). */
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { api, LoiApi } from "../../shared/api";
import { RoleGate, useAuth } from "../../shared/auth";
import { Button, Card, DataTable, Dialog, O, StatusBadge, kieuInput, type Cot } from "../../shared/ui";

type LoaiDM = "hoc-vien" | "don-vi" | "can-bo" | "dong-tac" | "loi-dong-tac" | "xep-loai" | "ban-cham" | "bai-kiem-tra";

const DS_LOAI: Array<{ ma: LoaiDM; ten: string; khoa: string }> = [
  { ma: "hoc-vien", ten: "Học viên", khoa: "maHV" },
  { ma: "don-vi", ten: "Đơn vị", khoa: "maDV" },
  { ma: "can-bo", ten: "Cán bộ", khoa: "maCB" },
  { ma: "dong-tac", ten: "Động tác", khoa: "maDT" },
  { ma: "loi-dong-tac", ten: "Lỗi động tác", khoa: "maLoi" },
  { ma: "xep-loai", ten: "Xếp loại", khoa: "maXL" },
  { ma: "ban-cham", ten: "Bàn chấm", khoa: "maBan" },
  { ma: "bai-kiem-tra", ten: "Bãi kiểm tra", khoa: "maBai" },
];

type ThamChieu = {
  dmNganh: Array<{ ma: string; ten: string }>;
  dmCapBac: Array<{ ma: string; ten: string }>;
  donVi: Array<{ ma: string; ten: string; capDV: string; maDVCapTren: string | null }>;
  baiKiemTra: Array<{ ma: string; ten: string }>;
  dongTac: Array<{ ma: string; ten: string }>;
};

type Dong = Record<string, unknown>;

export function TheDanhMuc() {
  const { co } = useAuth();
  const duocSua = co("DANHMUC.SUA");

  const [loai, setLoai] = useState<LoaiDM>("hoc-vien");
  const [tuKhoa, setTuKhoa] = useState("");
  const [locDaiDoi, setLocDaiDoi] = useState("");
  const [locLop, setLocLop] = useState("");
  const [dong, setDong] = useState<Dong[]>([]);
  const [tc, setTc] = useState<ThamChieu>({ dmNganh: [], dmCapBac: [], donVi: [], baiKiemTra: [], dongTac: [] });
  const [dangTai, setDangTai] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

  const [moDialog, setMoDialog] = useState(false);
  const [dangSuaMa, setDangSuaMa] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [dangLuu, setDangLuu] = useState(false);

  useEffect(() => {
    void api<ThamChieu>("/danh-muc/tham-chieu")
      .then(setTc)
      .catch(() => undefined);
  }, []);

  const taiDuLieu = useCallback(async () => {
    setDangTai(true);
    setLoi(null);
    try {
      const params = new URLSearchParams();
      if (tuKhoa.trim()) params.set("q", tuKhoa.trim());
      if (loai === "hoc-vien") {
        if (locLop) params.set("maDV", locLop);
        else if (locDaiDoi) params.set("maDV", locDaiDoi);
      }
      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await api<{ danhSach: Dong[] }>(`/danh-muc/${loai}${qs}`);
      setDong(res.danhSach);
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không tải được danh mục");
    } finally {
      setDangTai(false);
    }
  }, [loai, tuKhoa, locDaiDoi, locLop]);

  const dsDaiDoi = tc.donVi.filter((d) => d.capDV === "Đại đội");
  const dsLop = tc.donVi.filter(
    (d) => d.capDV === "Lớp" && (!locDaiDoi || d.maDVCapTren === locDaiDoi),
  );

  useEffect(() => {
    void taiDuLieu();
  }, [taiDuLieu]);

  const khoaHienTai = DS_LOAI.find((x) => x.ma === loai)!.khoa;

  const moThem = () => {
    setDangSuaMa(null);
    setLoi(null);
    setForm({
      gioiTinh: "Nam",
      capDV: "Lớp",
      trangThai: "Trực tuyến",
      diemToiDa: "10",
      soBanChuKhao: "2",
      maCapBac: tc.dmCapBac[0]?.ma ?? "",
      maNganh: tc.dmNganh[0]?.ma ?? "",
      maDV: tc.donVi[0]?.ma ?? "",
      maBai: tc.baiKiemTra[0]?.ma ?? "",
      maDT: tc.dongTac[0]?.ma ?? "",
      khoaHoc: "K26",
    });
    setMoDialog(true);
  };

  const moSua = (r: Dong) => {
    const ma = String(r[khoaHienTai] ?? "");
    setDangSuaMa(ma);
    setLoi(null);
    const f: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) f[k] = v == null ? "" : String(v);
    setForm(f);
    setMoDialog(true);
  };

  const dat = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const luu = async (e: FormEvent) => {
    e.preventDefault();
    setDangLuu(true);
    setLoi(null);
    setThongBao(null);
    try {
      if (dangSuaMa) {
        await api(`/danh-muc/${loai}/${encodeURIComponent(dangSuaMa)}`, { method: "PUT", body: form });
        setThongBao("Đã cập nhật bản ghi danh mục");
      } else {
        await api(`/danh-muc/${loai}`, { method: "POST", body: form });
        setThongBao("Đã thêm bản ghi danh mục mới");
      }
      setMoDialog(false);
      await taiDuLieu();
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không lưu được bản ghi danh mục");
    } finally {
      setDangLuu(false);
    }
  };

  const cot = ((): Cot<Dong>[] => {
    const nutSua: Cot<Dong> = {
      tieuDe: "Thao tác",
      canPhai: true,
      o: (r) =>
        duocSua ? (
          <Button type="button" onClick={() => moSua(r)} className="px-2.5 py-1 text-xs">
            Sửa
          </Button>
        ) : null,
    };
    switch (loai) {
      case "hoc-vien":
        return [
          { tieuDe: "Mã HV", o: (r) => <span className="font-medium">{String(r.maHV)}</span> },
          { tieuDe: "Họ và tên", o: (r) => String(r.hoTen) },
          { tieuDe: "Ngày sinh", o: (r) => <span className="tabular-nums">{String(r.ngaySinh)}</span> },
          { tieuDe: "Giới tính", o: (r) => String(r.gioiTinh) },
          { tieuDe: "Cấp bậc", o: (r) => String(r.tenCapBac) },
          { tieuDe: "Đơn vị", o: (r) => String(r.tenDV) },
          { tieuDe: "Mã giả danh", o: (r) => <span className="font-mono text-xs text-slate-600">{String(r.maGiaDanh)}</span> },
          nutSua,
        ];
      case "don-vi":
        return [
          { tieuDe: "Mã đơn vị", o: (r) => <span className="font-medium">{String(r.maDV)}</span> },
          { tieuDe: "Tên đơn vị", o: (r) => String(r.tenDV) },
          { tieuDe: "Cấp đơn vị", o: (r) => String(r.capDV) },
          { tieuDe: "Đơn vị cấp trên", o: (r) => String(r.tenDVCapTren ?? "—") },
          nutSua,
        ];
      case "can-bo":
        return [
          { tieuDe: "Mã cán bộ", o: (r) => <span className="font-medium">{String(r.maCB)}</span> },
          { tieuDe: "Họ và tên", o: (r) => String(r.hoTen) },
          { tieuDe: "Cấp bậc", o: (r) => String(r.tenCapBac) },
          { tieuDe: "Chức vụ", o: (r) => String(r.chucVu) },
          { tieuDe: "Đơn vị", o: (r) => String(r.tenDV) },
          nutSua,
        ];
      case "dong-tac":
        return [
          { tieuDe: "Đề", o: (r) => <span className="font-mono text-xs">{String(r.maDe ?? "DE01")}</span> },
          { tieuDe: "TT", o: (r) => String(r.thuTu), canPhai: true },
          { tieuDe: "Mã", o: (r) => <span className="font-medium">{String(r.maDT)}</span> },
          { tieuDe: "Phần", o: (r) => String(r.phan ?? "") },
          { tieuDe: "Mục chấm", o: (r) => String(r.tenDT) },
          { tieuDe: "Điểm tối đa", o: (r) => String(r.diemToiDa), canPhai: true },
          nutSua,
        ];
      case "loi-dong-tac":
        return [
          { tieuDe: "Mã lỗi", o: (r) => <span className="font-medium">{String(r.maLoi)}</span> },
          { tieuDe: "Động tác", o: (r) => String(r.tenDT) },
          { tieuDe: "Tên lỗi", o: (r) => String(r.tenLoi) },
          { tieuDe: "Mô tả", o: (r) => String(r.moTa) },
          nutSua,
        ];
      case "xep-loai":
        return [
          { tieuDe: "Mã", o: (r) => <span className="font-medium">{String(r.maXL)}</span> },
          { tieuDe: "Tên xếp loại", o: (r) => String(r.tenXL) },
          { tieuDe: "Điểm từ", o: (r) => String(r.diemTu), canPhai: true },
          { tieuDe: "Điểm đến", o: (r) => String(r.diemDen), canPhai: true },
          nutSua,
        ];
      case "ban-cham":
        return [
          { tieuDe: "Mã bàn", o: (r) => <span className="font-medium">{String(r.maBan)}</span> },
          { tieuDe: "Bãi kiểm tra", o: (r) => `${String(r.tenBai)} (${String(r.diaDiem)})` },
          {
            tieuDe: "Trạng thái",
            o: (r) => {
              const tt = String(r.trangThai);
              return <StatusBadge mau={tt === "Trực tuyến" ? "xanh" : tt === "Ngoại tuyến" ? "xam" : "do"}>{tt}</StatusBadge>;
            },
          },
          { tieuDe: "Lần đồng bộ cuối", o: (r) => String(r.lanDongBoCuoi ?? "Chưa đồng bộ") },
          nutSua,
        ];
      case "bai-kiem-tra":
        return [
          { tieuDe: "Mã bãi", o: (r) => <span className="font-medium">{String(r.maBai)}</span> },
          { tieuDe: "Tên bãi", o: (r) => String(r.tenBai) },
          { tieuDe: "Địa điểm", o: (r) => String(r.diaDiem) },
          { tieuDe: "Số bàn chủ khảo", o: (r) => String(r.soBanChuKhao), canPhai: true },
          nutSua,
        ];
    }
  })();

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Chọn loại danh mục"
              value={loai}
              onChange={(e) => {
                setLoai(e.target.value as LoaiDM);
                setTuKhoa("");
                setLocDaiDoi("");
                setLocLop("");
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
            >
              {DS_LOAI.map((x) => (
                <option key={x.ma} value={x.ma}>
                  Danh mục: {x.ten}
                </option>
              ))}
            </select>

            <input
              value={tuKhoa}
              onChange={(e) => setTuKhoa(e.target.value)}
              placeholder="Tìm theo mã hoặc tên..."
              className="w-56 rounded-md border border-slate-300 px-3 py-2 text-sm"
            />

            {loai === "hoc-vien" && (
              <>
                <select
                  aria-label="Lọc theo đại đội"
                  value={locDaiDoi}
                  onChange={(e) => {
                    setLocDaiDoi(e.target.value);
                    setLocLop("");
                  }}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Tất cả đại đội</option>
                  {dsDaiDoi.map((d) => (
                    <option key={d.ma} value={d.ma}>
                      {d.ten}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Lọc theo lớp"
                  value={locLop}
                  onChange={(e) => setLocLop(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Tất cả lớp</option>
                  {dsLop.map((d) => (
                    <option key={d.ma} value={d.ma}>
                      {d.ten}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <RoleGate quyen="DANHMUC.SUA">
            <Button type="button" bien="chinh" onClick={moThem}>
              Thêm mới
            </Button>
          </RoleGate>
        </div>
      </Card>

      {loi && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {loi}
        </div>
      )}
      {thongBao && (
        <div role="status" className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
          {thongBao}
        </div>
      )}

      <Card tieuDe={`${DS_LOAI.find((x) => x.ma === loai)?.ten} (${dong.length})`}>
        {dangTai ? (
          <p className="py-4 text-sm text-slate-600">Đang tải dữ liệu...</p>
        ) : (
          <DataTable cot={cot} dong={dong} khoa={(r) => String(r[khoaHienTai])} />
        )}
      </Card>

      <Dialog
        mo={moDialog}
        tieuDe={`${dangSuaMa ? "Sửa" : "Thêm"} ${DS_LOAI.find((x) => x.ma === loai)?.ten.toLowerCase()}`}
        onDong={() => setMoDialog(false)}
        chan={
          <>
            <Button type="button" onClick={() => setMoDialog(false)}>
              Huỷ
            </Button>
            <Button type="submit" form="form-danh-muc" bien="chinh" disabled={dangLuu}>
              {dangLuu ? "Đang lưu..." : "Lưu"}
            </Button>
          </>
        }
      >
        <form id="form-danh-muc" onSubmit={(e) => void luu(e)} className="space-y-3">
          {loai === "hoc-vien" && (
            <>
              <O nhan="Mã học viên">
                <input value={form.maHV ?? ""} onChange={(e) => dat("maHV", e.target.value)} disabled={!!dangSuaMa} className={`${kieuInput} disabled:bg-slate-100`} required />
              </O>
              <div className="grid grid-cols-2 gap-3">
                <O nhan="Họ đệm">
                  <input value={form.hoDem ?? ""} onChange={(e) => dat("hoDem", e.target.value)} className={kieuInput} required />
                </O>
                <O nhan="Tên">
                  <input value={form.ten ?? ""} onChange={(e) => dat("ten", e.target.value)} className={kieuInput} required />
                </O>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <O nhan="Ngày sinh">
                  <input type="date" value={form.ngaySinh?.startsWith("/**/") ? "" : (form.ngaySinh ?? "")} onChange={(e) => dat("ngaySinh", e.target.value)} className={kieuInput} required={!dangSuaMa} />
                </O>
                <O nhan="Giới tính">
                  <select value={form.gioiTinh ?? "Nam"} onChange={(e) => dat("gioiTinh", e.target.value)} className={kieuInput}>
                    <option value="Nam">Nam</option>
                    <option value="Nữ">Nữ</option>
                  </select>
                </O>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <O nhan="Cấp bậc">
                  <select value={form.maCapBac ?? ""} onChange={(e) => dat("maCapBac", e.target.value)} className={kieuInput}>
                    {tc.dmCapBac.map((x) => <option key={x.ma} value={x.ma}>{x.ten}</option>)}
                  </select>
                </O>
                <O nhan="Ngành học">
                  <select value={form.maNganh ?? ""} onChange={(e) => dat("maNganh", e.target.value)} className={kieuInput}>
                    {tc.dmNganh.map((x) => <option key={x.ma} value={x.ma}>{x.ten}</option>)}
                  </select>
                </O>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <O nhan="Đơn vị">
                  <select value={form.maDV ?? ""} onChange={(e) => dat("maDV", e.target.value)} className={kieuInput}>
                    {tc.donVi.map((x) => <option key={x.ma} value={x.ma}>{x.ten}</option>)}
                  </select>
                </O>
                <O nhan="Khoá học">
                  <input value={form.khoaHoc ?? ""} onChange={(e) => dat("khoaHoc", e.target.value)} className={kieuInput} required />
                </O>
              </div>
            </>
          )}

          {loai === "don-vi" && (
            <>
              <O nhan="Mã đơn vị">
                <input value={form.maDV ?? ""} onChange={(e) => dat("maDV", e.target.value)} disabled={!!dangSuaMa} className={`${kieuInput} disabled:bg-slate-100`} required />
              </O>
              <O nhan="Tên đơn vị">
                <input value={form.tenDV ?? ""} onChange={(e) => dat("tenDV", e.target.value)} className={kieuInput} required />
              </O>
              <O nhan="Cấp đơn vị">
                <select value={form.capDV ?? "Lớp"} onChange={(e) => dat("capDV", e.target.value)} className={kieuInput}>
                  <option value="Tiểu đoàn">Tiểu đoàn</option>
                  <option value="Đại đội">Đại đội</option>
                  <option value="Lớp">Lớp</option>
                </select>
              </O>
              <O nhan="Đơn vị cấp trên">
                <select value={form.maDVCapTren ?? ""} onChange={(e) => dat("maDVCapTren", e.target.value)} className={kieuInput}>
                  <option value="">Không có</option>
                  {tc.donVi.map((x) => <option key={x.ma} value={x.ma}>{x.ten}</option>)}
                </select>
              </O>
            </>
          )}

          {loai === "can-bo" && (
            <>
              <O nhan="Mã cán bộ">
                <input value={form.maCB ?? ""} onChange={(e) => dat("maCB", e.target.value)} disabled={!!dangSuaMa} className={`${kieuInput} disabled:bg-slate-100`} required />
              </O>
              <div className="grid grid-cols-2 gap-3">
                <O nhan="Họ đệm">
                  <input value={form.hoDem ?? ""} onChange={(e) => dat("hoDem", e.target.value)} className={kieuInput} required />
                </O>
                <O nhan="Tên">
                  <input value={form.ten ?? ""} onChange={(e) => dat("ten", e.target.value)} className={kieuInput} required />
                </O>
              </div>
              <O nhan="Cấp bậc">
                <select value={form.maCapBac ?? ""} onChange={(e) => dat("maCapBac", e.target.value)} className={kieuInput}>
                  {tc.dmCapBac.map((x) => <option key={x.ma} value={x.ma}>{x.ten}</option>)}
                </select>
              </O>
              <O nhan="Chức vụ">
                <input value={form.chucVu ?? ""} onChange={(e) => dat("chucVu", e.target.value)} className={kieuInput} required />
              </O>
              <O nhan="Đơn vị">
                <select value={form.maDV ?? ""} onChange={(e) => dat("maDV", e.target.value)} className={kieuInput}>
                  {tc.donVi.map((x) => <option key={x.ma} value={x.ma}>{x.ten}</option>)}
                </select>
              </O>
            </>
          )}

          {loai === "dong-tac" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <O nhan="Mã mục chấm">
                  <input value={form.maDT ?? ""} onChange={(e) => dat("maDT", e.target.value)} disabled={!!dangSuaMa} className={`${kieuInput} disabled:bg-slate-100`} required />
                </O>
                <O nhan="Thứ tự (1–10)">
                  <input type="number" min={1} max={10} value={form.thuTu ?? ""} onChange={(e) => dat("thuTu", e.target.value)} className={kieuInput} required />
                </O>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <O nhan="Mã đề">
                  <input value={form.maDe ?? "DE01"} onChange={(e) => dat("maDe", e.target.value)} className={kieuInput} />
                </O>
                <O nhan="Phần">
                  <input value={form.phan ?? "Lý thuyết"} onChange={(e) => dat("phan", e.target.value)} className={kieuInput} />
                </O>
              </div>
              <O nhan="Tên mục chấm / động tác">
                <input value={form.tenDT ?? ""} onChange={(e) => dat("tenDT", e.target.value)} className={kieuInput} required />
              </O>
              <O nhan="Khẩu lệnh / nội dung ngắn">
                <input value={form.khauLenh ?? ""} onChange={(e) => dat("khauLenh", e.target.value)} className={kieuInput} required />
              </O>
              <O nhan="Yêu cầu kỹ thuật / đáp án">
                <input value={form.yeuCauKyThuat ?? ""} onChange={(e) => dat("yeuCauKyThuat", e.target.value)} className={kieuInput} required />
              </O>
              <O nhan="Điểm tối đa">
                <input type="number" step="0.25" min={0.25} max={10} value={form.diemToiDa ?? "1"} onChange={(e) => dat("diemToiDa", e.target.value)} className={kieuInput} required />
              </O>
            </>
          )}

          {loai === "loi-dong-tac" && (
            <>
              <O nhan="Mã lỗi">
                <input value={form.maLoi ?? ""} onChange={(e) => dat("maLoi", e.target.value)} disabled={!!dangSuaMa} className={`${kieuInput} disabled:bg-slate-100`} required />
              </O>
              <O nhan="Động tác">
                <select value={form.maDT ?? ""} onChange={(e) => dat("maDT", e.target.value)} className={kieuInput}>
                  {tc.dongTac.map((x) => <option key={x.ma} value={x.ma}>{x.ten}</option>)}
                </select>
              </O>
              <O nhan="Tên lỗi">
                <input value={form.tenLoi ?? ""} onChange={(e) => dat("tenLoi", e.target.value)} className={kieuInput} required />
              </O>
              <O nhan="Mô tả">
                <input value={form.moTa ?? ""} onChange={(e) => dat("moTa", e.target.value)} className={kieuInput} required />
              </O>
            </>
          )}

          {loai === "xep-loai" && (
            <>
              <O nhan="Mã xếp loại">
                <input value={form.maXL ?? ""} onChange={(e) => dat("maXL", e.target.value)} disabled={!!dangSuaMa} className={`${kieuInput} disabled:bg-slate-100`} required />
              </O>
              <O nhan="Tên xếp loại">
                <input value={form.tenXL ?? ""} onChange={(e) => dat("tenXL", e.target.value)} className={kieuInput} required />
              </O>
              <div className="grid grid-cols-2 gap-3">
                <O nhan="Điểm từ">
                  <input type="number" step="0.1" value={form.diemTu ?? ""} onChange={(e) => dat("diemTu", e.target.value)} className={kieuInput} required />
                </O>
                <O nhan="Điểm đến">
                  <input type="number" step="0.1" value={form.diemDen ?? ""} onChange={(e) => dat("diemDen", e.target.value)} className={kieuInput} required />
                </O>
              </div>
            </>
          )}

          {loai === "ban-cham" && (
            <>
              <O nhan="Mã bàn">
                <input value={form.maBan ?? ""} onChange={(e) => dat("maBan", e.target.value)} disabled={!!dangSuaMa} className={`${kieuInput} disabled:bg-slate-100`} required />
              </O>
              <O nhan="Bãi kiểm tra">
                <select value={form.maBai ?? ""} onChange={(e) => dat("maBai", e.target.value)} className={kieuInput}>
                  {tc.baiKiemTra.map((x) => <option key={x.ma} value={x.ma}>{x.ten}</option>)}
                </select>
              </O>
              <O nhan="Trạng thái">
                <select value={form.trangThai ?? "Trực tuyến"} onChange={(e) => dat("trangThai", e.target.value)} className={kieuInput}>
                  <option value="Trực tuyến">Trực tuyến</option>
                  <option value="Ngoại tuyến">Ngoại tuyến</option>
                  <option value="Mất kết nối">Mất kết nối</option>
                  <option value="Hỏng">Hỏng</option>
                </select>
              </O>
            </>
          )}

          {loai === "bai-kiem-tra" && (
            <>
              <O nhan="Mã bãi">
                <input value={form.maBai ?? ""} onChange={(e) => dat("maBai", e.target.value)} disabled={!!dangSuaMa} className={`${kieuInput} disabled:bg-slate-100`} required />
              </O>
              <O nhan="Tên bãi">
                <input value={form.tenBai ?? ""} onChange={(e) => dat("tenBai", e.target.value)} className={kieuInput} required />
              </O>
              <O nhan="Địa điểm">
                <input value={form.diaDiem ?? ""} onChange={(e) => dat("diaDiem", e.target.value)} className={kieuInput} required />
              </O>
              <O nhan="Số bàn chủ khảo">
                <input type="number" min={1} value={form.soBanChuKhao ?? "2"} onChange={(e) => dat("soBanChuKhao", e.target.value)} className={kieuInput} required />
              </O>
            </>
          )}
        </form>
      </Dialog>
    </div>
  );
}
