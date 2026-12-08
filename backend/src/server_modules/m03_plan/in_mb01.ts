/** Trang in MB01 rút gọn (HTML khổ A4, in bằng trình duyệt; không CDN). */
import type { Db } from "../../core/db.js";
import { chiTietDot } from "./service.js";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const ngay = (s: unknown) => String(s ?? "").split("-").reverse().join("/");

export function inMB01(db: Db, soKH: string): string {
  const d = chiTietDot(db, soKH) as ReturnType<typeof chiTietDot> & Record<string, unknown>;
  const theoBai = new Map<string, string[]>();
  for (const b of d.dsBan) theoBai.set(`${b.tenBai}`, [...(theoBai.get(b.tenBai) ?? []), b.maBan]);
  const [nam, thang, ngayLap] = String(d.ngayLap).split("-");
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>MB01 ${esc(soKH)}</title>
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
<h1>KẾ HOẠCH KIỂM TRA ĐIỀU LỆNH ĐỘI NGŨ</h1>
<p class="c">Số: ${esc(soKH)} · Năm học ${esc(d.namHoc)} · Đợt ${esc(d.dotKT)} <i>(Mẫu MB01, rút gọn)</i></p>
<p><b>1. Thời gian:</b> từ ngày ${ngay(d.tuNgay)} đến ngày ${ngay(d.denNgay)}. Hạn nhận đơn phúc tra: ${ngay(d.hanPhucTra)}.</p>
<p><b>2. Đối tượng:</b> học viên Tiểu đoàn 1 (đại đội c1–c6) theo danh sách dự kiểm tra (MB02) các đơn vị gửi về.</p>
<p><b>3. Nội dung:</b> 7 động tác đội ngũ từng người không có súng, thang điểm 10.</p>
<p><b>4. Địa điểm, bàn chấm:</b></p>
<table><tr><th>Bãi kiểm tra</th><th>Bàn chấm</th></tr>
${[...theoBai].map(([bai, ban]) => `<tr><td>${esc(bai)}</td><td>${esc(ban.join(", "))}</td></tr>`).join("")}</table>
<p><b>5. Tổ chức chấm:</b> Khoa Quân sự chung phân công giám khảo và tổ trưởng cho từng bàn; điểm nhập tại bàn chấm, tổ trưởng xác nhận kèm ảnh phiếu giấy có chữ ký.</p>
<div class="ky"><div><b>NGƯỜI LẬP</b><br><br><br><br>${esc(d.nguoiLap)}</div><div><b>TRƯỞNG PHÒNG ĐÀO TẠO</b><br><br><br><br>&nbsp;</div></div>
</body></html>`;
}
