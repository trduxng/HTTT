/** MC-5 Kết quả của tôi: một trang, không thanh bên; mã học viên lấy từ phiên. PR-07 bổ sung ký nhận, PR-10 nút phúc tra. */
import { useEffect, useState } from "react";

import { api } from "../../shared/api";
import { Card, DataTable, EmptyState, PageHeader, StatusBadge, kieuInput } from "../../shared/ui";

type DongTac = { thuTu: number; tenDT: string; diemToiDa: number; diem: number | null; loiChinh: string | null };
type KQ = {
  hocVien: { maHV: string; hoTen: string; donVi: string };
  dsDot: Array<{ soKH: string; namHoc: string; dotKT: number }>;
  ketQua: null | { soKH: string; diemTB: number; xepLoai: string; phaiKTLai: string; ngayDuyet: string; maBan: string | null; ngayCham: string | null; dongTac: DongTac[] };
};
const fmtNgay = (s?: string | null) => (s ? s.split("-").reverse().join("/") : "–");

export default function KetQuaCuaToi() {
  const [soKH, setSoKH] = useState("");
  const [d, setD] = useState<KQ | null>(null);
  useEffect(() => {
    api<KQ>(`/ket-qua/cua-toi${soKH ? `?soKH=${soKH}` : ""}`).then(setD).catch(() => setD(null));
  }, [soKH]);
  if (!d) return <p className="text-slate-600">Đang tải...</p>;
  const kq = d.ketQua;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        tieuDe="Kết quả của tôi"
        moTa={`${d.hocVien.hoTen} · ${d.hocVien.maHV} · ${d.hocVien.donVi}`}
        phu={
          d.dsDot.length > 1 && (
            <select className={`${kieuInput} w-auto py-1.5 text-sm`} value={kq?.soKH ?? ""} onChange={(e) => setSoKH(e.target.value)} aria-label="Chọn đợt">
              {d.dsDot.map((x) => <option key={x.soKH} value={x.soKH}>{`${x.soKH} · Đợt ${x.dotKT} năm học ${x.namHoc}`}</option>)}
            </select>
          )
        }
      />
      {!kq ? (
        <EmptyState tieuDe="Chưa có kết quả" moTa="Kết quả hiện ở đây sau khi đợt kiểm tra được tính điểm và duyệt." />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card><div className="text-sm text-slate-600">Đợt</div><div className="mt-1 text-lg font-semibold">{kq.soKH}</div></Card>
            <Card><div className="text-sm text-slate-600">Điểm trung bình</div><div className="mt-1 text-3xl font-semibold tabular-nums">{kq.diemTB.toFixed(2)}</div></Card>
            <Card>
              <div className="text-sm text-slate-600">Xếp loại</div>
              <div className="mt-2"><StatusBadge mau={kq.xepLoai === "Không đạt" ? "do" : "xanh"}>{kq.xepLoai}</StatusBadge></div>
              {kq.phaiKTLai === "C" && <div className="mt-1 text-xs text-red-700">Phải kiểm tra lại</div>}
            </Card>
            <Card><div className="text-sm text-slate-600">Bàn · ngày chấm</div><div className="mt-1 text-lg font-semibold">{kq.maBan ?? "–"}</div><div className="text-xs text-slate-600">{fmtNgay(kq.ngayCham)}</div></Card>
          </div>
          <Card tieuDe="Điểm từng động tác">
            <DataTable<DongTac>
              khoa={(r) => String(r.thuTu)}
              dong={kq.dongTac}
              cot={[
                { tieuDe: "TT", o: (r) => r.thuTu, rong: "3rem" },
                { tieuDe: "Động tác", o: (r) => r.tenDT },
                { tieuDe: "Điểm", o: (r) => (r.diem === null ? "–" : `${r.diem} / ${r.diemToiDa}`), canPhai: true },
                { tieuDe: "Lỗi chính", o: (r) => r.loiChinh ?? "Không" },
              ]}
            />
          </Card>
        </div>
      )}
    </div>
  );
}
