/** Trang in MB03: bảng tổng hợp kết quả kiểm tra (HTML khổ A4 ngang, in bằng trình duyệt; không CDN). */
import type { NguoiDungPhien } from "../../core/auth.js";
import type { Db } from "../../core/db.js";
import { danhSach, dsDongTac, tomTat } from "./service.js";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const so = (x: unknown) => (typeof x === "number" ? x.toFixed(2).replace(".", ",") : "–");
const d1 = (x: unknown) => (typeof x === "number" ? String(x).replace(".", ",") : "–");

export function inMB03(db: Db, nd: NguoiDungPhien, soKH: string, maDV?: string): string {
  const tt = tomTat(db, nd, soKH);
  const dong = danhSach(db, nd, { soKH, maDV }) as Array<Record<string, unknown> & { diem: Array<number | null> }>;
  const dt = dsDongTac(db);
  const tenDV = maDV ? ((tt.donVi as Array<{ maDV: string; tenDV: string }>).find((d) => d.maDV === maDV)?.tenDV ?? maDV) : "Tiểu đoàn 1";
  const demXL = new Map<string, number>();
  for (const r of dong) demXL.set(String(r.xepLoai), (demXL.get(String(r.xepLoai)) ?? 0) + 1);
  const nhap = tt.tomTat.daDuyet === 0;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>MB03 ${esc(soKH)} ${esc(maDV ?? "")}</title>
<style>
@page{size:A4 landscape;margin:14mm 12mm}body{font-family:"Times New Roman",serif;font-size:11.5pt;color:#000;margin:0 auto;max-width:273mm}
.dau{display:flex;justify-content:space-between;text-align:center;font-size:11pt}.dau b{display:block}
h1{text-align:center;font-size:14pt;margin:12px 0 2px}p.c{text-align:center;margin:0 0 8px}
table{width:100%;border-collapse:collapse;margin:6px 0}td,th{border:1px solid #000;padding:3px 4px}th{font-size:10pt}
td.s{text-align:right;font-variant-numeric:tabular-nums}.ky{display:flex;justify-content:space-between;margin-top:18px;text-align:center}.ky div{width:30%}
.nhap{color:#b00;text-align:center;font-weight:bold;border:2px solid #b00;padding:4px;margin:6px 0}
.nut{position:fixed;top:10px;right:10px}@media print{.nut{display:none}thead{display:table-header-group}tr{page-break-inside:avoid}}
</style></head><body>
<button class="nut" onclick="window.print()">In</button>
<div class="dau"><div>HỌC VIỆN …<b>PHÒNG ĐÀO TẠO</b></div><div><b>CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</b>Độc lập – Tự do – Hạnh phúc</div></div>
<h1>BẢNG TỔNG HỢP KẾT QUẢ KIỂM TRA ĐIỀU LỆNH ĐỘI NGŨ</h1>
<p class="c">Đợt ${esc(soKH)} (${esc(tt.dot.tuNgay.split("-").reverse().join("/"))} – ${esc(tt.dot.denNgay.split("-").reverse().join("/"))}) · Đơn vị: ${esc(tenDV)} <i>(Mẫu MB03)</i></p>
${nhap ? `<div class="nhap">BẢN XEM TRƯỚC: kết quả chưa được duyệt</div>` : ""}
<table><thead><tr><th>TT</th><th>Mã HV</th><th>Họ và tên</th><th>Lớp</th>${dt.map((d) => `<th title="${esc(d.tenDT)}">Đ${d.thuTu}</th>`).join("")}<th>ĐTB</th><th>Xếp loại</th><th>KT lại</th></tr></thead>
<tbody>${dong
    .map(
      (r, i) =>
        `<tr><td class="s">${i + 1}</td><td>${esc(r.maHV)}</td><td>${esc(r.hoTen)}</td><td>${esc(r.maDV)}</td>${r.diem.map((x) => `<td class="s">${d1(x)}</td>`).join("")}<td class="s"><b>${so(r.diemTB)}</b></td><td>${esc(r.xepLoai)}</td><td>${r.phaiKTLai === "C" ? "Có" : ""}</td></tr>`,
    )
    .join("")}</tbody></table>
<p><b>Tổng hợp:</b> ${dong.length} học viên; ${[...demXL].map(([k, v]) => `${esc(k)}: ${v} (${((v / Math.max(1, dong.length)) * 100).toFixed(1).replace(".", ",")}%)`).join("; ")}.</p>
<p style="font-size:10pt">Đ1–Đ${dt.length}: ${dt.map((d) => `Đ${d.thuTu} ${esc(d.tenDT)}`).join("; ")}.</p>
<div class="ky"><div><b>NGƯỜI LẬP BẢNG</b><br><br><br><br>${esc(nd.hoTen)}</div><div><b>TRƯỞNG PHÒNG ĐÀO TẠO</b><br><br><br><br>&nbsp;</div><div><b>PHÊ DUYỆT</b><br><br><br><br>&nbsp;</div></div>
</body></html>`;
}
