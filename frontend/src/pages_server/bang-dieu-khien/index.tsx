/**
 * MC-9 Bảng điều khiển DSS & ISR (PR-12, MH03 — ẩn khi HTTT_PHAM_VI=thu-nghiem).
 * Gộp: QD1–QD6, Cảnh báo DSS, Biểu đồ ISR-I (Chart.js cục bộ), Lấy mẫu đối chứng ISR-R (5% + > 2σ).
 */
import { BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, Tooltip } from "chart.js";
import { useCallback, useEffect, useRef, useState } from "react";

import { api, LoiApi } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import { Button, Card, DataTable, Dialog, EmptyState, O, PageHeader, StatusBadge, kieuInput, type Cot } from "../../shared/ui";

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

type PhanTichDT = { maDT: string; thuTu: number; tenDT: string; soLuot: number; soLoi: number; tyLeDatTB: number | null };
type CanhBaoRow = {
  maCanhBao: string;
  tenQT: string;
  mucDo: string;
  doiTuong: string;
  giaTri: number;
  thoiDiem: string;
  trangThai: string;
  quyetDinh: string | null;
};
type DoiChungRow = {
  maDC: string;
  soPhieu: string;
  maHV: string;
  hoTenHV: string;
  maBan: string | null;
  lyDoChon: string;
  ngayDoiChung: string;
  tenCBDoiChung: string;
};

type DssRes = {
  dot: { soKH: string; namHoc: string; dotKT: number };
  dsDot: Array<{ soKH: string; nhan: string }>;
  phanTichDongTac: PhanTichDT[];
  qd: {
    qd1: Array<{ maDV: string; tenDV: string; tong: number; tyLeDat: number | null; chiTieuDat: number; thapHonChiTieu: boolean }>;
    qd3: Array<{ maHV: string; hoTen: string; maDV: string; diemTB: number; soLoi: number; diemUuTien: number }>;
    qd4: Array<{ maCB: string; hoTen: string; soPhieu: number; diemTB: number; zScore: number; lechCao: boolean }>;
    qd6: string[];
  };
  canhBao: CanhBaoRow[];
  doiChung: DoiChungRow[];
};

function BieuDoIsrI({ ds }: { ds: PhanTichDT[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || ds.length === 0) return;
    const chart = new Chart(el, {
      type: "bar",
      data: {
        labels: ds.map((d) => `ĐT${d.thuTu}`),
        datasets: [
          { label: "Tỷ lệ đạt (%)", data: ds.map((d) => d.tyLeDatTB ?? 0), backgroundColor: "#1d4ed8" },
          { label: "Số lỗi ghi nhận", data: ds.map((d) => d.soLoi), backgroundColor: "#dc2626" },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true } },
      },
    });
    return () => chart.destroy();
  }, [ds]);
  return (
    <div className="h-64">
      <canvas ref={canvasRef} />
    </div>
  );
}

