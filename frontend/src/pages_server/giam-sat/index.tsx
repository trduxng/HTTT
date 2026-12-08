/**
 * MC-3 Giám sát bàn chấm (PR-06, ISR-S rút gọn).
 * - 4 thẻ số + tiến độ theo đại đội c1–c6 + bảng 4 bàn chấm + bảng phiếu xung đột.
 * - Tự làm mới mỗi 30 giây, không có nút chính trên đầu trang.
 * - Nhãn 100% tiếng Việt nghiệp vụ, không hiện tên bảng hay tên cột kỹ thuật.
 */
import { useCallback, useEffect, useState, type ChangeEvent } from "react";

import { api, LoiApi } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import { Button, Card, DataTable, Dialog, EmptyState, O, PageHeader, StatusBadge, kieuInput, type Cot, type MauTrangThai } from "../../shared/ui";

type ChiTietDiem = {
  maDT: string;
  thuTu: number;
  tenDT: string;
  diem: number;
  tenLoi: string | null;
};

type PhieuDoiChieu = {
  soPhieu: string;
  maBan: string | null;
  tenGiamKhao: string;
  tenToTruong: string | null;
  thoiDiemXacNhan: string | null;
  ngayCham: string;
  diemTB: number | null;
  chiTiet: ChiTietDiem[];
};

type DongXungDot = {
  soPhieu: string;
  maHV: string;
  hoTenHV: string;
  maDV: string;
  tenDV: string;
  lanKT: number;
  phieuXungDot: PhieuDoiChieu;
  phieuChinhThuc: PhieuDoiChieu | null;
};

type BanChamRow = {
  maBan: string;
  tenBai: string;
  diaDiem: string;
  trangThai: string;
  quaHanTinHieu: boolean;
  lanDongBoCuoi: string | null;
  tinHieuCuoi: string | null;
  soLuotChoDongBo: number;
  soPhieuDaNhan: number;
};

type TienDoRow = {
  maDV: string;
  tenDV: string;
  quanSo: number;
  duKiemTra: number;
  daCham: number;
};

type GiamSatRes = {
  dot: { soKH: string; namHoc: string; dotKT: number; tuNgay: string; denNgay: string };
  dsDot: Array<{ soKH: string; nhan: string }>;
  theSo: {
    tongDuKiemTra: number;
    daCham: number;
    banTrucTuyen: number;
    tongBan: number;
    xungDot: number;
    tongChoDongBo: number;
  };
  tienDoDaiDoi: TienDoRow[];
  banCham: BanChamRow[];
  phieuXungDot: DongXungDot[];
  capNhatLuc: string;
};

function mauTrangThaiBan(tt: string): MauTrangThai {
  if (tt === "Trực tuyến") return "xanh";
  if (tt === "Ngoại tuyến") return "xam";
  return "do";
}

function fmtGio(s: string | null): string {
  if (!s) return "Chưa có";
  return s.length >= 16 ? `${s.slice(11, 16)} · ${s.slice(8, 10)}/${s.slice(5, 7)}` : s;
}

