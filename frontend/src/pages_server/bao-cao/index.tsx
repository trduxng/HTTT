/**
 * MC-8 Báo cáo tổng hợp (PR-12: MB08 kết quả đợt & MB09 luyện tập tháng — ẩn khi HTTT_PHAM_VI=thu-nghiem).
 * Một màn cho cả hai mẫu, chọn qua bộ lọc, 1 nút chính "In báo cáo".
 */
import { useCallback, useEffect, useState } from "react";

import { api, LoiApi } from "../../shared/api";
import { Button, Card, DataTable, PageHeader, StatusBadge, kieuInput, type Cot } from "../../shared/ui";

type DongMB08 = {
  maDV: string;
  tenDV: string;
  quanSo: number;
  duKT: number;
  vang: number;
  daCoKetQua: number;
  gioi: number;
  kha: number;
  dat: number;
  khongDat: number;
  diemTBChung: number | null;
  tyLeDat: number;
  tyLeKhaGioi: number;
  tyLeDatKH: number | null;
  datChiTieu: boolean | null;
};

type PhucTraMB08 = {
  soDonNhan: number;
  soDonHopLe: number;
  soKhongXemXet: number;
  soChoPhucTra: number;
  soGiuNguyen: number;
  soDieuChinh: number;
};

type MB08Res = {
  dot: { soKH: string; namHoc: string; dotKT: number; tuNgay: string; denNgay: string };
  dsDot: Array<{ soKH: string; nhan: string }>;
  tongHop: { tongQuanSo: number; tongVang: number; tongKQ: number; tyLeDat: number; tyLeKhaGioi: number };
  donVi: DongMB08[];
  phucTra: PhucTraMB08;
};

type DongMB09 = {
  maDV: string;
  tenDV: string;
  soBuoiKH: number;
  soBuoiThucTe: number;
  soLuotKH: number;
  soLuotThucTe: number;
  soDatYeuCau: number;
  tongNhanXet: number;
  tyLeDatSauBuoi: number;
};

type MB09Res = {
  thang: string;
  donVi: DongMB09[];
  loiThuongGap: Array<{ maLoi: string; tenLoi: string; tenDT: string; soLan: number }>;
};

