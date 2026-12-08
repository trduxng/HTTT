/**
 * MC-4 Kết quả đợt: thanh lọc (đợt, đơn vị, tìm), dải trạng thái, bảng 7 điểm + ĐTB + xếp loại, ngăn phiếu gốc.
 * Mỗi lúc một nút chính: Tính ĐTB & xếp loại → Duyệt kết quả → In MB03. Chỉ huy, Ban Giám đốc chỉ có In.
 */
import { useCallback, useEffect, useState } from "react";

import { api, LoiApi } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import { Button, Card, ConfirmDialog, DataTable, EmptyState, PageHeader, StatusBadge, kieuInput, type MauTrangThai } from "../../shared/ui";

type TomTat = {
  dot: { soKH: string; tuNgay: string; denNgay: string; dangDienRa: boolean };
  dsDot: Array<{ soKH: string; nhan: string }>;
  dongTac: Array<{ maDT: string; thuTu: number; tenDT: string }>;
  donVi: Array<{ maDV: string; tenDV: string; capDV: string }>;
  tomTat: { quanSo: number; duKiemTra: number; daDongBo: number; chuaCham: number; xungDot: number; choDongBo: number; soKetQua: number; choDuyet: number; daDuyet: number };
  buoc: "tinh" | "duyet" | "in";
  lyDoKhongTinh: string | null;
};
type Dong = {
  soKH: string; maHV: string; hoTen: string; maDV: string; diemTB: number; maXL: string; xepLoai: string;
  phaiKTLai: string; trangThaiDuyet: string; diem: Array<number | null>;
};
type Phieu = {
  soPhieu: string; lanKT: number; maBan: string | null; ngayCham: string; trangThai: string; thoiDiemXacNhan: string | null;
  giamKhao: string | null; toTruong: string | null; bai: string | null; maMC: string | null;
  dongTac: Array<{ thuTu: number; tenDT: string; diemToiDa: number; diem: number | null; loi: string | null }>;
};
type PhieuGoc = { hocVien: { maHV: string; hoTen: string; maDV: string }; phieu: Phieu[]; coApiAnh: boolean };

const MAU_XL: Record<string, MauTrangThai> = { XL01: "xanh", XL02: "lam", XL03: "xam", XL04: "do" };
const so2 = (x: number | null | undefined) => (typeof x === "number" ? x.toFixed(2).replace(".", ",") : "–");
const so1 = (x: number | null | undefined) => (typeof x === "number" ? String(x).replace(".", ",") : "–");
const ngay = (s: string | null) => (s ? s.slice(0, 10).split("-").reverse().join("/") + (s.length > 10 ? ` ${s.slice(11, 16)}` : "") : "–");

