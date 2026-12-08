/**
 * MC-5 Kết quả của tôi: một trang, không thanh bên; mã học viên lấy từ phiên.
 * PR-10 (chỉ khi HTTT_PHAM_VI=day-du): cột Phúc tra, điểm sau phúc tra, nút "Đề nghị phúc tra" mở hộp thoại nộp đơn MB04.
 */
import { useCallback, useEffect, useState } from "react";

import { LoiApi, api } from "../../shared/api";
import { Button, Card, DataTable, Dialog, EmptyState, O, PageHeader, StatusBadge, kieuInput } from "../../shared/ui";

type DongTac = {
  maDT?: string; thuTu: number; tenDT: string; diemToiDa: number; diem: number | null; loiChinh: string | null;
  diemSauPhucTra?: number | null; phucTra?: string | null; coTheDeNghi?: boolean;
};
type KQ = {
  hocVien: { maHV: string; hoTen: string; donVi: string };
  dsDot: Array<{ soKH: string; namHoc: string; dotKT: number }>;
  phucTra?: { hanPhucTra: string; conHan: boolean };
  ketQua: null | { soKH: string; diemTB: number; xepLoai: string; phaiKTLai: string; ngayDuyet: string; maBan: string | null; ngayCham: string | null; dongTac: DongTac[] };
};
const fmtNgay = (s?: string | null) => (s ? s.split("-").reverse().join("/") : "–");

export default function KetQuaCuaToi() {
  const [soKH, setSoKH] = useState("");
  const [d, setD] = useState<KQ | null>(null);
  const [moDon, setMoDon] = useState<DongTac | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);
  const tai = useCallback(() => {
    api<KQ>(`/ket-qua/cua-toi${soKH ? `?soKH=${soKH}` : ""}`).then(setD).catch(() => setD(null));
  }, [soKH]);
  useEffect(tai, [tai]);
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
                {
                  tieuDe: "Điểm",
                  canPhai: true,
                  o: (r) =>
                    r.diem === null ? "–" : r.diemSauPhucTra != null ? (
                      <><s className="text-slate-500">{r.diem}</s> {r.diemSauPhucTra} / {r.diemToiDa}</>
                    ) : `${r.diem} / ${r.diemToiDa}`,
                },
                { tieuDe: "Lỗi chính", o: (r) => r.loiChinh ?? "Không" },
                ...(d.phucTra
                  ? [{
                      tieuDe: "Phúc tra",
                      o: (r: DongTac) =>
                        r.phucTra ? (
                          <StatusBadge mau={r.phucTra === "Chờ phúc tra" ? "vang" : r.phucTra === "Điều chỉnh" ? "lam" : "xanh"}>{r.phucTra}</StatusBadge>
                        ) : r.coTheDeNghi ? (
                          <Button onClick={() => setMoDon(r)}>Đề nghị phúc tra</Button>
                        ) : null,
                    }]
                  : []),
              ]}
            />
            {d.phucTra && (
              <p className="mt-2 text-xs text-slate-600">
                Hạn nộp đơn phúc tra: {fmtNgay(d.phucTra.hanPhucTra)}{d.phucTra.conHan ? "" : " (đã hết hạn)"}.
              </p>
            )}
            {thongBao && <p className="mt-2 text-sm text-slate-800" role="status">{thongBao}</p>}
          </Card>
        </div>
      )}
      {moDon && kq && (
        <HopThoaiDon
          soKH={kq.soKH}
          dongTac={moDon}
          onDong={() => setMoDon(null)}
          onXong={(tb) => {
            setMoDon(null);
            setThongBao(tb);
            tai();
          }}
        />
      )}
    </div>
  );
}

/** Hộp thoại nộp đơn MB04 cho một động tác; máy chủ áp bảng quyết định ngay và trả kết quả tiếp nhận. */
function HopThoaiDon({ soKH, dongTac, onDong, onXong }: { soKH: string; dongTac: DongTac; onDong: () => void; onXong: (tb: string) => void }) {
  const [lyDo, setLyDo] = useState("");
  const [xacNhan, setXacNhan] = useState("");
  const [loi, setLoi] = useState<string | null>(null);
  const [dangGui, setDangGui] = useState(false);
  const gui = async () => {
    setDangGui(true);
    setLoi(null);
    try {
      const r = await api<{ soDon: string; trangThai: string; lyDo: string | null }>("/phuc-tra/don", {
        body: { soKH, xacNhanDonVi: xacNhan, dongTac: [{ maDT: dongTac.maDT, lyDo }] },
      });
      onXong(r.trangThai === "Chờ phúc tra"
        ? `Đã nộp đơn ${r.soDon}. Đơn đang chờ phúc tra.`
        : `Đơn ${r.soDon} không được xem xét: ${r.lyDo ?? ""}.`);
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : String(e));
    } finally {
      setDangGui(false);
    }
  };
  return (
    <Dialog
      mo
      tieuDe={`Đề nghị phúc tra: ${dongTac.tenDT}`}
      onDong={onDong}
      chan={<><Button onClick={onDong}>Huỷ</Button><Button bien="chinh" disabled={dangGui || !lyDo.trim()} onClick={gui}>Nộp đơn</Button></>}
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-700">Điểm đã công bố: {dongTac.diem} / {dongTac.diemToiDa}. Mỗi động tác chỉ được phúc tra một lần trong đợt.</p>
        <O nhan="Lý do đề nghị"><textarea className={kieuInput} rows={3} value={lyDo} onChange={(e) => setLyDo(e.target.value)} /></O>
        <O nhan="Chỉ huy đơn vị đã ký xác nhận (họ tên)"><input className={kieuInput} value={xacNhan} onChange={(e) => setXacNhan(e.target.value)} /></O>
        {loi && <p className="text-sm text-red-700" role="alert">{loi}</p>}
      </div>
    </Dialog>
  );
}
