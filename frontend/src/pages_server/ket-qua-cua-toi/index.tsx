/**
 * MC-5 Kết quả của tôi: một trang, không thanh bên; mã học viên lấy từ phiên.
 * Khi bật HTTT_PHAM_VI=day-du (có quyền PHUCTRA.NOP / LUYENTAP.XEM):
 * - Mỗi dòng động tác có nút "Đề nghị phúc tra" mở hộp thoại nộp đơn R1–R4.
 * - Thêm thẻ "Luyện tập" đọc phiếu nhận xét MB07 từ GET /api/luyen-tap/cua-toi.
 */
import { useCallback, useEffect, useState } from "react";

import { api, LoiApi } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import { Button, Card, DataTable, Dialog, EmptyState, O, PageHeader, StatusBadge, kieuInput, tongDiemMuc } from "../../shared/ui";

type DongTac = {
  maDT?: string;
  thuTu: number;
  phan?: string;
  cauHoi?: string;
  tenDT: string;
  diemToiDa: number;
  diem: number | null;
  loiChinh: string | null;
};
type PhucTraCuaToi = {
  soDon: string;
  ngayNop: string;
  trangThai: string;
  lyDoKhongXet: string | null;
  soPTL: string | null;
  ngayLapPTL: string | null;
  ketLuan: string | null;
};

type KQ = {
  hocVien: { maHV: string; hoTen: string; donVi: string };
  dsDot: Array<{ soKH: string; namHoc: string; dotKT: number }>;
  ketQua: null | {
    soKH: string;
    diemTB: number;
    xepLoai: string;
    phaiKTLai: string;
    ngayDuyet: string;
    maBan: string | null;
    ngayCham: string | null;
    maDe?: string | null;
    tenDe?: string | null;
    daKyNhan?: boolean;
    thoiDiemKyNhan?: string | null;
    phucTra?: PhucTraCuaToi[];
    dongTac: DongTac[];
  };
};

type PhieuNhanXetLT = {
  soPNX: string;
  ngayLap: string;
  ngayTap?: string;
  ketQuaSauBuoi: string;
  tenCB?: string;
  chiTiet?: Array<{ tenLoi?: string; mucDo: string; huongKhacPhuc: string }>;
};

const fmtNgay = (s?: string | null) => (s ? s.split("-").reverse().join("/") : "–");

