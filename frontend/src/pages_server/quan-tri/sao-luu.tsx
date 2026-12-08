/** Thẻ Sao lưu & toàn vẹn: sao lưu ngay, danh sách bản sao, quét MaKiemTra (TH2), nhật ký thay đổi có kiểm chuỗi băm. */
import { useCallback, useEffect, useState } from "react";

import { api } from "../../shared/api";
import { Button, Card, DataTable, StatusBadge } from "../../shared/ui";

type BanSao = { tep: string; kichThuoc: number; luc: string };
type Quet = {
  quetLuc: string; hopLe: boolean; soPhieuQuet: number; soKetQuaQuet: number;
  phieuLech: Array<{ soPhieu: string; soKH: string; maHV: string; lanKT: number }>;
  ketQuaLech: Array<{ soKH: string; maHV: string; diemTB: number }>;
  chuoiThayDoi: { hopLe: boolean; tong: number; dongLoi: number[] };
};
type TD = {
  kiemChuoi: { hopLe: boolean; tong: number; dongLoi: number[] };
  dong: Array<{ maTD: number; thoiDiem: string; tenBang: string; khoa: string; truong: string; cu: string | null; moi: string | null; nguoi: string | null; canCu: string | null }>;
};
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

export default function SaoLuu() {
  const [ds, setDs] = useState<BanSao[]>([]);
  const [quet, setQuet] = useState<Quet | null>(null);
  const [td, setTd] = useState<TD | null>(null);
  const [dang, setDang] = useState<"" | "sao-luu" | "quet">("");
  const [tb, setTb] = useState<{ ok: boolean; nd: string } | null>(null);

  const tai = useCallback(() => {
    api<BanSao[]>("/quan-tri/sao-luu").then(setDs).catch(() => undefined);
    api<TD>("/quan-tri/nhat-ky-thay-doi").then(setTd).catch(() => undefined);
  }, []);
  useEffect(tai, [tai]);

  const saoLuu = async () => {
    setDang("sao-luu");
    try {
      const r = await api<BanSao>("/quan-tri/sao-luu", { body: {} });
      setTb({ ok: true, nd: `Đã sao lưu ${r.tep} (${mb(r.kichThuoc)}).` });
      tai();
    } catch (e) {
      setTb({ ok: false, nd: (e as Error).message });
    } finally {
      setDang("");
    }
  };
  const quetNgay = async () => {
    setDang("quet");
    try {
      setQuet(await api<Quet>("/quan-tri/quet-toan-ven", { body: {} }));
      tai();
    } finally {
      setDang("");
    }
  };

  return (
    <div className="space-y-4">
      {tb && <p role="status" className={`rounded-md px-3 py-2 text-sm ${tb.ok ? "bg-green-50 text-green-900" : "bg-red-50 text-red-800"}`}>{tb.nd}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card tieuDe="Sao lưu" phai={<Button bien="chinh" onClick={saoLuu} disabled={!!dang}>{dang === "sao-luu" ? "Đang sao lưu..." : "Sao lưu ngay"}</Button>}>
          <DataTable
            khoa={(b) => b.tep}
            dong={ds.slice(0, 8)}
            trong="Chưa có bản sao lưu nào"
            cot={[
              { tieuDe: "Tệp", o: (b) => <span className="font-mono text-xs">{b.tep}</span> },
              { tieuDe: "Lúc", o: (b) => <span className="whitespace-nowrap tabular-nums">{b.luc}</span> },
              { tieuDe: "Dung lượng", o: (b) => mb(b.kichThuoc), canPhai: true },
            ]}
          />
          <p className="mt-3 text-xs text-slate-600">
            Phục hồi không làm trên web. Dừng máy chủ rồi chạy <code className="rounded bg-slate-100 px-1">npm run phuc-hoi -- &lt;tên tệp&gt;</code> trong thư mục backend; bản đang dùng được giữ lại trước khi ghi đè.
          </p>
        </Card>

        <Card tieuDe="Quét toàn vẹn dữ liệu" phai={<Button bien="chinh" onClick={quetNgay} disabled={!!dang}>{dang === "quet" ? "Đang quét..." : "Quét ngay"}</Button>}>
          {!quet ? (
            <p className="text-sm text-slate-600">Tính lại mã kiểm tra SHA-256 của mọi phiếu chấm và kết quả, so với giá trị đã lưu, và kiểm chuỗi băm nhật ký thay đổi.</p>
          ) : (
            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-2">
                <StatusBadge mau={quet.hopLe ? "xanh" : "do"}>{quet.hopLe ? "Toàn vẹn" : "Phát hiện sai lệch"}</StatusBadge>
                <span className="text-slate-600">lúc {quet.quetLuc}</span>
              </p>
              <ul className="space-y-1">
                <li>Phiếu chấm: {quet.soPhieuQuet} phiếu, <b className={quet.phieuLech.length ? "text-red-700" : ""}>{quet.phieuLech.length} lệch</b></li>
                <li>Kết quả: {quet.soKetQuaQuet} dòng, <b className={quet.ketQuaLech.length ? "text-red-700" : ""}>{quet.ketQuaLech.length} lệch</b></li>
                <li>Nhật ký thay đổi: {quet.chuoiThayDoi.tong} dòng, chuỗi băm <b className={quet.chuoiThayDoi.hopLe ? "" : "text-red-700"}>{quet.chuoiThayDoi.hopLe ? "liền mạch" : `đứt ở dòng ${quet.chuoiThayDoi.dongLoi.join(", ")}`}</b></li>
              </ul>
              {quet.phieuLech.length > 0 && (
                <div className="rounded-md bg-red-50 p-2 text-red-900">
                  Phiếu bị sửa ngoài hệ thống: {quet.phieuLech.slice(0, 10).map((p) => `${p.soPhieu} (${p.maHV})`).join(", ")}
                  {quet.phieuLech.length > 10 && ` và ${quet.phieuLech.length - 10} phiếu khác`}
                </div>
              )}
              {quet.ketQuaLech.length > 0 && (
                <div className="rounded-md bg-red-50 p-2 text-red-900">Kết quả bị sửa: {quet.ketQuaLech.slice(0, 10).map((k) => `${k.soKH}/${k.maHV}`).join(", ")}</div>
              )}
            </div>
          )}
        </Card>
      </div>

      <Card
        tieuDe="Nhật ký thay đổi"
        phai={td && <StatusBadge mau={td.kiemChuoi.hopLe ? "xanh" : "do"}>{td.kiemChuoi.hopLe ? `Chuỗi băm liền mạch · ${td.kiemChuoi.tong} dòng` : `Chuỗi băm đứt ở ${td.kiemChuoi.dongLoi.length} dòng`}</StatusBadge>}
      >
        <div className="max-h-[45vh] overflow-y-auto">
          <DataTable
            khoa={(r) => String(r.maTD)}
            dong={td?.dong ?? []}
            cot={[
              { tieuDe: "#", o: (r) => <span className={td?.kiemChuoi.dongLoi.includes(r.maTD) ? "font-semibold text-red-700" : ""}>{r.maTD}</span>, canPhai: true },
              { tieuDe: "Thời điểm", o: (r) => <span className="whitespace-nowrap tabular-nums">{r.thoiDiem}</span> },
              { tieuDe: "Bảng", o: (r) => r.tenBang },
              { tieuDe: "Bản ghi", o: (r) => r.khoa },
              { tieuDe: "Trường", o: (r) => r.truong },
              { tieuDe: "Cũ → mới", o: (r) => <span className="text-slate-700">{r.cu ?? "–"} → {r.moi ?? "–"}</span> },
              { tieuDe: "Người sửa", o: (r) => r.nguoi ?? "–" },
              { tieuDe: "Căn cứ", o: (r) => <span className="text-slate-600">{r.canCu ?? ""}</span> },
            ]}
          />
        </div>
      </Card>
    </div>
  );
}