function NganPhieu({ soKH, maHV, onDong }: { soKH: string; maHV: string; onDong: () => void }) {
  const [pg, setPg] = useState<PhieuGoc | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  useEffect(() => {
    setPg(null);
    api<PhieuGoc>(`/ket-qua/${encodeURIComponent(soKH)}/${encodeURIComponent(maHV)}/phieu`).then(setPg).catch((e: Error) => setLoi(e.message));
  }, [soKH, maHV]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onDong();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onDong]);
  return (
    <aside role="dialog" aria-label="Phiếu chấm gốc" className="fixed inset-y-0 right-0 z-30 w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white shadow-xl">
      <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
        <h2 className="text-lg font-semibold">{pg ? `${pg.hocVien.maHV} · ${pg.hocVien.hoTen}` : "Phiếu chấm gốc"}</h2>
        <Button onClick={onDong} aria-label="Đóng">Đóng</Button>
      </div>
      <div className="space-y-4 p-5">
        {loi && <p className="text-sm text-red-700">{loi}</p>}
        {!pg && !loi && <p className="text-sm text-slate-600">Đang tải...</p>}
        {pg?.phieu.length === 0 && <p className="text-sm text-slate-600">Học viên chưa có phiếu trong đợt này.</p>}
        {pg?.phieu.map((p) => (
          <section key={p.soPhieu} className="rounded-md border border-slate-200 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
              <b>{p.soPhieu}</b>
              <StatusBadge mau={p.trangThai === "Đã xác nhận" ? "xanh" : p.trangThai === "Xung đột" ? "do" : "vang"}>{p.trangThai}</StatusBadge>
              <span className="text-slate-600">Lần {p.lanKT}</span>
            </div>
            <dl className="mb-2 grid grid-cols-[7rem_1fr] gap-y-0.5 text-sm">
              <dt className="text-slate-600">Bàn, bãi</dt><dd>{p.maBan ?? "–"} · {p.bai ?? "–"}</dd>
              <dt className="text-slate-600">Giám khảo</dt><dd>{p.giamKhao ?? "–"}</dd>
              <dt className="text-slate-600">Tổ trưởng</dt><dd>{p.toTruong ?? "–"}</dd>
              <dt className="text-slate-600">Xác nhận lúc</dt><dd className="tabular-nums">{ngay(p.thoiDiemXacNhan)}</dd>
            </dl>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-200 text-left text-slate-600"><th className="py-1 font-medium">Động tác</th><th className="py-1 text-right font-medium">Điểm</th><th className="py-1 pl-3 font-medium">Lỗi chính</th></tr></thead>
              <tbody>
                {p.dongTac.map((d) => (
                  <tr key={d.thuTu} className="border-b border-slate-100">
                    <td className="py-1">{d.thuTu}. {d.tenDT}</td>
                    <td className="py-1 text-right tabular-nums">{so1(d.diem)}</td>
                    <td className="py-1 pl-3 text-slate-700">{d.loi ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!pg.coApiAnh && <p className="mt-2 text-xs text-slate-600">Ảnh phiếu giấy hiện ở đây khi chức năng xem minh chứng hoàn tất.</p>}
          </section>
        ))}
      </div>
    </aside>
  );
}

export default function KetQua() {
  const { co } = useAuth();
  const [soKH, setSoKH] = useState("");
  const [maDV, setMaDV] = useState("");
  const [q, setQ] = useState("");
  const [tt, setTt] = useState<TomTat | null>(null);
  const [ds, setDs] = useState<Dong[]>([]);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<{ loai: "ok" | "loi"; nd: string } | null>(null);
  const [hoiDuyet, setHoiDuyet] = useState(false);
  const [dangChay, setDangChay] = useState(false);
  const [chon, setChon] = useState<string | null>(null);

  const tai = useCallback(() => {
    api<TomTat>(`/ket-qua/tom-tat${soKH ? `?soKH=${encodeURIComponent(soKH)}` : ""}`)
      .then((d) => {
        setTt(d);
        setLoi(null);
        const p = new URLSearchParams({ soKH: d.dot.soKH });
        if (maDV) p.set("maDV", maDV);
        if (q.trim()) p.set("q", q.trim());
        return api<Dong[]>(`/ket-qua?${p}`).then(setDs);
      })
      .catch((e: Error) => setLoi(e.message));
  }, [soKH, maDV, q]);
  useEffect(() => {
    const id = setTimeout(tai, 200);
    return () => clearTimeout(id);
  }, [tai]);

  const chay = async (duongDan: string, xong: (r: Record<string, unknown>) => string) => {
    if (!tt) return;
    setDangChay(true);
    setThongBao(null);
    try {
      const r = await api<Record<string, unknown>>(duongDan, { body: { soKH: tt.dot.soKH } });
      setThongBao({ loai: "ok", nd: xong(r) });
      tai();
    } catch (e) {
      setThongBao({ loai: "loi", nd: e instanceof LoiApi ? e.message : String(e) });
    } finally {
      setDangChay(false);
    }
  };

  if (loi) return <EmptyState tieuDe="Không tải được kết quả" moTa={loi} />;
  if (!tt) return <p className="text-slate-600">Đang tải...</p>;
  const s = tt.tomTat;
  const lienKetIn = `/api/ket-qua/${encodeURIComponent(tt.dot.soKH)}/in${maDV ? `?maDV=${encodeURIComponent(maDV)}` : ""}`;
  const nutIn = co("KETQUA.IN") && s.soKetQua > 0 && (
    <a href={lienKetIn} target="_blank" rel="noreferrer" className={`inline-flex items-center rounded-md px-4 py-2 text-sm font-medium ${co("KETQUA.TINH") ? "bg-blue-800 text-white hover:bg-blue-900" : "border border-slate-300 bg-white hover:bg-slate-50"}`}>
      In MB03
    </a>
  );
  let nutChinh = null;
  if (co("KETQUA.TINH")) {
    if (tt.buoc === "tinh")
      nutChinh = (
        <Button bien="chinh" disabled={dangChay || !!tt.lyDoKhongTinh} title={tt.lyDoKhongTinh ?? undefined}
          onClick={() => chay("/ket-qua/tinh", (r) => `Đã tính ${r.soKetQua} kết quả, đang chờ duyệt.${(r.thieuDiem as string[]).length ? ` ${(r.thieuDiem as string[]).length} phiếu thiếu điểm bị bỏ qua.` : ""}`)}>
          Tính ĐTB &amp; xếp loại
        </Button>
      );
    else if (tt.buoc === "duyet") nutChinh = <Button bien="chinh" disabled={dangChay} onClick={() => setHoiDuyet(true)}>Duyệt kết quả</Button>;
    else nutChinh = nutIn;
  } else nutChinh = nutIn;

  return (
    <>
      <PageHeader tieuDe="Kết quả đợt" moTa="Tổng hợp phiếu đã xác nhận, tính điểm trung bình, xếp loại, duyệt và in bảng tổng hợp." maBaoCao="MH04 · MB03" nutChinh={nutChinh || undefined} />

      <div className="mb-3 flex flex-wrap items-end gap-3">
        <label className="text-sm text-slate-700">
          <span className="mb-1 block">Đợt</span>
          <select className={`${kieuInput} w-auto py-1.5 text-sm`} value={tt.dot.soKH} onChange={(e) => { setSoKH(e.target.value); setChon(null); }}>
            {tt.dsDot.map((d) => <option key={d.soKH} value={d.soKH}>{d.nhan}</option>)}
          </select>
        </label>
        <label className="text-sm text-slate-700">
          <span className="mb-1 block">Đơn vị</span>
          <select className={`${kieuInput} w-auto py-1.5 text-sm`} value={maDV} onChange={(e) => setMaDV(e.target.value)}>
            <option value="">Tất cả trong phạm vi</option>
            {tt.donVi.map((d) => <option key={d.maDV} value={d.maDV}>{d.capDV === "Lớp" ? `  ${d.maDV}` : `${d.maDV} · ${d.tenDV}`}</option>)}
          </select>
        </label>
        <label className="text-sm text-slate-700">
          <span className="mb-1 block">Tìm học viên</span>
          <input className={`${kieuInput} w-56 py-1.5 text-sm`} placeholder="Mã hoặc họ tên" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm" aria-label="Trạng thái đợt">
        <span>Phiếu đã đồng bộ <b className="tabular-nums">{s.daDongBo}/{s.duKiemTra || s.quanSo}</b></span>
        <span>Chưa chấm <b className="tabular-nums">{s.chuaCham}</b></span>
        <span className={s.xungDot ? "text-red-700" : ""}>Xung đột <b className="tabular-nums">{s.xungDot}</b></span>
        {s.choDongBo > 0 && <span className="text-red-700">Chờ bàn gửi về <b className="tabular-nums">{s.choDongBo}</b></span>}
        <span className="ml-auto">
          {s.daDuyet > 0 ? <StatusBadge mau="xanh">Đã duyệt {s.daDuyet}</StatusBadge> : s.choDuyet > 0 ? <StatusBadge mau="vang">Chờ duyệt {s.choDuyet}</StatusBadge> : <StatusBadge mau="xam">Chưa tính</StatusBadge>}
        </span>
      </div>
      {co("KETQUA.TINH") && tt.buoc === "tinh" && tt.lyDoKhongTinh && (
        <p className="mb-3 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-900">Chưa tính được: {tt.lyDoKhongTinh}.</p>
      )}
      {co("KETQUA.TINH") && tt.buoc === "tinh" && !tt.lyDoKhongTinh && s.chuaCham > 0 && (
        <p className="mb-3 rounded-md bg-amber-50 px-4 py-2 text-sm text-amber-900">{s.chuaCham} học viên dự kiểm tra chưa có phiếu sẽ chưa có kết quả ở lần tính này.</p>
      )}
      {thongBao && (
        <p role="status" className={`mb-3 rounded-md px-4 py-2 text-sm ${thongBao.loai === "ok" ? "bg-green-50 text-green-900" : "bg-red-50 text-red-800"}`}>{thongBao.nd}</p>
      )}

      <Card>
        {s.soKetQua === 0 ? (
          <EmptyState tieuDe="Đợt này chưa có kết quả" moTa={co("KETQUA.TINH") ? "Khi các bàn đã gửi đủ phiếu và không còn xung đột, bấm Tính ĐTB & xếp loại." : "Phòng Đào tạo chưa tính điểm đợt này."} />
        ) : (
          <DataTable
            khoa={(r) => r.maHV}
            dong={ds}
            onChon={(r) => setChon(r.maHV)}
            trong="Không có học viên khớp bộ lọc"
            cot={[
              { tieuDe: "Mã HV", o: (r) => <span className="tabular-nums">{r.maHV}</span> },
              { tieuDe: "Họ tên", o: (r) => <span className="whitespace-nowrap">{r.hoTen}</span> },
              { tieuDe: "Lớp", o: (r) => r.maDV },
              ...tt.dongTac.map((d, i) => ({ tieuDe: `Đ${d.thuTu}`, o: (r: Dong) => so1(r.diem[i]), canPhai: true })),
              { tieuDe: "ĐTB", o: (r) => <b>{so2(r.diemTB)}</b>, canPhai: true },
              { tieuDe: "Xếp loại", o: (r) => <StatusBadge mau={MAU_XL[r.maXL] ?? "xam"}>{r.xepLoai}</StatusBadge> },
              { tieuDe: "Trạng thái", o: (r) => <span className="whitespace-nowrap text-slate-700">{r.trangThaiDuyet}</span> },
            ]}
          />
        )}
        {s.soKetQua > 0 && <p className="mt-2 text-xs text-slate-600">Đ1–Đ{tt.dongTac.length}: {tt.dongTac.map((d) => `${d.thuTu}. ${d.tenDT}`).join(" · ")}. Bấm một dòng để xem phiếu gốc.</p>}
      </Card>

      {chon && <NganPhieu soKH={tt.dot.soKH} maHV={chon} onDong={() => setChon(null)} />}

      <ConfirmDialog
        mo={hoiDuyet}
        tieuDe="Duyệt kết quả đợt"
        nhanXacNhan="Duyệt"
        onDong={() => setHoiDuyet(false)}
        onXacNhan={() => {
          setHoiDuyet(false);
          void chay("/ket-qua/duyet", (r) => `Đã duyệt ${r.soDaDuyet} kết quả. Kết quả đã khoá, chỉ sửa được qua phúc tra.`);
        }}
        noiDung={<>Duyệt {s.choDuyet} kết quả của đợt {tt.dot.soKH}. Sau khi duyệt, kết quả bị khoá và không tính lại được.</>}
      />
    </>
  );
}
