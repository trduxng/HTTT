/**
 * MC-6 Xét đơn phúc tra (MH02, PR-10). Chỉ trợ lý (PHUCTRA.XET); ẩn khi HTTT_PHAM_VI=thu-nghiem.
 * Trái: danh sách đơn theo trạng thái. Phải: chi tiết đơn, kết quả bảng quyết định R0–R3, ô điểm chấm lại, nút lập MB05.
 * Mỗi lúc chỉ một nút chính: Xét lại (đơn Không xem xét chưa trả lời) hoặc Lập phiếu MB05.
 */
import { useCallback, useEffect, useState } from "react";

import { LoiApi, api } from "../../shared/api";
import { Button, Card, DataTable, EmptyState, O, PageHeader, StatusBadge, kieuInput, type MauTrangThai } from "../../shared/ui";

type Dong = {
  soDon: string; soKH: string; maHV: string; hoTen: string; maDV: string; ngayNop: string; trangThai: string;
  lyDoKhongXet: string | null; dongTac: string; soPTL: string | null; ketLuan: string | null;
};
type QuyTac = { ma: string; noiDung: string; dat: boolean; chiTiet?: string };
type ChiTiet = {
  don: { soDon: string; soKH: string; ngayNop: string; xacNhanDonVi: string; trangThai: string; lyDoKhongXet: string | null };
  dot: { soKH: string; hanPhucTra: string };
  hocVien: { maHV: string; hoTen: string; donVi: string };
  ketQua: null | { diemTB: number; xepLoai: string; trangThaiDuyet: string };
  giamKhaoLan1: null | { maCB: string; hoTen: string };
  dongTac: Array<{ maDT: string; tenDT: string; diemToiDa: number; lyDo: string; diemCongBo: number | null; diemMoi: number | null }>;
  quyTac: QuyTac[] | null;
  phieuTraLoi: null | { soPTL: string; ngayLap: string; ketLuan: string; giamKhaoPhucTra: string | null };
};

const ngay = (s?: string | null) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "–");
const mau = (tt: string, kl: string | null): MauTrangThai =>
  kl === "Điều chỉnh" ? "lam" : tt === "Chờ phúc tra" ? "vang" : tt === "Không xem xét" ? "do" : "xanh";
const nhanTT = (r: Pick<Dong, "trangThai" | "ketLuan">) => (r.ketLuan ? `${r.trangThai} · ${r.ketLuan}` : r.trangThai);
const BO_LOC = ["", "Chờ phúc tra", "Không xem xét", "Đã xử lý"];

