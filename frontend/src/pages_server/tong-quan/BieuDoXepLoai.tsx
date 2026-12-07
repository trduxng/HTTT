import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from "chart.js";
import { Bar } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

/** Màu theo thứ tự cố định, đã chạy bộ kiểm tra bảng màu (CVD, độ tương phản ≥ 3:1 trên nền trắng). */
const MAU: Record<string, string> = { XL01: "#1d4ed8", XL02: "#0d9488", XL03: "#d97706", XL04: "#be123c" };

export type NhomXepLoai = { ma: string; ten: string; soLuong: Record<string, number> };

export function BieuDoXepLoai({ danhMuc, nhom }: { danhMuc: Array<{ ma: string; ten: string }>; nhom: NhomXepLoai[] }) {
  return (
    <>
      <div className="h-64">
        <Bar
          data={{
            labels: nhom.map((g) => g.ma),
            datasets: danhMuc.map((x) => ({
              label: x.ten,
              data: nhom.map((g) => g.soLuong[x.ma] ?? 0),
              backgroundColor: MAU[x.ma] ?? "#64748b",
              borderColor: "#ffffff",
              borderWidth: { top: 2, bottom: 0, left: 0, right: 0 },
              borderRadius: 2,
              maxBarThickness: 48,
            })),
          }}
          options={{
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: "index", intersect: false },
            plugins: {
              legend: { position: "top", align: "start", labels: { boxWidth: 12, color: "#334155" } },
              tooltip: { callbacks: { footer: (items) => `Tổng: ${items.reduce((a, i) => a + Number(i.raw), 0)}` } },
            },
            scales: {
              x: { stacked: true, grid: { display: false }, ticks: { color: "#334155" } },
              y: { stacked: true, beginAtZero: true, grid: { color: "#e2e8f0" }, ticks: { color: "#475569", precision: 0 } },
            },
          }}
        />
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-slate-600">Xem dạng bảng</summary>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-slate-600">
              <th className="py-1">Đơn vị</th>
              {danhMuc.map((x) => <th key={x.ma} className="py-1 text-right">{x.ten}</th>)}
            </tr>
          </thead>
          <tbody>
            {nhom.map((g) => (
              <tr key={g.ma} className="border-t border-slate-100">
                <td className="py-1">{g.ten}</td>
                {danhMuc.map((x) => <td key={x.ma} className="py-1 text-right tabular-nums">{g.soLuong[x.ma] ?? 0}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