export default function GiamSatBanCham() {
  const { co } = useAuth();
  const duocXuLy = co("BANCHAM.GIAMSAT");
  const [soKH, setSoKH] = useState("");
  const [data, setData] = useState<GiamSatRes | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

  const [dangChonXD, setDangChonXD] = useState<DongXungDot | null>(null);
  const [lyDo, setLyDo] = useState("");
  const [dangXuLy, setDangXuLy] = useState(false);
  const [dangNapUsb, setDangNapUsb] = useState(false);

  const tai = useCallback(
    async (imLang = false) => {
      if (!imLang) setDangTai(true);
      setLoi(null);
      try {
        const qs = soKH ? `?soKH=${encodeURIComponent(soKH)}` : "";
        const res = await api<GiamSatRes>(`/giam-sat${qs}`);
        setData(res);
      } catch (e) {
        setLoi(e instanceof LoiApi ? e.thongBao : "Không tải được dữ liệu giám sát bàn chấm");
      } finally {
        if (!imLang) setDangTai(false);
      }
    },
    [soKH],
  );

  useEffect(() => {
    void tai(false);
    const id = setInterval(() => void tai(true), 30_000);
    return () => clearInterval(id);
  }, [tai]);

  const nhapTepLoUsb = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setDangNapUsb(true);
    setLoi(null);
    setThongBao(null);
    try {
      const text = await file.text();
      const lo = JSON.parse(text) as Record<string, unknown>;
      const kq = await api<{ nhan: string[]; xungDot: string[]; tuChoi: Array<{ soPhieu: string; lyDo: string }>; vangDaCapNhat?: string[] }>(
        "/sync/batch",
        { method: "POST", body: lo },
      );
      setThongBao(
        `Đã nạp tệp lô USB: Nhận ${kq.nhan.length}, Vắng bù ${kq.vangDaCapNhat?.length ?? 0}, Xung đột ${kq.xungDot.length}, Từ chối ${kq.tuChoi.length}`,
      );
      await tai(true);
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : err instanceof Error ? err.message : "Không đọc được tệp lô JSON từ USB");
    } finally {
      setDangNapUsb(false);
    }
  };

  const guiXuLy = async (quyetDinh: "giu-hien-tai" | "thay-the") => {
    if (!dangChonXD) return;
    setDangXuLy(true);
    setLoi(null);
    setThongBao(null);
    try {
      await api(`/giam-sat/xung-dot/${encodeURIComponent(dangChonXD.soPhieu)}/xu-ly`, {
        method: "POST",
        body: { quyetDinh, lyDo: lyDo.trim() || undefined },
      });
      setThongBao(
        quyetDinh === "giu-hien-tai"
          ? `Đã giữ phiếu hiện tại và huỷ phiếu xung đột ${dangChonXD.soPhieu}`
          : `Đã thay thế bằng phiếu ${dangChonXD.soPhieu} làm phiếu chính thức`,
      );
      setDangChonXD(null);
      setLyDo("");
      await tai(true);
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không xử lý được phiếu xung đột");
    } finally {
      setDangXuLy(false);
    }
  };

  const cotBan: Cot<BanChamRow>[] = [
    { tieuDe: "Bàn", o: (r) => <span className="font-semibold text-slate-900">{r.maBan}</span> },
    {
      tieuDe: "Bãi kiểm tra",
      o: (r) => (
        <div>
          <div className="font-medium text-slate-800">{r.tenBai}</div>
          <div className="text-xs text-slate-500">{r.diaDiem}</div>
        </div>
      ),
    },
    {
      tieuDe: "Trạng thái",
      o: (r) => (
        <div className="flex items-center gap-2">
          <StatusBadge mau={mauTrangThaiBan(r.trangThai)}>{r.trangThai}</StatusBadge>
          {r.quaHanTinHieu && <span className="text-xs text-red-700">Quá 3 phút mất tín hiệu</span>}
        </div>
      ),
    },
    { tieuDe: "Lần đồng bộ cuối", o: (r) => <span className="tabular-nums text-slate-700">{fmtGio(r.lanDongBoCuoi)}</span> },
    {
      tieuDe: "Phiếu chờ gửi",
      o: (r) => (
        <span className={r.soLuotChoDongBo > 0 ? "font-semibold text-amber-800" : "text-slate-700"}>
          {r.soLuotChoDongBo}
        </span>
      ),
      canPhai: true,
    },
    { tieuDe: "Đã nhận", o: (r) => <span className="font-medium text-slate-900">{r.soPhieuDaNhan}</span>, canPhai: true },
  ];

  const cotXungDot: Cot<DongXungDot>[] = [
    {
      tieuDe: "Học viên",
      o: (r) => (
        <div>
          <div className="font-medium text-slate-900">{r.hoTenHV}</div>
          <div className="text-xs text-slate-500">
            {r.maHV} · {r.tenDV}
          </div>
        </div>
      ),
    },
    {
      tieuDe: "Phiếu chính thức hiện tại",
      o: (r) =>
        r.phieuChinhThuc ? (
          <div className="text-xs">
            <div className="font-semibold text-slate-800">
              {r.phieuChinhThuc.soPhieu} · {r.phieuChinhThuc.maBan ?? "–"}
            </div>
            <div className="text-slate-600">
              ĐTB: {r.phieuChinhThuc.diemTB?.toFixed(2) ?? "–"} · XN: {fmtGio(r.phieuChinhThuc.thoiDiemXacNhan)}
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-500">Không có</span>
        ),
    },
    {
      tieuDe: "Phiếu xung đột gửi sau",
      o: (r) => (
        <div className="text-xs">
          <div className="font-semibold text-red-800">
            {r.phieuXungDot.soPhieu} · {r.phieuXungDot.maBan ?? "–"}
          </div>
          <div className="text-slate-600">
            ĐTB: {r.phieuXungDot.diemTB?.toFixed(2) ?? "–"} · XN: {fmtGio(r.phieuXungDot.thoiDiemXacNhan)}
          </div>
        </div>
      ),
    },
    {
      tieuDe: "Thao tác",
      o: (r) =>
        duocXuLy ? (
          <Button
            type="button"
            className="px-3 py-1 text-xs"
            onClick={() => {
              setDangChonXD(r);
              setLyDo("");
            }}
          >
            So sánh &amp; xử lý
          </Button>
        ) : (
          <span className="text-xs text-slate-500">Trợ lý xử lý</span>
        ),
      canPhai: true,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        tieuDe="Giám sát bàn chấm"
        moTa={
          data
            ? `Theo dõi trực tiếp các bàn chấm và xử lý phiếu xung đột · Cập nhật ${data.capNhatLuc.slice(11, 19)} (tự làm mới 30 giây)`
            : "Theo dõi trực tiếp các bàn chấm và xử lý phiếu xung đột"
        }
        maBaoCao="ISR-S"
        chiXem={!duocXuLy}
        phu={
          <div className="flex flex-wrap items-center gap-2">
            {data && (
              <select
                aria-label="Chọn đợt kiểm tra"
                value={data.dot.soKH}
                onChange={(e) => setSoKH(e.target.value)}
                className={`${kieuInput} w-auto py-1.5 text-sm`}
              >
                {data.dsDot.map((d) => (
                  <option key={d.soKH} value={d.soKH}>
                    {d.nhan}
                  </option>
                ))}
              </select>
            )}
            <label className="inline-flex cursor-pointer items-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <span>{dangNapUsb ? "Đang nạp USB..." : "Nhập tệp lô USB"}</span>
              <input type="file" accept="application/json,.json" disabled={dangNapUsb} onChange={(e) => void nhapTepLoUsb(e)} className="hidden" />
            </label>
            <Button type="button" onClick={() => void tai(false)} disabled={dangTai}>
              {dangTai ? "Đang tải..." : "Làm mới"}
            </Button>
          </div>
        }
      />

      {loi && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {loi}
        </div>
      )}
      {thongBao && (
        <div role="status" className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
          {thongBao}
        </div>
      )}

      {!data ? (
        <p className="text-sm text-slate-600">Đang tải dữ liệu giám sát...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card>
              <div className="text-sm text-slate-600">Dự kiểm tra</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">{data.theSo.tongDuKiemTra}</div>
            </Card>
            <Card>
              <div className="text-sm text-slate-600">Đã chấm (đã xác nhận)</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums text-blue-900">
                {data.theSo.daCham}
                <span className="ml-1 text-base font-normal text-slate-500">/{data.theSo.tongDuKiemTra}</span>
              </div>
            </Card>
            <Card>
              <div className="text-sm text-slate-600">Bàn trực tuyến</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums text-green-800">
                {data.theSo.banTrucTuyen}
                <span className="ml-1 text-base font-normal text-slate-500">/{data.theSo.tongBan}</span>
              </div>
            </Card>
            <Card>
              <div className="text-sm text-slate-600">Phiếu xung đột</div>
              <div
                className={`mt-1 text-3xl font-semibold tabular-nums ${
                  data.theSo.xungDot > 0 ? "text-red-700" : "text-slate-900"
                }`}
              >
                {data.theSo.xungDot}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.25fr_1fr]">
            <Card tieuDe="Trạng thái 4 bàn chấm">
              <DataTable<BanChamRow> cot={cotBan} dong={data.banCham} khoa={(r) => r.maBan} />
            </Card>

            <Card tieuDe="Tiến độ chấm theo đại đội">
              <div className="space-y-3">
                {data.tienDoDaiDoi.map((dd) => {
                  const mauSo = dd.duKiemTra || dd.quanSo || 1;
                  const phanTram = Math.min(100, Math.round((dd.daCham / mauSo) * 100));
                  return (
                    <div key={dd.maDV}>
                      <div className="mb-1 flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-800">
                          {dd.tenDV} <span className="text-xs text-slate-500">({dd.maDV})</span>
                        </span>
                        <span className="tabular-nums text-slate-700">
                          {dd.daCham}/{dd.duKiemTra} <span className="text-xs text-slate-500">({phanTram}%)</span>
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-blue-700 transition-all"
                          style={{ width: `${phanTram}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          <Card
            tieuDe="Phiếu xung đột chờ xử lý"
            phai={
              data.phieuXungDot.length > 0 ? (
                <StatusBadge mau="do">{data.phieuXungDot.length} xung đột</StatusBadge>
              ) : (
                <StatusBadge mau="xanh">Không có xung đột</StatusBadge>
              )
            }
          >
            {data.phieuXungDot.length === 0 ? (
              <EmptyState
                tieuDe="Không có phiếu xung đột"
                moTa="Mọi phiếu chấm đồng bộ về máy chủ đều duy nhất theo học viên và lần kiểm tra."
              />
            ) : (
              <DataTable<DongXungDot> cot={cotXungDot} dong={data.phieuXungDot} khoa={(r) => r.soPhieu} />
            )}
          </Card>
        </>
      )}

      <Dialog
        mo={!!dangChonXD}
        tieuDe={dangChonXD ? `Đối chiếu xung đột · ${dangChonXD.hoTenHV} (${dangChonXD.maHV})` : ""}
        onDong={() => !dangXuLy && setDangChonXD(null)}
        chan={
          <>
            <Button type="button" disabled={dangXuLy} onClick={() => setDangChonXD(null)}>
              Đóng
            </Button>
            <Button type="button" bien="phu" disabled={dangXuLy} onClick={() => void guiXuLy("thay-the")}>
              Thay thế bằng phiếu xung đột
            </Button>
            <Button type="button" bien="chinh" disabled={dangXuLy} onClick={() => void guiXuLy("giu-hien-tai")}>
              Giữ phiếu hiện tại
            </Button>
          </>
        }
      >
        {dangChonXD && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-semibold uppercase text-slate-600">Phiếu chính thức</div>
                {dangChonXD.phieuChinhThuc ? (
                  <div className="mt-1 space-y-1 text-xs text-slate-700">
                    <div className="font-semibold text-slate-900">{dangChonXD.phieuChinhThuc.soPhieu}</div>
                    <div>Bàn: {dangChonXD.phieuChinhThuc.maBan ?? "–"}</div>
                    <div>Giám khảo: {dangChonXD.phieuChinhThuc.tenGiamKhao}</div>
                    <div>Tổ trưởng: {dangChonXD.phieuChinhThuc.tenToTruong ?? "–"}</div>
                    <div>Xác nhận: {fmtGio(dangChonXD.phieuChinhThuc.thoiDiemXacNhan)}</div>
                    <div className="font-semibold text-blue-900">
                      ĐTB: {dangChonXD.phieuChinhThuc.diemTB?.toFixed(2) ?? "–"}
                    </div>
                  </div>
                ) : (
                  <div className="mt-1 text-xs text-slate-500">Không tìm thấy</div>
                )}
              </div>

              <div className="rounded-md border border-red-200 bg-red-50 p-3">
                <div className="text-xs font-semibold uppercase text-red-700">Phiếu xung đột</div>
                <div className="mt-1 space-y-1 text-xs text-slate-700">
                  <div className="font-semibold text-red-900">{dangChonXD.phieuXungDot.soPhieu}</div>
                  <div>Bàn: {dangChonXD.phieuXungDot.maBan ?? "–"}</div>
                  <div>Giám khảo: {dangChonXD.phieuXungDot.tenGiamKhao}</div>
                  <div>Tổ trưởng: {dangChonXD.phieuXungDot.tenToTruong ?? "–"}</div>
                  <div>Xác nhận: {fmtGio(dangChonXD.phieuXungDot.thoiDiemXacNhan)}</div>
                  <div className="font-semibold text-red-900">
                    ĐTB: {dangChonXD.phieuXungDot.diemTB?.toFixed(2) ?? "–"}
                  </div>
                </div>
              </div>
            </div>

            <div className="max-h-48 overflow-y-auto rounded border border-slate-200">
              <table className="min-w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
                    <th className="px-2 py-1.5">Động tác</th>
                    <th className="px-2 py-1.5 text-right">Chính thức</th>
                    <th className="px-2 py-1.5 text-right">Xung đột</th>
                  </tr>
                </thead>
                <tbody>
                  {dangChonXD.phieuXungDot.chiTiet.map((ct) => {
                    const diemChinh = dangChonXD.phieuChinhThuc?.chiTiet.find((x) => x.maDT === ct.maDT)?.diem;
                    const lech = diemChinh !== undefined && diemChinh !== ct.diem;
                    return (
                      <tr key={ct.maDT} className={`border-b border-slate-100 ${lech ? "bg-amber-50" : ""}`}>
                        <td className="px-2 py-1">
                          {ct.thuTu}. {ct.tenDT}
                        </td>
                        <td className="px-2 py-1 text-right tabular-nums">{diemChinh ?? "–"}</td>
                        <td className="px-2 py-1 text-right font-medium tabular-nums">{ct.diem}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <O nhan="Căn cứ / ghi chú xử lý">
              <input
                value={lyDo}
                onChange={(e) => setLyDo(e.target.value)}
                placeholder="Ví dụ: Giữ phiếu xác nhận sớm hơn theo biên bản tổ trưởng"
                className={kieuInput}
              />
            </O>
          </div>
        )}
      </Dialog>
    </div>
  );
}