export default function BaoCaoTongHop() {
  const [mau, setMau] = useState<"mb08" | "mb09">("mb08");
  const [soKH, setSoKH] = useState("");
  const [thang, setThang] = useState(() => new Date().toISOString().slice(0, 7));

  const [mb08, setMb08] = useState<MB08Res | null>(null);
  const [mb09, setMb09] = useState<MB09Res | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);

  const tai = useCallback(async () => {
    setDangTai(true);
    setLoi(null);
    try {
      if (mau === "mb08") {
        const qs = soKH ? `?soKH=${encodeURIComponent(soKH)}` : "";
        setMb08(await api<MB08Res>(`/bao-cao/mb08${qs}`));
      } else {
        setMb09(await api<MB09Res>(`/bao-cao/mb09?thang=${encodeURIComponent(thang)}`));
      }
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không tải được báo cáo");
    } finally {
      setDangTai(false);
    }
  }, [mau, soKH, thang]);

  useEffect(() => {
    void tai();
  }, [tai]);

  const cotMB08: Cot<DongMB08>[] = [
    { tieuDe: "Đơn vị", o: (r) => <span className="font-medium text-slate-900">{r.tenDV} ({r.maDV})</span> },
    { tieuDe: "Quân số", o: (r) => r.quanSo, canPhai: true },
    { tieuDe: "Có KQ", o: (r) => r.daCoKetQua, canPhai: true },
    { tieuDe: "Vắng", o: (r) => r.vang, canPhai: true },
    { tieuDe: "Giỏi", o: (r) => r.gioi, canPhai: true },
    { tieuDe: "Khá", o: (r) => r.kha, canPhai: true },
    { tieuDe: "Đạt", o: (r) => r.dat, canPhai: true },
    { tieuDe: "Không đạt", o: (r) => r.khongDat, canPhai: true },
    { tieuDe: "Tỷ lệ đạt", o: (r) => `${r.tyLeDat}%`, canPhai: true },
    { tieuDe: "Khá/Giỏi", o: (r) => `${r.tyLeKhaGioi}%`, canPhai: true },
    {
      tieuDe: "So chỉ tiêu",
      o: (r) =>
        r.datChiTieu === null ? (
          <StatusBadge mau="xam">Chưa gán</StatusBadge>
        ) : r.datChiTieu ? (
          <StatusBadge mau="xanh">Đạt</StatusBadge>
        ) : (
          <StatusBadge mau="do">Chưa đạt</StatusBadge>
        ),
    },
  ];

  const cotMB09: Cot<DongMB09>[] = [
    { tieuDe: "Đơn vị", o: (r) => <span className="font-medium text-slate-900">{r.tenDV} ({r.maDV})</span> },
    { tieuDe: "Buổi KH / Thực tế", o: (r) => `${r.soBuoiKH} / ${r.soBuoiThucTe}`, canPhai: true },
    { tieuDe: "Lượt KH / Thực tế", o: (r) => `${r.soLuotKH} / ${r.soLuotThucTe}`, canPhai: true },
    { tieuDe: "Nhận xét", o: (r) => r.tongNhanXet, canPhai: true },
    { tieuDe: "Đạt sau buổi", o: (r) => `${r.tyLeDatSauBuoi}%`, canPhai: true },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        tieuDe="Báo cáo tổng hợp"
        moTa="Báo cáo tổng hợp kết quả kiểm tra theo đợt và Báo cáo tổng hợp luyện tập theo tháng"
        maBaoCao={mau === "mb08" ? "Báo cáo tổng hợp kết quả kiểm tra" : "Báo cáo tổng hợp luyện tập tháng"}
        nutChinh={
          <Button type="button" bien="chinh" onClick={() => window.print()} className="print:hidden">
            In báo cáo
          </Button>
        }
      />

      <Card className="print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Chọn mẫu báo cáo"
            value={mau}
            onChange={(e) => setMau(e.target.value as "mb08" | "mb09")}
            className={`${kieuInput} w-auto py-1.5 text-sm`}
          >
            <option value="mb08">Báo cáo tổng hợp kết quả kiểm tra</option>
            <option value="mb09">Báo cáo tổng hợp luyện tập tháng</option>
          </select>

          {mau === "mb08" && mb08 && (
            <select
              aria-label="Chọn đợt kiểm tra"
              value={mb08.dot.soKH}
              onChange={(e) => setSoKH(e.target.value)}
              className={`${kieuInput} w-auto py-1.5 text-sm`}
            >
              {mb08.dsDot.map((d) => (
                <option key={d.soKH} value={d.soKH}>
                  {d.nhan}
                </option>
              ))}
            </select>
          )}

          {mau === "mb09" && (
            <input
              type="month"
              value={thang}
              onChange={(e) => setThang(e.target.value)}
              className={`${kieuInput} w-auto py-1.5 text-sm`}
            />
          )}
        </div>
      </Card>

      {loi && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {loi}
        </div>
      )}

      {dangTai ? (
        <p className="text-sm text-slate-600">Đang tổng hợp báo cáo...</p>
      ) : mau === "mb08" && mb08 ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Card>
              <div className="text-xs text-slate-600">Tổng quân số</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{mb08.tongHop.tongQuanSo}</div>
            </Card>
            <Card>
              <div className="text-xs text-slate-600">Đã có kết quả</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{mb08.tongHop.tongKQ}</div>
            </Card>
            <Card>
              <div className="text-xs text-slate-600">Vắng (kiểm tra bù)</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-amber-800">{mb08.tongHop.tongVang}</div>
            </Card>
            <Card>
              <div className="text-xs text-slate-600">Tỷ lệ đạt chung</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-green-800">{mb08.tongHop.tyLeDat}%</div>
            </Card>
            <Card>
              <div className="text-xs text-slate-600">Tỷ lệ Khá / Giỏi</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums text-emerald-900">{mb08.tongHop.tyLeKhaGioi}%</div>
            </Card>
          </div>
          <Card tieuDe={`I. Kết quả kiểm tra theo đơn vị · Đợt ${mb08.dot.soKH}`}>
            <DataTable<DongMB08> cot={cotMB08} dong={mb08.donVi} khoa={(r) => r.maDV} />
          </Card>
          <Card tieuDe={`II. Tình hình phúc tra · Đợt ${mb08.dot.soKH}`}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-xs text-slate-600">Tổng đơn nhận</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{mb08.phucTra.soDonNhan}</div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-xs text-slate-600">Hợp lệ</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-emerald-800">{mb08.phucTra.soDonHopLe}</div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-xs text-slate-600">Không xem xét</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-slate-700">{mb08.phucTra.soKhongXemXet}</div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-xs text-slate-600">Chờ phúc tra</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-amber-800">{mb08.phucTra.soChoPhucTra}</div>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-xs text-slate-600">Giữ nguyên</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-slate-800">{mb08.phucTra.soGiuNguyen}</div>
              </div>
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                <div className="text-xs text-emerald-900">Điều chỉnh điểm</div>
                <div className="mt-1 text-xl font-semibold tabular-nums text-emerald-900">{mb08.phucTra.soDieuChinh}</div>
              </div>
            </div>
          </Card>
        </div>
      ) : mau === "mb09" && mb09 ? (
        <div className="space-y-4">
          <Card tieuDe={`Tình hình luyện tập tháng ${mb09.thang}`}>
            <DataTable<DongMB09> cot={cotMB09} dong={mb09.donVi} khoa={(r) => r.maDV} />
          </Card>
          <Card tieuDe="Lỗi động tác thường gặp trong tháng">
            {mb09.loiThuongGap.length === 0 ? (
              <p className="text-sm text-slate-600">Chưa ghi nhận lỗi nào trong tháng này.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {mb09.loiThuongGap.map((l) => (
                  <li key={l.maLoi} className="flex items-center justify-between border-b border-slate-100 pb-1">
                    <span>
                      <strong>{l.tenDT}</strong> — {l.tenLoi}
                    </span>
                    <span className="font-semibold tabular-nums">{l.soLan} lần</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
