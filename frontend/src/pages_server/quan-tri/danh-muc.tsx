/** Thẻ Danh mục: một bảng có bộ chọn loại (7 loại), thêm và sửa qua hộp thoại. Không có xoá. */
import { useCallback, useEffect, useState, type FormEvent } from "react";

import { api } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import { Button, Card, DataTable, Dialog, O, kieuInput } from "../../shared/ui";

type Cot = { ma: string; nhan: string; kieu: "text" | "number" | "date" | "select"; batBuoc?: boolean; khoa?: boolean; chiDoc?: boolean; luaChon?: Array<{ ma: string; ten: string }> };
type DM = { loai: string; ten: string; khoa: string; cot: Cot[]; dong: Array<Record<string, unknown>>; dsLoai: Array<{ ma: string; ten: string }> };

/** dd/mm/yyyy → yyyy-mm-dd cho ô ngày; dạng che thì để trống. */
const veIso = (s: unknown) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s ?? ""));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
};

export default function DanhMuc() {
  const { co } = useAuth();
  const [loai, setLoai] = useState("hoc-vien");
  const [q, setQ] = useState("");
  const [dm, setDm] = useState<DM | null>(null);
  const [form, setForm] = useState<{ moi: boolean; gt: Record<string, string> } | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const [tb, setTb] = useState<string | null>(null);

  const tai = useCallback(() => {
    api<DM>(`/danh-muc/${loai}${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`).then(setDm).catch((e: Error) => setLoi(e.message));
  }, [loai, q]);
  useEffect(() => {
    const id = setTimeout(tai, 200);
    return () => clearTimeout(id);
  }, [tai]);

  const sua = co("DANHMUC.SUA");
  const moForm = (r?: Record<string, unknown>) => {
    if (!dm) return;
    const gt: Record<string, string> = {};
    for (const c of dm.cot) gt[c.ma] = r ? (c.kieu === "date" ? veIso(r[c.ma]) : String(r[c.ma] ?? "")) : "";
    setLoi(null);
    setForm({ moi: !r, gt });
  };
  const luu = async (e: FormEvent) => {
    e.preventDefault();
    if (!dm || !form) return;
    const body: Record<string, string> = {};
    for (const c of dm.cot) if (!c.chiDoc && (form.moi || !c.khoa) && !(c.kieu === "date" && !form.gt[c.ma] && !form.moi)) body[c.ma] = form.gt[c.ma] ?? "";
    try {
      if (form.moi) await api(`/danh-muc/${loai}`, { body });
      else await api(`/danh-muc/${loai}/${encodeURIComponent(form.gt[dm.khoa] ?? "")}`, { method: "PATCH", body });
      setForm(null);
      setTb(form.moi ? "Đã thêm vào danh mục." : "Đã lưu thay đổi. Thay đổi được ghi vào nhật ký.");
      tai();
    } catch (err) {
      setLoi((err as Error).message);
    }
  };

  const cotHien = (dm?.cot ?? []).filter((c) => !(loai === "hoc-vien" && c.ma === "MaGiaDanh"));
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <label className="text-sm text-slate-700">
          <span className="mb-1 block">Loại danh mục</span>
          <select className={`${kieuInput} w-auto py-1.5 text-sm`} value={loai} onChange={(e) => { setLoai(e.target.value); setDm(null); setTb(null); }}>
            {(dm?.dsLoai ?? [{ ma: loai, ten: "Học viên" }]).map((l) => <option key={l.ma} value={l.ma}>{l.ten}</option>)}
          </select>
        </label>
        <label className="text-sm text-slate-700">
          <span className="mb-1 block">Tìm</span>
          <input className={`${kieuInput} w-56 py-1.5 text-sm`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mã hoặc tên" />
        </label>
        <span className="text-sm text-slate-600">{dm ? `${dm.dong.length} dòng` : ""}</span>
        {sua && <Button bien="chinh" className="ml-auto" onClick={() => moForm()} disabled={!dm}>Thêm {dm?.ten.toLowerCase() ?? ""}</Button>}
      </div>
      {tb && <p role="status" className="mb-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-900">{tb}</p>}
      {loai === "hoc-vien" && <p className="mb-2 text-xs text-slate-600">Ngày sinh lưu mã hoá AES-256; chỉ quản trị thấy đầy đủ, người khác thấy dạng **/**/năm.</p>}
      {dm && (
        <div className="max-h-[60vh] overflow-y-auto">
          <DataTable
            khoa={(r) => String(r[dm.khoa])}
            dong={dm.dong}
            onChon={sua ? (r) => moForm(r) : undefined}
            cot={cotHien.map((c) => ({
              tieuDe: c.nhan,
              canPhai: c.kieu === "number",
              o: (r: Record<string, unknown>) => {
                const v = r[c.ma];
                const ten = c.luaChon?.find((x) => x.ma === v && x.ten !== x.ma)?.ten;
                return <span className={c.khoa ? "font-medium" : ""}>{v === null || v === undefined || v === "" ? "–" : ten ? `${String(v)} · ${ten}` : String(v)}</span>;
              },
            }))}
          />
        </div>
      )}
      <Dialog
        mo={!!form}
        tieuDe={form?.moi ? `Thêm ${dm?.ten.toLowerCase()}` : `Sửa ${dm?.ten.toLowerCase()} ${form?.gt[dm?.khoa ?? ""] ?? ""}`}
        onDong={() => setForm(null)}
      >
        {form && dm && (
          <form onSubmit={luu} className="space-y-3">
            {dm.cot.filter((c) => !c.chiDoc).map((c) => (
              <O key={c.ma} nhan={`${c.nhan}${c.batBuoc ? " *" : ""}`}>
                {c.kieu === "select" ? (
                  <select className={kieuInput} value={form.gt[c.ma]} disabled={c.khoa && !form.moi} required={c.batBuoc} onChange={(e) => setForm({ ...form, gt: { ...form.gt, [c.ma]: e.target.value } })}>
                    <option value="">{c.batBuoc ? "Chọn" : "(không có)"}</option>
                    {c.luaChon?.map((x) => <option key={x.ma} value={x.ma}>{x.ma === x.ten ? x.ten : `${x.ma} · ${x.ten}`}</option>)}
                  </select>
                ) : (
                  <input
                    className={kieuInput}
                    type={c.kieu === "number" ? "number" : c.kieu === "date" ? "date" : "text"}
                    step={c.kieu === "number" ? "any" : undefined}
                    value={form.gt[c.ma]}
                    readOnly={c.khoa && !form.moi}
                    required={c.batBuoc && (form.moi || c.kieu !== "date")}
                    onChange={(e) => setForm({ ...form, gt: { ...form.gt, [c.ma]: e.target.value } })}
                  />
                )}
              </O>
            ))}
            {!form.moi && loai === "hoc-vien" && <p className="text-xs text-slate-600">Để trống ngày sinh thì giữ nguyên.</p>}
            {loi && <p role="alert" className="text-sm text-red-700">{loi}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" onClick={() => setForm(null)}>Huỷ</Button>
              <Button bien="chinh" type="submit">Lưu</Button>
            </div>
          </form>
        )}
      </Dialog>
    </Card>
  );
}