export default function KetQuaCuaToi() {
  const { co } = useAuth();
  const duocPhucTra = co("PHUCTRA.NOP");
  const duocLuyenTap = co("LUYENTAP.XEM");

  const [the, setThe] = useState<"ket-qua" | "luyen-tap">("ket-qua");
  const [soKH, setSoKH] = useState("");
  const [d, setD] = useState<KQ | null>(null);
  const [dsLuyenTap, setDsLuyenTap] = useState<PhieuNhanXetLT[]>([]);

  const [dtPhucTra, setDtPhucTra] = useState<DongTac | null>(null);
  const [lyDoPT, setLyDoPT] = useState("");
  const [dangGui, setDangGui] = useState(false);
  const [dangKyNhan, setDangKyNhan] = useState(false);
  const [thongBao, setThongBao] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);

  const taiKetQua = useCallback(() => {
    api<KQ>(`/ket-qua/cua-toi${soKH ? `?soKH=${soKH}` : ""}`)
      .then(setD)
      .catch(() => setD(null));
  }, [soKH]);

  useEffect(() => {
    taiKetQua();
  }, [taiKetQua]);

  const kyNhanKetQua = async () => {
    if (!d?.ketQua) return;
    setDangKyNhan(true);
    setLoi(null);
    setThongBao(null);
    try {
      const kq = await api<{ daKyNhan: boolean; thoiDiemKyNhan: string }>("/ket-qua/cua-toi/ky-nhan", {
        method: "POST",
        body: { soKH: d.ketQua.soKH },
      });
      setThongBao(`Đã xác nhận ký nhận kết quả đợt ${d.ketQua.soKH} lúc ${kq.thoiDiemKyNhan}`);
      taiKetQua();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không thể ký nhận kết quả");
    } finally {
      setDangKyNhan(false);
    }
  };

  const taiLuyenTap = useCallback(async () => {
    if (!duocLuyenTap) return;
    try {
      const res = await api<{ danhSach?: PhieuNhanXetLT[] } | PhieuNhanXetLT[]>("/luyen-tap/cua-toi");
      setDsLuyenTap(Array.isArray(res) ? res : res.danhSach ?? []);
    } catch {
      setDsLuyenTap([]);
    }
  }, [duocLuyenTap]);

  useEffect(() => {
    if (the === "luyen-tap") void taiLuyenTap();
  }, [the, taiLuyenTap]);

  const guiPhucTra = async () => {
    if (!dtPhucTra || !d?.ketQua || !lyDoPT.trim()) return;
    setDangGui(true);
    setLoi(null);
    setThongBao(null);
    try {
      const maDT = dtPhucTra.maDT ?? `DT${String(dtPhucTra.thuTu).padStart(2, "0")}`;
      const res = await api<{ soDon: string; trangThai: string; lyDoKhongXet: string | null }>("/phuc-tra/don", {
        method: "POST",
        body: {
          soKH: d.ketQua.soKH,
          chiTiet: [{ maDT, lyDoDeNghi: lyDoPT.trim() }],
        },
      });
      setThongBao(
        res.trangThai === "Chờ phúc tra"
          ? `Đã nộp đơn phúc tra ${res.soDon} (Trạng thái: Chờ phúc tra)`
          : `Đơn ${res.soDon}: Không xem xét (${res.lyDoKhongXet ?? "vi phạm điều kiện R1–R4"})`,
      );
      setDtPhucTra(null);
      setLyDoPT("");
      taiKetQua();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không gửi được đơn phúc tra");
    } finally {
      setDangGui(false);
    }
  };

  if (!d) return <p className="text-slate-600">Đang tải...</p>;
  const kq = d.ketQua;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        tieuDe="Kết quả của tôi"
        moTa={`${d.hocVien.hoTen} · ${d.hocVien.maHV} · ${d.hocVien.donVi}`}
        phu={
          d.dsDot.length > 1 &&
          the === "ket-qua" && (
            <select
              className={`${kieuInput} w-auto py-1.5 text-sm`}
              value={kq?.soKH ?? ""}
              onChange={(e) => setSoKH(e.target.value)}
              aria-label="Chọn đợt"
            >
              {d.dsDot.map((x) => (
                <option key={x.soKH} value={x.soKH}>{`${x.soKH} · Đợt ${x.dotKT} năm học ${x.namHoc}`}</option>
              ))}
            </select>
          )
        }
      />

      {duocLuyenTap && (
        <div className="flex gap-2 border-b border-slate-200 pb-2" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={the === "ket-qua"}
            onClick={() => setThe("ket-qua")}
            className={`rounded-md px-4 py-2 text-sm font-medium ${
              the === "ket-qua" ? "bg-blue-800 text-white" : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Kết quả kiểm tra
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={the === "luyen-tap"}
            onClick={() => setThe("luyen-tap")}
            className={`rounded-md px-4 py-2 text-sm font-medium ${
              the === "luyen-tap" ? "bg-blue-800 text-white" : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Luyện tập
          </button>
        </div>
      )}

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

      {the === "luyen-tap" ? (
        dsLuyenTap.length === 0 ? (
          <EmptyState tieuDe="Chưa có phiếu nhận xét luyện tập" moTa="Phiếu nhận xét luyện tập của cán bộ hướng dẫn sẽ hiển thị tại đây." />
        ) : (
          <div className="space-y-3">
            {dsLuyenTap.map((p) => (
              <Card
                key={p.soPNX}
                tieuDe={`Phiếu ${p.soPNX} · Ngày ${fmtNgay(p.ngayTap ?? p.ngayLap)}`}
                phai={<StatusBadge mau={p.ketQuaSauBuoi === "Đạt yêu cầu" ? "xanh" : "vang"}>{p.ketQuaSauBuoi}</StatusBadge>}
              >
                {p.chiTiet && p.chiTiet.length > 0 ? (
                  <ul className="space-y-1 text-sm text-slate-700">
                    {p.chiTiet.map((c, idx) => (
                      <li key={idx}>
                        • <strong>{c.tenLoi ?? "Lỗi động tác"}</strong> ({c.mucDo}): {c.huongKhacPhuc}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-600">Không ghi nhận lỗi cần khắc phục.</p>
                )}
              </Card>
            ))}
          </div>
        )
      ) : !kq ? (
        <EmptyState tieuDe="Chưa có kết quả" moTa="Kết quả hiện ở đây sau khi đợt kiểm tra được tính điểm và duyệt." />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card>
              <div className="text-sm text-slate-600">Đợt</div>
              <div className="mt-1 text-lg font-semibold">{kq.soKH}</div>
            </Card>
            <Card>
              <div className="text-sm text-slate-600">Điểm tổng kết</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums">{kq.diemTB.toFixed(2)}</div>
              {kq.tenDe && <div className="mt-0.5 text-xs text-slate-600">{kq.tenDe}</div>}
            </Card>
            <Card>
              <div className="text-sm text-slate-600">Xếp loại</div>
              <div className="mt-2">
                <StatusBadge mau={kq.xepLoai === "Không đạt" ? "do" : "xanh"}>{kq.xepLoai}</StatusBadge>
              </div>
              {kq.phaiKTLai === "C" && <div className="mt-1 text-xs text-red-700">Phải kiểm tra lại</div>}
            </Card>
            <Card>
              <div className="text-sm text-slate-600">Bàn · ngày chấm</div>
              <div className="mt-1 text-lg font-semibold">{kq.maBan ?? "–"}</div>
              <div className="text-xs text-slate-600">{fmtNgay(kq.ngayCham)}</div>
            </Card>
          </div>
          <Card
            tieuDe={kq.tenDe ? `Điểm từng mục (${kq.tenDe})` : "Điểm từng động tác"}
            phai={
              kq.daKyNhan ? (
                <StatusBadge mau="xanh">Đã ký nhận ({kq.thoiDiemKyNhan?.slice(0, 16) ?? "OK"})</StatusBadge>
              ) : (
                <Button type="button" bien="chinh" disabled={dangKyNhan} onClick={() => void kyNhanKetQua()}>
                  {dangKyNhan ? "Đang xác nhận..." : "Ký nhận kết quả"}
                </Button>
              )
            }
          >
            <DataTable<DongTac>
              khoa={(r) => String(r.thuTu)}
              dong={kq.dongTac}
              tong={{ "Mục chấm": "Tổng điểm", "Điểm": <span className="whitespace-nowrap">{tongDiemMuc(kq.dongTac) ?? "–"}</span> }}
              cot={[
                { tieuDe: "TT", o: (r) => r.thuTu, rong: "3rem" },
                { tieuDe: "Mục chấm", o: (r) => (r.phan ? `${r.tenDT} (${r.phan})` : r.tenDT) },
                { tieuDe: "Điểm", o: (r) => <span className="whitespace-nowrap">{r.diem === null ? "–" : `${r.diem} / ${r.diemToiDa}`}</span>, canPhai: true },
                { tieuDe: "Lỗi chính", o: (r) => r.loiChinh ?? "Không" },
                ...(duocPhucTra
                  ? [
                      {
                        tieuDe: "Phúc tra",
                        o: (r: DongTac) => (
                          <Button
                            type="button"
                            className="px-2.5 py-1 text-xs"
                            disabled={r.diem === null}
                            onClick={() => {
                              setDtPhucTra(r);
                              setLyDoPT("");
                            }}
                          >
                            Đề nghị phúc tra
                          </Button>
                        ),
                        canPhai: true,
                      },
                    ]
                  : []),
              ]}
            />
          </Card>

          {kq.phucTra && kq.phucTra.length > 0 && (
            <Card tieuDe="Phiếu trả lời phúc tra">
              <DataTable<PhucTraCuaToi>
                khoa={(r) => r.soDon}
                dong={kq.phucTra}
                cot={[
                  { tieuDe: "Số đơn", o: (r) => <span className="font-mono text-xs">{r.soDon}</span> },
                  { tieuDe: "Ngày nộp", o: (r) => fmtNgay(r.ngayNop) },
                  { tieuDe: "Trạng thái", o: (r) => <StatusBadge mau={r.trangThai === "Đã xử lý" ? "xanh" : r.trangThai === "Chờ phúc tra" ? "vang" : "xam"}>{r.trangThai}</StatusBadge> },
                  { tieuDe: "Số phiếu trả lời", o: (r) => r.soPTL ?? "–" },
                  { tieuDe: "Kết luận", o: (r) => r.ketLuan ?? r.lyDoKhongXet ?? "Chờ giải quyết" },
                ]}
              />
            </Card>
          )}
        </div>
      )}

      <Dialog
        mo={!!dtPhucTra}
        tieuDe={dtPhucTra ? `Đề nghị phúc tra · ${dtPhucTra.tenDT}` : ""}
        onDong={() => !dangGui && setDtPhucTra(null)}
        chan={
          <>
            <Button type="button" disabled={dangGui} onClick={() => setDtPhucTra(null)}>
              Huỷ
            </Button>
            <Button type="button" bien="chinh" disabled={dangGui || !lyDoPT.trim()} onClick={() => void guiPhucTra()}>
              {dangGui ? "Đang gửi..." : "Gửi đơn phúc tra"}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <p className="text-slate-600">
            Điểm hiện tại: <strong>{dtPhucTra?.diem ?? "–"}</strong>. Hệ thống sẽ tự động kiểm tra điều kiện hợp lệ (R1–R4).
          </p>
          <O nhan="Lý do đề nghị phúc tra">
            <textarea
              rows={3}
              value={lyDoPT}
              onChange={(e) => setLyDoPT(e.target.value)}
              placeholder="Nêu rõ lý do đề nghị chấm lại động tác này..."
              className={kieuInput}
            />
          </O>
        </div>
      </Dialog>
    </div>
  );
}