function ChiTietDon({ soDon, onXong }: { soDon: string; onXong: () => void }) {
  const [d, setD] = useState<ChiTiet | null>(null);
  const [gk, setGk] = useState<Array<{ maCB: string; hoTen: string }>>([]);
  const [maCB, setMaCB] = useState("");
  const [diem, setDiem] = useState<Record<string, string>>({});
  const [xacNhan, setXacNhan] = useState("");
  const [tb, setTb] = useState<{ loai: "ok" | "loi"; nd: string } | null>(null);
  const [dangChay, setDangChay] = useState(false);

  const tai = useCallback(() => {
    api<ChiTiet>(`/phuc-tra/don/${encodeURIComponent(soDon)}`).then((x) => {
      setD(x);
      setDiem({});
      setXacNhan(x.don.xacNhanDonVi === "Chưa xác nhận" ? "" : x.don.xacNhanDonVi);
    });
    api<Array<{ maCB: string; hoTen: string }>>(`/phuc-tra/don/${encodeURIComponent(soDon)}/giam-khao`).then(setGk).catch(() => setGk([]));
  }, [soDon]);
  useEffect(() => {
    setTb(null);
    tai();
  }, [tai]);

  const chay = async (duongDan: string, body: unknown, xong: (r: Record<string, unknown>) => string) => {
    setDangChay(true);
    setTb(null);
    try {
      const r = await api<Record<string, unknown>>(duongDan, { body });
      setTb({ loai: "ok", nd: xong(r) });
      tai();
      onXong();
    } catch (e) {
      setTb({ loai: "loi", nd: e instanceof LoiApi ? e.thongBao : String(e) });
    } finally {
      setDangChay(false);
    }
  };

  if (!d) return <Card><p className="text-slate-600">Đang tải...</p></Card>;
  const coPhieu = !!d.phieuTraLoi;
  const choPhucTra = d.don.trangThai === "Chờ phúc tra" && !coPhieu;
  const khongXet = d.don.trangThai === "Không xem xét" && !coPhieu;
  const duDiem = d.dongTac.every((x) => diem[x.maDT] !== undefined && diem[x.maDT] !== "");
  const url = `/phuc-tra/don/${encodeURIComponent(soDon)}`;

  return (
    <Card
      tieuDe={`Đơn ${d.don.soDon}`}
      phai={<StatusBadge mau={mau(d.don.trangThai, d.phieuTraLoi?.ketLuan ?? null)}>{nhanTT({ trangThai: d.don.trangThai, ketLuan: d.phieuTraLoi?.ketLuan ?? null })}</StatusBadge>}
    >
      <dl className="mb-4 grid grid-cols-[9rem_1fr] gap-y-1 text-sm">
        <dt className="text-slate-600">Học viên</dt><dd>{d.hocVien.hoTen} · {d.hocVien.maHV} · {d.hocVien.donVi}</dd>
        <dt className="text-slate-600">Đợt · hạn phúc tra</dt><dd>{d.dot.soKH} · {ngay(d.dot.hanPhucTra)}</dd>
        <dt className="text-slate-600">Ngày nộp</dt><dd>{ngay(d.don.ngayNop)}</dd>
        <dt className="text-slate-600">Xác nhận đơn vị</dt><dd>{d.don.xacNhanDonVi}</dd>
        <dt className="text-slate-600">Kết quả đã công bố</dt><dd>{d.ketQua ? `${d.ketQua.diemTB.toFixed(2)} · ${d.ketQua.xepLoai} (${d.ketQua.trangThaiDuyet})` : "Chưa có"}</dd>
        <dt className="text-slate-600">Giám khảo lần 1</dt><dd>{d.giamKhaoLan1?.hoTen ?? "–"}</dd>
      </dl>

      {d.quyTac && (
        <div className="mb-4">
          <div className="mb-1 text-sm font-medium text-slate-700">Bảng quyết định tiếp nhận đơn</div>
          <ul className="space-y-1 text-sm">
            {d.quyTac.map((q) => (
              <li key={q.ma} className="flex items-start gap-2">
                <StatusBadge mau={q.dat ? "xanh" : "do"}>{q.dat ? "Đạt" : "Không"}</StatusBadge>
                <span>{q.noiDung}{q.chiTiet ? <span className="text-slate-600"> ({q.chiTiet})</span> : null}</span>
              </li>
            ))}
          </ul>
          {d.don.lyDoKhongXet && <p className="mt-2 text-sm text-red-700">Lý do không xem xét: {d.don.lyDoKhongXet}</p>}
        </div>
      )}

      <table className="mb-4 w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-slate-600">
            <th className="py-1 font-medium">Động tác</th><th className="py-1 font-medium">Lý do đề nghị</th>
            <th className="py-1 text-right font-medium">Đã công bố</th><th className="py-1 text-right font-medium">Sau phúc tra</th>
          </tr>
        </thead>
        <tbody>
          {d.dongTac.map((x) => (
            <tr key={x.maDT} className="border-b border-slate-100">
              <td className="py-1">{x.tenDT}</td>
              <td className="py-1 text-slate-700">{x.lyDo}</td>
              <td className="py-1 text-right tabular-nums">{x.diemCongBo ?? "–"}</td>
              <td className="py-1 text-right">
                {choPhucTra ? (
                  <input
                    type="number" min={0} max={x.diemToiDa} step={0.5} aria-label={`Điểm sau phúc tra ${x.tenDT}`}
                    className={`${kieuInput} w-20 py-1 text-right`} value={diem[x.maDT] ?? ""}
                    onChange={(e) => setDiem({ ...diem, [x.maDT]: e.target.value })}
                  />
                ) : (
                  <span className="tabular-nums">{x.diemMoi ?? "–"}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {choPhucTra && (
        <div className="space-y-3">
          <O nhan="Giám khảo phúc tra (khác giám khảo lần 1)">
            <select className={kieuInput} value={maCB} onChange={(e) => setMaCB(e.target.value)}>
              <option value="">Chọn giám khảo</option>
              {gk.map((g) => <option key={g.maCB} value={g.maCB}>{g.hoTen} ({g.maCB})</option>)}
            </select>
          </O>
          <Button
            bien="chinh" disabled={dangChay || !maCB || !duDiem}
            onClick={() => chay(`${url}/phieu-tra-loi`, { maCBPhucTra: maCB, diemMoi: d.dongTac.map((x) => ({ maDT: x.maDT, diem: Number(diem[x.maDT]) })) },
              (r) => `Đã lập ${r.soPTL}: ${r.ketLuan}`)}
          >
            Lập phiếu trả lời MB05
          </Button>
        </div>
      )}

      {khongXet && (
        <div className="space-y-3">
          <O nhan="Xác nhận của chỉ huy đơn vị (họ tên người ký)">
            <input className={kieuInput} value={xacNhan} onChange={(e) => setXacNhan(e.target.value)} />
          </O>
          <div className="flex flex-wrap gap-2">
            <Button bien="chinh" disabled={dangChay} onClick={() => chay(`${url}/phieu-tra-loi`, {}, (r) => `Đã lập ${r.soPTL}: Không xem xét`)}>
              Lập phiếu trả lời MB05
            </Button>
            <Button disabled={dangChay} onClick={() => chay(`${url}/xet`, { xacNhanDonVi: xacNhan }, (r) => `Xét lại: ${r.trangThai}`)}>Xét lại đơn</Button>
          </div>
        </div>
      )}

      {coPhieu && (
        <p className="text-sm">
          Phiếu {d.phieuTraLoi!.soPTL} ngày {ngay(d.phieuTraLoi!.ngayLap)}, kết luận <b>{d.phieuTraLoi!.ketLuan}</b>
          {d.phieuTraLoi!.giamKhaoPhucTra ? `, giám khảo phúc tra ${d.phieuTraLoi!.giamKhaoPhucTra}` : ""}.{" "}
          <a className="text-blue-700 underline" href={`/api${url}/in`} target="_blank" rel="noreferrer">In MB05</a>
        </p>
      )}
      {tb && <p className={`mt-3 text-sm ${tb.loai === "ok" ? "text-green-700" : "text-red-700"}`} role="status">{tb.nd}</p>}
    </Card>
  );
}

export default function PhucTra() {
  const [loc, setLoc] = useState("Chờ phúc tra");
  const [ds, setDs] = useState<Dong[] | null>(null);
  const [chon, setChon] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);

  const tai = useCallback(() => {
    api<Dong[]>(`/phuc-tra/don${loc ? `?trangThai=${encodeURIComponent(loc)}` : ""}`).then(setDs).catch((e: Error) => setLoi(e.message));
  }, [loc]);
  useEffect(tai, [tai]);

  if (loi) return <EmptyState tieuDe="Không tải được đơn phúc tra" moTa={loi} />;
  return (
    <div>
      <PageHeader tieuDe="Xét đơn phúc tra" maBaoCao="MB04 · MB05" moTa="Xét đơn theo bảng quyết định, ghi điểm giám khảo phúc tra chấm lại và lập phiếu trả lời." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card
          tieuDe="Đơn đề nghị"
          phai={
            <select className={`${kieuInput} w-auto py-1 text-sm`} value={loc} onChange={(e) => setLoc(e.target.value)} aria-label="Lọc trạng thái">
              {BO_LOC.map((x) => <option key={x} value={x}>{x || "Tất cả"}</option>)}
            </select>
          }
        >
          {!ds ? (
            <p className="text-slate-600">Đang tải...</p>
          ) : (
            <DataTable<Dong>
              khoa={(r) => r.soDon}
              dong={ds}
              trong="Không có đơn nào"
              onChon={(r) => setChon(r.soDon)}
              cot={[
                { tieuDe: "Số đơn", o: (r) => <span className={r.soDon === chon ? "font-semibold" : ""}>{r.soDon}</span> },
                { tieuDe: "Học viên", o: (r) => <>{r.hoTen}<div className="text-xs text-slate-600">{r.maHV} · {r.maDV}</div></> },
                { tieuDe: "Động tác", o: (r) => r.dongTac },
                { tieuDe: "Trạng thái", o: (r) => <StatusBadge mau={mau(r.trangThai, r.ketLuan)}>{nhanTT(r)}</StatusBadge> },
              ]}
            />
          )}
        </Card>
        {chon ? <ChiTietDon soDon={chon} onXong={tai} /> : <EmptyState tieuDe="Chọn một đơn" moTa="Bấm vào một dòng để xem đơn và xử lý." />}
      </div>
    </div>
  );
}
