/** Thành phần giao diện dùng chung (mục 5: PageHeader, DataTable, StatusBadge, ConfirmDialog, EmptyState). */
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

export function Button({ bien = "phu", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { bien?: "chinh" | "phu" | "nguy" }) {
  const kieu = {
    chinh: "bg-[#0B5D38] text-white shadow-sm hover:bg-[#084429] active:bg-[#06351F] disabled:bg-slate-400",
    phu: "border border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50 disabled:text-slate-400",
    nguy: "bg-red-700 text-white shadow-sm hover:bg-red-800",
  }[bien];
  return <button {...p} className={`inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed ${kieu} ${className}`} />;
}

/** Tiêu đề màn + mô tả một dòng + đúng một nút chính (mục 5). */
export function PageHeader({
  tieuDe, moTa, maBaoCao, nutChinh, phu, chiXem,
}: { tieuDe: string; moTa?: string; maBaoCao?: string; nutChinh?: ReactNode; phu?: ReactNode; chiXem?: boolean }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 pb-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          {tieuDe}
          {chiXem && (
            <span
              title="Tài khoản của bạn chỉ được xem màn hình này, không thao tác"
              className="ml-3 align-middle rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700 print:hidden"
            >
              Chỉ xem
            </span>
          )}
        </h1>
        {(moTa || maBaoCao) && (
          <p className="mt-1 text-sm text-slate-600">
            {moTa}
            {maBaoCao && (
              <span className="ml-2 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-xs font-medium text-emerald-900">
                {maBaoCao}
              </span>
            )}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        {phu}
        {nutChinh}
      </div>
    </div>
  );
}

export function Card({ tieuDe, children, className = "", phai }: { tieuDe?: ReactNode; children: ReactNode; className?: string; phai?: ReactNode }) {
  return (
    <section className={`rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm ${className}`}>
      {(tieuDe || phai) && (
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <h2 className="text-base font-semibold text-slate-900">{tieuDe}</h2>
          {phai}
        </div>
      )}
      {children}
    </section>
  );
}

export type MauTrangThai = "xanh" | "vang" | "do" | "xam" | "lam";
/** Màu thống nhất: xanh lá = đạt, đã xác nhận, trực tuyến; vàng = chờ; đỏ = lỗi, mất kết nối, không đạt; xám = ngoại tuyến, chưa có. */
export function StatusBadge({ mau, children }: { mau: MauTrangThai; children: ReactNode }) {
  const k = {
    xanh: "bg-green-100 text-green-800 ring-green-600/30",
    vang: "bg-amber-100 text-amber-900 ring-amber-600/30",
    do: "bg-red-100 text-red-800 ring-red-600/30",
    xam: "bg-slate-100 text-slate-700 ring-slate-500/30",
    lam: "bg-blue-100 text-blue-800 ring-blue-600/30",
  }[mau];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${k}`}>{children}</span>;
}

export function EmptyState({ tieuDe, moTa, children }: { tieuDe: string; moTa?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <p className="text-base font-medium text-slate-800">{tieuDe}</p>
      {moTa && <p className="mt-1 max-w-lg text-sm text-slate-600">{moTa}</p>}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export type Cot<T> = { tieuDe: string; o: (r: T) => ReactNode; canPhai?: boolean; rong?: string };
/** tong: dòng tổng ở cuối bảng, khoá theo tiêu đề cột (cột không có khoá để trống). */
export function DataTable<T>({
  cot, dong, khoa, trong = "Chưa có dữ liệu", onChon, tong,
}: { cot: Cot<T>[]; dong: T[]; khoa: (r: T) => string; trong?: string; onChon?: (r: T) => void; tong?: Partial<Record<string, ReactNode>> }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-slate-600">
            {cot.map((c) => (
              <th key={c.tieuDe} className={`px-3 py-2 font-medium ${c.canPhai ? "text-right" : ""}`} style={{ width: c.rong }}>
                {c.tieuDe}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dong.length === 0 ? (
            <tr>
              <td colSpan={cot.length} className="px-3 py-6 text-center text-slate-600">
                {trong}
              </td>
            </tr>
          ) : (
            dong.map((r) => (
              <tr key={khoa(r)} onClick={onChon ? () => onChon(r) : undefined} className={`border-b border-slate-100 ${onChon ? "cursor-pointer hover:bg-slate-50" : ""}`}>
                {cot.map((c) => (
                  <td key={c.tieuDe} className={`px-3 py-2 ${c.canPhai ? "text-right tabular-nums" : ""}`}>
                    {c.o(r)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
        {tong && dong.length > 0 && (
          <tfoot>
            <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-900">
              {cot.map((c) => (
                <td key={c.tieuDe} className={`px-3 py-2 ${c.canPhai ? "text-right tabular-nums" : ""}`}>
                  {tong[c.tieuDe] ?? null}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** Cộng điểm các mục: trả về chuỗi "tổng / tối đa" (bỏ số 0 thừa), hoặc null khi chưa có mục nào có điểm. */
export function tongDiemMuc(ds: Array<{ diem: number | null; diemToiDa: number }>): string | null {
  const coDiem = ds.filter((d) => d.diem !== null);
  if (coDiem.length === 0) return null;
  const g = (x: number) => String(Math.round(x * 100) / 100);
  const tong = coDiem.reduce((a, d) => a + (d.diem ?? 0), 0);
  const toiDa = ds.reduce((a, d) => a + d.diemToiDa, 0);
  return `${g(tong)} / ${g(toiDa)}`;
}

export function Dialog({ mo, tieuDe, onDong, children, chan }: { mo: boolean; tieuDe: string; onDong: () => void; children: ReactNode; chan?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (mo && !d.open) d.showModal();
    if (!mo && d.open) d.close();
  }, [mo]);
  return (
    <dialog ref={ref} onClose={onDong} className="m-auto w-full max-w-md rounded-lg p-0 shadow-xl backdrop:bg-slate-900/50">
      <div className="border-b border-slate-200 px-5 py-3 text-lg font-semibold">{tieuDe}</div>
      <div className="px-5 py-4">{children}</div>
      {chan && <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">{chan}</div>}
    </dialog>
  );
}

export function ConfirmDialog({ mo, tieuDe, noiDung, nhanXacNhan = "Đồng ý", onDong, onXacNhan }: { mo: boolean; tieuDe: string; noiDung: ReactNode; nhanXacNhan?: string; onDong: () => void; onXacNhan: () => void }) {
  return (
    <Dialog mo={mo} tieuDe={tieuDe} onDong={onDong} chan={<><Button onClick={onDong}>Huỷ</Button><Button bien="chinh" onClick={onXacNhan}>{nhanXacNhan}</Button></>}>
      <div className="text-sm text-slate-700">{noiDung}</div>
    </Dialog>
  );
}

export function O({ nhan, children }: { nhan: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{nhan}</span>
      {children}
    </label>
  );
}

export const kieuInput = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base focus:border-[#0B5D38] focus:outline-none focus:ring-2 focus:ring-[#0B5D38]/25";
