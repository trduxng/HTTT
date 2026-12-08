/** Trang in MB05 Phiếu trả lời phúc tra (HTML khổ A4, in bằng trình duyệt; không CDN). */
import type { NguoiDungPhien } from "../../core/auth.js";
import type { Db } from "../../core/db.js";
import { ApiError } from "../../core/errors.js";
import { chiTietDon } from "./phuc_tra.js";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const ngay = (s: unknown) => String(s ?? "").split("-").reverse().join("/");
const diem = (x: number | null) => (x === null ? "–" : x.toFixed(1).replace(".", ","));

export function inMB05(db: Db, nd: NguoiDungPhien, soDon: string): string {
  const d = chiTietDon(db, nd, soDon);
  const ptl = d.phieuTraLoi as null | { soPTL: string; ngayLap: string; ketLuan: string; giamKhaoPhucTra: string | null };
  if (!ptl) throw new ApiError(409, "CHUA_CO_PHIEU_TRA_LOI", "Đơn chưa có phiếu trả lời");
  const hv = d.hocVien as { maHV: string; hoTen: string; donVi: string };
  const [nam, thang, ngayLap] = ptl.ngayLap.split("-");
  const ketLuan = ptl.ketLuan === "Không xem xét"
    ? `Không xem xét. Lý do: ${esc(d.don.lyDoKhongXet ?? "")}.`
    : ptl.ketLuan === "Giữ nguyên" ? "Giữ nguyên kết quả đã công bố." : "Điều chỉnh kết quả theo điểm sau phúc tra.";
  const bang = ptl.ketLuan === "Không xem xét" ? "" : `<table><tr><th>TT</th><th>Động tác</th><th>Điểm đã công bố</th><th>Điểm sau phúc tra</th></tr>
${d.dongTac.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.tenDT)}</td><td>${diem(x.diemCongBo)}</td><td>${diem(x.diemMoi)}</td></tr>`).join("")}</table>
<p>Giám khảo phúc tra: ${esc(ptl.giamKhaoPhucTra ?? "")}</p>`;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>MB05 ${esc(ptl.soPTL)}</title>
<style>
@page{size:A4;margin:20mm 18mm}body{font-family:"Times New Roman",serif;font-size:13pt;color:#000;max-width:180mm;margin:0 auto}
.dau{display:flex;justify-content:space-between;text-align:center;font-size:12pt}.dau b{display:block}
h1{text-align:center;font-size:15pt;margin:18px 0 4px}p.c{text-align:center;margin:0 0 14px}
table{width:100%;border-collapse:collapse;margin:8px 0}td,th{border:1px solid #000;padding:5px 7px;text-align:left}
.ky{display:flex;justify-content:space-between;margin-top:28px;text-align:center}.ky div{width:45%}
.nut{position:fixed;top:10px;right:10px}@media print{.nut{display:none}}
</style></head><body>
<button class="nut" onclick="window.print()">In</button>
<div class="dau"><div>HỌC VIỆN …<b>PHÒNG ĐÀO TẠO</b></div><div><b>CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</b>Độc lập – Tự do – Hạnh phúc</div></div>
<p style="text-align:right;font-style:italic;margin-top:10px">…, ngày ${esc(ngayLap)} tháng ${esc(thang)} năm ${esc(nam)}</p>
<h1>PHIẾU TRẢ LỜI PHÚC TRA</h1>
<p class="c">Số: ${esc(ptl.soPTL)} · Trả lời đơn số ${esc(d.don.soDon)} ngày ${ngay(d.don.ngayNop)} <i>(Mẫu MB05)</i></p>
<p>Học viên: <b>${esc(hv.hoTen)}</b> · Mã học viên: ${esc(hv.maHV)} · Đơn vị: ${esc(hv.donVi)}</p>
<p>Đợt kiểm tra: ${esc(d.don.soKH)}</p>
${bang}
<p><b>Kết luận:</b> ${ketLuan}</p>
<div class="ky"><div><b>NGƯỜI LẬP</b><br><br><br><br>&nbsp;</div><div><b>TRƯỞNG PHÒNG ĐÀO TẠO</b><br><br><br><br>&nbsp;</div></div>
</body></html>`;
}
