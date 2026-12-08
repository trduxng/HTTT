/**
 * MC-3 Giám sát bàn chấm: giữ bố cục 4 thẻ số + 2 bảng, thêm tiến độ theo đại đội và bảng phiếu xung đột.
 * Chỉ xem, tự làm mới 30 giây, không có nút chính.
 */
import { useCallback, useEffect, useState } from "react";

import { api } from "../../shared/api";
import { Card, DataTable, EmptyState, PageHeader, StatusBadge, kieuInput } from "../../shared/ui";

type Ban = { maBan: string; maBai: string; tenBai: string | null; trangThai: string; lanDongBoCuoi: string | null; soChoDongBo: number; soPhieu: number };
type NhatKy = { maBan: string; thoiDiem: string; trangThai: string; soChoDongBo: number };
type TienDo = { maDV: string; tenDV: string; quanSo: number; duKiemTra: number; daCham: number; choXacNhan: number };
type XungDot = {
  soPhieu: string; maHV: string; hoTen: string; maDV: string; lanKT: number; maBan: string | null; trangThai: string;
  thoiDiemXacNhan: string | null; giamKhao: string | null; diemTB: number | null;
};
type GS = {
  dot: { soKH: string; tuNgay: string; denNgay: string };
  dsDot: Array<{ soKH: string; nhan: string }>;
  tomTat: { tongBan: number; trucTuyen: number; ngoaiTuyen: number; matKetNoi: number; hong: number; choDongBo: number; xungDot: number };
  ban: Ban[];
  nhatKy: NhatKy[];
  tienDoDaiDoi: TienDo[];
  xungDot: XungDot[];
  coTheXuLyXungDot: boolean;
  capNhatLuc: string;
};

/** 4 trạng thái bàn (mục 7): Trực tuyến xanh, Ngoại tuyến xám, Mất kết nối đỏ, Hỏng đỏ đậm. */
function TrangThaiBan({ tt }: { tt: string }) {
  if (tt === "Hỏng") return <span className="inline-flex items-center rounded-full bg-red-800 px-2 py-0.5 text-xs font-medium text-white">Hỏng</span>;
  const mau = tt === "Trực tuyến" ? "xanh" : tt === "Mất kết nối" ? "do" : "xam";
  return <StatusBadge mau={mau}>{tt}</StatusBadge>;
}

const gio = (s: string | null, trong = "Chưa đồng bộ") => (s ? `${s.slice(11, 16)} ${s.slice(8, 10)}/${s.slice(5, 7)}` : trong);

function OSo({ nhan, giaTri, mau, phu }: { nhan: string; giaTri: number | string; mau?: "xanh" | "do"; phu?: string }) {
  const k = mau === "xanh" ? "text-green-700" : mau === "do" ? "text-red-700" : "text-slate-900";
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className={`text-3xl font-semibold tabular-nums ${k}`}>{giaTri}</div>
      <div className="mt-1 text-sm text-slate-600">{nhan}</div>
      {phu && <div className="mt-0.5 text-xs text-slate-600">{phu}</div>}
    </div>
  );
}

