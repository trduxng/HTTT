/** MC-1 Đợt kiểm tra (MB01 rút gọn): danh sách đợt bên trái, biểu mẫu bên phải; một nút chính "Lưu đợt kiểm tra". */
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { api, LoiApi } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import { Button, Card, O, PageHeader, StatusBadge, kieuInput } from "../../shared/ui";

type Dot = { soKH: string; namHoc: string; dotKT: number; tuNgay: string; denNgay: string; hanPhucTra: string; soPhieu: number; soKetQua: number };
type Ban = { maBan: string; maBai: string; tenBai?: string };
type Bai = { maBai: string; tenBai: string; diaDiem: string; soBan: number };
type DS = { dsDot: Dot[]; dsBan: Ban[]; dsBai: Bai[] };
type Form = { soKH: string; namHoc: string; dotKT: string; tuNgay: string; denNgay: string; hanPhucTra: string };

const fmt = (s: string) => s.split("-").reverse().join("/");
const TRONG: Form = { soKH: "", namHoc: "", dotKT: "1", tuNgay: "", denNgay: "", hanPhucTra: "" };

function trangThai(d: Dot) {
  const hom = new Date().toISOString().slice(0, 10);
  if (d.soKetQua > 0) return <StatusBadge mau="xanh">Đã có kết quả</StatusBadge>;
  if (d.tuNgay <= hom && hom <= d.denNgay) return <StatusBadge mau="lam">Đang kiểm tra</StatusBadge>;
  if (d.soPhieu > 0) return <StatusBadge mau="vang">Đã chấm</StatusBadge>;
  return <StatusBadge mau="xam">Chưa diễn ra</StatusBadge>;
}