export default function BangDieuKhienDss() {
  const { co } = useAuth();
  // Trưởng phòng ĐT ghi quyết định xử lý cảnh báo; trợ lý lấy mẫu chấm đối chứng; Ban Giám đốc chỉ xem.
  const duocXuLy = co("DSS.XULY");
  const duocLayMau = co("DSS.DOICHUNG");
  const [soKH, setSoKH] = useState("");
  const [data, setData] = useState<DssRes | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [dangLayMau, setDangLayMau] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

  const [cbChon, setCbChon] = useState<CanhBaoRow | null>(null);
  const [quyetDinh, setQuyetDinh] = useState("");

  const tai = useCallback(async () => {
    setDangTai(true);
    setLoi(null);
    try {
      const qs = soKH ? `?soKH=${encodeURIComponent(soKH)}` : "";
      setData(await api<DssRes>(`/dss/tong-hop${qs}`));
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không tải được bảng điều khiển DSS/ISR");
    } finally {
      setDangTai(false);
    }
  }, [soKH]);

  useEffect(() => {
    void tai();
  }, [tai]);

  const layMauDoiChung = async () => {
    if (!data) return;
    setDangLayMau(true);
    setLoi(null);
    setThongBao(null);
    try {
      const kq = await api<{ soMauMoi: number }>("/dss/doi-chung/lay-mau", {
        method: "POST",
        body: { soKH: data.dot.soKH },
      });
      setThongBao(`Đã chọn mới ${kq.soMauMoi} phiếu vào danh sách đối chứng ISR-R`);
      await tai();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không lấy được mẫu đối chứng");
    } finally {
      setDangLayMau(false);
    }
  };

  const xuLyCanhBao = async () => {
    if (!cbChon || !quyetDinh.trim()) return;
    try {
      await api(`/dss/canh-bao/${encodeURIComponent(cbChon.maCanhBao)}/xu-ly`, {
        method: "POST",
        body: { quyetDinh: quyetDinh.trim() },
      });
      setCbChon(null);
      setQuyetDinh("");
      setThongBao("Đã ghi nhận xử lý cảnh báo");
      await tai();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không xử lý được cảnh báo");
    }
  };

  const cotCB: Cot<CanhBaoRow>[] = [
    {
      tieuDe: "Mức độ",
      o: (r) => <StatusBadge mau={r.mucDo === "Đỏ" ? "do" : r.mucDo === "Vàng" ? "vang" : "lam"}>{r.mucDo}</StatusBadge>,
    },
    { tieuDe: "Quy tắc cảnh báo", o: (r) => r.tenQT },
    { tieuDe: "Đối tượng", o: (r) => r.doiTuong },
    { tieuDe: "Giá trị", o: (r) => r.giaTri, canPhai: true },
    {
      tieuDe: "Trạng thái",
      o: (r) => <StatusBadge mau={r.trangThai === "Đã xử lý" ? "xanh" : "vang"}>{r.trangThai}</StatusBadge>,
    },
    {
      tieuDe: "Thao tác",
      o: (r) =>
        r.trangThai === "Mới" ? (
          duocXuLy ? (
            <Button type="button" className="px-2.5 py-1 text-xs" onClick={() => setCbChon(r)}>
              Xử lý
            </Button>
          ) : (
            <span className="text-xs text-slate-500">Chờ Trưởng phòng ĐT xử lý</span>
          )
        ) : (
          <span className="text-xs text-slate-600">{r.quyetDinh ?? "Đã xử lý"}</span>
        ),
      canPhai: true,
    },
  ];

  const cotDC: Cot<DoiChungRow>[] = [
    { tieuDe: "Mã mẫu", o: (r) => <span className="font-mono text-xs">{r.maDC}</span> },
    { tieuDe: "Số phiếu", o: (r) => r.soPhieu },
    { tieuDe: "Học viên", o: (r) => `${r.hoTenHV} (${r.maHV})` },
    { tieuDe: "Bàn", o: (r) => r.maBan ?? "–" },
    { tieuDe: "Lý do chọn", o: (r) => r.lyDoChon },
    { tieuDe: "Ngày chọn", o: (r) => r.ngayDoiChung },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        tieuDe="Bảng điều khiển DSS & ISR"
        moTa="Phân tích động tác (ISR-I), cảnh báo chỉ tiêu (QD1–QD6) và chọn mẫu đối chứng (ISR-R)"
        maBaoCao="MH03"
        chiXem={!duocXuLy && !duocLayMau}
        phu={
          data && (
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
          )
        }
        nutChinh={
          duocLayMau ? (
            <Button type="button" bien="chinh" disabled={dangLayMau || !data} onClick={() => void layMauDoiChung()}>
              {dangLayMau ? "Đang lấy mẫu..." : "Lấy mẫu đối chứng (5% + > 2σ)"}
            </Button>
          ) : null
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

      {dangTai || !data ? (
        <p className="text-sm text-slate-600">Đang phân tích dữ liệu...</p>
      ) : (
        <div className="space-y-4">
          {data.qd.qd6.length > 0 && (
            <Card tieuDe="Khuyến nghị hỗ trợ ra quyết định (QD6)">
              <ul className="space-y-1 text-sm text-slate-800">
                {data.qd.qd6.map((kn, i) => (
                  <li key={i}>• {kn}</li>
                ))}
              </ul>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card tieuDe="Phân tích 7 động tác (ISR-I)">
              <BieuDoIsrI ds={data.phanTichDongTac} />
            </Card>
            <Card tieuDe="Học viên ưu tiên luyện tập (QD3)">
              {data.qd.qd3.length === 0 ? (
                <EmptyState tieuDe="Không có học viên cần ưu tiên" />
              ) : (
                <DataTable
                  khoa={(r) => r.maHV}
                  dong={data.qd.qd3}
                  cot={[
                    { tieuDe: "Học viên", o: (r) => `${r.hoTen} (${r.maHV})` },
                    { tieuDe: "Đơn vị", o: (r) => r.maDV },
                    { tieuDe: "ĐTB", o: (r) => r.diemTB.toFixed(2), canPhai: true },
                    { tieuDe: "Điểm ưu tiên", o: (r) => <strong className="text-red-700">{r.diemUuTien}</strong>, canPhai: true },
                  ]}
                />
              )}
            </Card>
          </div>

          <Card tieuDe="Cảnh báo hệ thống">
            <DataTable<CanhBaoRow> cot={cotCB} dong={data.canhBao} khoa={(r) => r.maCanhBao} />
          </Card>

          <Card tieuDe={`Danh sách mẫu đối chứng ISR-R (${data.doiChung.length})`}>
            <DataTable<DoiChungRow> cot={cotDC} dong={data.doiChung} khoa={(r) => r.maDC} />
          </Card>
        </div>
      )}

      <Dialog
        mo={!!cbChon}
        tieuDe="Xử lý cảnh báo DSS"
        onDong={() => setCbChon(null)}
        chan={
          <>
            <Button type="button" onClick={() => setCbChon(null)}>
              Huỷ
            </Button>
            <Button type="button" bien="chinh" disabled={!quyetDinh.trim()} onClick={() => void xuLyCanhBao()}>
              Xác nhận đã xử lý
            </Button>
          </>
        }
      >
        <O nhan="Quyết định / biện pháp khắc phục">
          <textarea
            rows={3}
            value={quyetDinh}
            onChange={(e) => setQuyetDinh(e.target.value)}
            placeholder="Nhập biện pháp chỉ đạo xử lý..."
            className={kieuInput}
          />
        </O>
      </Dialog>
    </div>
  );
}