function TienDoDaiDoi({ ds }: { ds: TienDo[] }) {
  return (
    <Card tieuDe="Tiến độ chấm theo đại đội">
      <ul className="space-y-2.5">
        {ds.map((d) => {
          const pt = d.duKiemTra ? Math.round((d.daCham / d.duKiemTra) * 100) : 0;
          return (
            <li key={d.maDV} className="grid grid-cols-[3.5rem_1fr_9rem] items-center gap-3 text-sm">
              <span className="font-medium">{d.maDV}</span>
              <span className="h-3 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={pt} aria-valuemin={0} aria-valuemax={100} aria-label={`${d.tenDV}: đã chấm ${d.daCham}/${d.duKiemTra}`}>
                <span className={`block h-full rounded-full ${pt >= 100 ? "bg-green-600" : "bg-blue-700"}`} style={{ width: `${pt}%` }} />
              </span>
              <span className="text-right tabular-nums text-slate-700">
                {d.duKiemTra ? `${d.daCham}/${d.duKiemTra}` : "chưa có danh sách"}
                {d.choXacNhan > 0 && <span className="ml-1 text-amber-800">· {d.choXacNhan} chờ</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export default function GiamSat() {
  const [soKH, setSoKH] = useState("");
  const [gs, setGs] = useState<GS | null>(null);
  const [loi, setLoi] = useState<string | null>(null);

  const tai = useCallback(() => {
    api<GS>(`/giam-sat${soKH ? `?soKH=${encodeURIComponent(soKH)}` : ""}`)
      .then((d) => {
        setGs(d);
        setLoi(null);
      })
      .catch((e: Error) => setLoi(e.message));
  }, [soKH]);
  useEffect(tai, [tai]);
  useEffect(() => {
    const id = setInterval(tai, 30_000);
    return () => clearInterval(id);
  }, [tai]);

  if (loi) return <EmptyState tieuDe="Không tải được trang giám sát" moTa={loi} />;
  if (!gs) return <p className="text-slate-600">Đang tải...</p>;
  const t = gs.tomTat;

  return (
    <>
      <PageHeader
        tieuDe="Giám sát bàn chấm"
        moTa={`Bàn chấm gửi lô phiếu đã xác nhận về máy chủ. Cập nhật lúc ${gs.capNhatLuc.slice(11, 19)}, tự làm mới mỗi 30 giây.`}
        maBaoCao="ISR-S"
        phu={
          <label className="flex items-center gap-2 text-sm text-slate-700">
            Đợt
            <select className={`${kieuInput} w-auto py-1.5 text-sm`} value={gs.dot.soKH} onChange={(e) => setSoKH(e.target.value)}>
              {gs.dsDot.map((d) => <option key={d.soKH} value={d.soKH}>{d.nhan}</option>)}
            </select>
          </label>
        }
      />
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <OSo nhan="Tổng số bàn" giaTri={t.tongBan} phu={t.ngoaiTuyen ? `${t.ngoaiTuyen} ngoại tuyến` : undefined} />
          <OSo nhan="Trực tuyến" giaTri={t.trucTuyen} mau="xanh" />
          <OSo nhan="Mất kết nối hoặc hỏng" giaTri={t.matKetNoi + t.hong} mau={t.matKetNoi + t.hong ? "do" : undefined} phu={t.choDongBo ? `${t.choDongBo} phiếu chờ đồng bộ` : undefined} />
          <OSo nhan="Phiếu xung đột" giaTri={t.xungDot} mau={t.xungDot ? "do" : undefined} />
        </div>

        <TienDoDaiDoi ds={gs.tienDoDaiDoi} />

        <div className="grid gap-4 lg:grid-cols-2">
          <Card tieuDe="Trạng thái bàn chấm">
            <DataTable
              khoa={(b) => b.maBan}
              dong={gs.ban}
              cot={[
                { tieuDe: "Bàn", o: (b) => <b>{b.maBan}</b> },
                { tieuDe: "Bãi", o: (b) => <span className="whitespace-nowrap">{b.tenBai ?? b.maBai}</span> },
                { tieuDe: "Trạng thái", o: (b) => <TrangThaiBan tt={b.trangThai} /> },
                { tieuDe: "Lần đồng bộ cuối", o: (b) => <span className="whitespace-nowrap tabular-nums">{gio(b.lanDongBoCuoi)}</span> },
                { tieuDe: "Phiếu", o: (b) => b.soPhieu, canPhai: true },
                { tieuDe: "Chờ gửi", o: (b) => (b.soChoDongBo ? <span className="font-semibold text-red-700">{b.soChoDongBo}</span> : 0), canPhai: true },
              ]}
            />
          </Card>
          <Card tieuDe="Nhật ký bàn">
            <DataTable
              khoa={(n) => n.maBan + n.thoiDiem}
              dong={gs.nhatKy.slice(0, 10)}
              trong="Chưa có bàn nào báo trạng thái"
              cot={[
                { tieuDe: "Bàn", o: (n) => n.maBan },
                { tieuDe: "Thời điểm", o: (n) => <span className="tabular-nums">{gio(n.thoiDiem)}</span> },
                { tieuDe: "Trạng thái", o: (n) => <TrangThaiBan tt={n.trangThai} /> },
                { tieuDe: "Chờ đồng bộ", o: (n) => n.soChoDongBo, canPhai: true },
              ]}
            />
          </Card>
        </div>

        <Card tieuDe="Phiếu xung đột" phai={t.xungDot > 0 && !gs.coTheXuLyXungDot ? <span className="text-xs text-slate-600">Chỉ xem: tổ trưởng chọn phiếu giữ lại trên bàn chấm</span> : undefined}>
          {gs.xungDot.length === 0 ? (
            <p className="text-sm text-slate-600">Không có phiếu xung đột. Hai bàn gửi phiếu cho cùng một học viên, cùng một lần kiểm tra thì phiếu hiện ở đây.</p>
          ) : (
            <DataTable
              khoa={(x) => x.soPhieu}
              dong={gs.xungDot}
              cot={[
                { tieuDe: "Học viên", o: (x) => `${x.maHV} · ${x.hoTen}` },
                { tieuDe: "Đơn vị", o: (x) => x.maDV },
                { tieuDe: "Lần", o: (x) => x.lanKT, canPhai: true },
                { tieuDe: "Số phiếu", o: (x) => x.soPhieu },
                { tieuDe: "Bàn", o: (x) => x.maBan ?? "–" },
                { tieuDe: "Giám khảo", o: (x) => x.giamKhao ?? "–" },
                { tieuDe: "Điểm TB phiếu", o: (x) => x.diemTB?.toFixed(2) ?? "–", canPhai: true },
                { tieuDe: "Xác nhận lúc", o: (x) => gio(x.thoiDiemXacNhan, "–") },
                { tieuDe: "Trạng thái", o: (x) => <StatusBadge mau={x.trangThai === "Đã xác nhận" ? "xanh" : x.trangThai === "Xung đột" ? "do" : "vang"}>{x.trangThai}</StatusBadge> },
              ]}
            />
          )}
        </Card>
      </div>
    </>
  );
}