export default function DotKiemTra() {
  const { datThongBao } = useAuth();
  const [ds, setDs] = useState<DS | null>(null);
  const [chon, setChon] = useState<string | null>(null);
  const [f, setF] = useState<Form>(TRONG);
  const [ban, setBan] = useState<Ban[]>([]);
  const [khoa, setKhoa] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [dangLuu, setDangLuu] = useState(false);

  const tai = useCallback(async () => {
    const d = await api<DS>("/dot-kiem-tra");
    setDs(d);
    return d;
  }, []);

  const moDot = useCallback(async (soKH: string | null, d?: DS) => {
    setLoi(null);
    setChon(soKH);
    if (!soKH) {
      setF(TRONG);
      setBan((d ?? ds)?.dsBan.map((b) => ({ maBan: b.maBan, maBai: b.maBai })) ?? []);
      setKhoa(false);
      return;
    }
    const c = await api<Dot & { khoaSua: boolean; dsBan: Ban[] }>(`/dot-kiem-tra/${soKH}`);
    setF({ soKH: c.soKH, namHoc: c.namHoc, dotKT: String(c.dotKT), tuNgay: c.tuNgay, denNgay: c.denNgay, hanPhucTra: c.hanPhucTra });
    setBan(c.dsBan.map((b) => ({ maBan: b.maBan, maBai: b.maBai })));
    setKhoa(c.khoaSua);
  }, [ds]);

  useEffect(() => {
    void tai().then((d) => moDot(d.dsDot[0]?.soKH ?? null, d));
  }, []);

  const luu = async (e: FormEvent) => {
    e.preventDefault();
    setLoi(null);
    setDangLuu(true);
    const body = { ...f, dotKT: Number(f.dotKT), dsBan: ban };
    try {
      if (chon) await api(`/dot-kiem-tra/${chon}`, { method: "PATCH", body });
      else await api("/dot-kiem-tra", { body });
      datThongBao(`Đã lưu đợt ${f.soKH}`);
      const d = await tai();
      await moDot(f.soKH, d);
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không lưu được");
    } finally {
      setDangLuu(false);
    }
  };

  const doi = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  if (!ds) return <p className="text-slate-600">Đang tải...</p>;

  return (
    <>
      <PageHeader
        tieuDe="Đợt kiểm tra"
        moTa="Lập kế hoạch đợt: thời gian, hạn phúc tra, bãi cho từng bàn chấm."
        maBaoCao="MB01 rút gọn"
        phu={<Button onClick={() => void moDot(null)}>Đợt mới</Button>}
      />
      <div className="grid gap-4 lg:grid-cols-[22rem_1fr]">
        <Card tieuDe="Các đợt">
          <ul className="divide-y divide-slate-100">
            {ds.dsDot.map((d) => (
              <li key={d.soKH}>
                <button onClick={() => void moDot(d.soKH)} className={`w-full rounded-md px-3 py-2.5 text-left ${chon === d.soKH ? "bg-blue-50 ring-1 ring-blue-700" : "hover:bg-slate-50"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{d.soKH}</span>
                    {trangThai(d)}
                  </div>
                  <div className="text-sm text-slate-600">
                    Đợt {d.dotKT} năm học {d.namHoc} · {fmt(d.tuNgay)}–{fmt(d.denNgay)}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card tieuDe={chon ? `Đợt ${chon}` : "Lập đợt mới"} phai={chon && <a href={`/api/dot-kiem-tra/${chon}/in`} target="_blank" rel="noreferrer" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50">In MB01</a>}>
          {khoa && <p className="mb-3 rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-300">Đợt đã có phiếu chấm nên kế hoạch không sửa được nữa.</p>}
          <form onSubmit={luu}>
            <fieldset disabled={khoa} className="grid gap-3 sm:grid-cols-3">
              <O nhan="Số kế hoạch">
                <input className={kieuInput} value={f.soKH} onChange={doi("soKH")} disabled={!!chon} placeholder="KH2602" required />
              </O>
              <O nhan="Năm học">
                <input className={kieuInput} value={f.namHoc} onChange={doi("namHoc")} placeholder="2026-2027" required />
              </O>
              <O nhan="Đợt">
                <input type="number" min={1} max={9} className={kieuInput} value={f.dotKT} onChange={doi("dotKT")} required />
              </O>
              <O nhan="Từ ngày">
                <input type="date" className={kieuInput} value={f.tuNgay} onChange={doi("tuNgay")} required />
              </O>
              <O nhan="Đến ngày">
                <input type="date" className={kieuInput} value={f.denNgay} onChange={doi("denNgay")} required />
              </O>
              <O nhan="Hạn phúc tra">
                <input type="date" className={kieuInput} value={f.hanPhucTra} onChange={doi("hanPhucTra")} required />
              </O>
            </fieldset>

            <h3 className="mt-5 mb-2 text-sm font-semibold text-slate-800">Bàn chấm tham gia đợt</h3>
            <table className="w-full max-w-xl text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-600">
                  <th className="py-2">Bàn</th>
                  <th className="py-2">Bãi kiểm tra</th>
                </tr>
              </thead>
              <tbody>
                {ban.map((b, i) => (
                  <tr key={b.maBan} className="border-b border-slate-100">
                    <td className="py-2 font-medium">{b.maBan}</td>
                    <td className="py-1.5">
                      <select className={`${kieuInput} py-1.5`} disabled={khoa} value={b.maBai} aria-label={`Bãi của ${b.maBan}`} onChange={(e) => setBan(ban.map((x, j) => (j === i ? { ...x, maBai: e.target.value } : x)))}>
                        {ds.dsBai.map((k) => <option key={k.maBai} value={k.maBai}>{k.tenBai} ({k.diaDiem})</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-sm text-slate-600">Giám khảo và tổ trưởng của từng bàn do Chủ nhiệm Khoa Quân sự chung phân công.</p>

            {loi && <p className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200" role="alert">{loi}</p>}
            {!khoa && (
              <div className="mt-4 flex justify-end">
                <Button type="submit" bien="chinh" disabled={dangLuu}>Lưu đợt kiểm tra</Button>
              </div>
            )}
          </form>
        </Card>
      </div>
    </>
  );
}
