/**
 * MC-6 Xét đơn phúc tra (PR-10, MH02 — ẩn khi HTTT_PHAM_VI=thu-nghiem).
 * - Xem danh sách đơn phúc tra (theo quy tắc R1–R4), phân công giám khảo chấm lại (khác GK lần 1),
 *   nhập kết quả chấm lại và lập phiếu trả lời MB05.
 */
import { useCallback, useEffect, useState } from "react";

import { api, LoiApi } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import { Button, Card, DataTable, Dialog, EmptyState, O, PageHeader, StatusBadge, kieuInput, type Cot, type MauTrangThai } from "../../shared/ui";

type ChiTietDon = {
  maDT: string;
  thuTu: number;
  tenDT: string;
  diemToiDa: number;
  lyDoDeNghi: string;
  diemCu: number | null;
  diemMoi: number | null;
};

type DonPhucTra = {
  soDon: string;
  soKH: string;
  maHV: string;
  hoTenHV: string;
  tenDV: string;
  ngayNop: string;
  trangThai: string;
  lyDoKhongXet: string | null;
  maCBLan1: string | null;
  tenCBLan1: string | null;
  maMC: string | null;
  phieuTraLoi: null | {
    soPTL: string;
    ngayLap: string;
    maCBPhucTra: string | null;
    tenCBPhucTra: string | null;
    ketLuan: string;
  };
  chiTiet: ChiTietDon[];
};

type GK = { maCB: string; hoTen: string };

type TrangThaiAnhMC =
  | { loai: "khong-co" }
  | { loai: "dang-tai" }
  | { loai: "ok"; url: string; maBam: string | null }
  | { loai: "th3"; thongBao: string }
  | { loai: "loi"; thongBao: string };

const mauTT = (tt: string): MauTrangThai =>
  tt === "Đã xử lý" ? "xanh" : tt === "Chờ phúc tra" ? "vang" : "xam";

export default function XetDonPhucTra() {
  const { co } = useAuth();
  // Trợ lý xét đơn, phân công, lập MB05; giám khảo được giao chỉ chấm lại đơn của mình; các cấp khác chỉ xem.
  const duocXet = co("PHUCTRA.XET");
  const duocChamLai = co("PHUCTRA.CHAMLAI");
  const chiXem = !duocXet && !duocChamLai;
  const [dsDon, setDsDon] = useState<DonPhucTra[]>([]);
  const [dsGK, setDsGK] = useState<GK[]>([]);
  const [locTT, setLocTT] = useState("");
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

  const [donChon, setDonChon] = useState<DonPhucTra | null>(null);
  const [gkChon, setGkChon] = useState("");
  const [diemMoiMap, setDiemMoiMap] = useState<Record<string, string>>({});
  const [dangLuu, setDangLuu] = useState(false);
  const [anhMC, setAnhMC] = useState<TrangThaiAnhMC>({ loai: "khong-co" });

  const tai = useCallback(async () => {
    setDangTai(true);
    setLoi(null);
    try {
      const qs = locTT ? `?trangThai=${encodeURIComponent(locTT)}` : "";
      const res = await api<{ danhSach: DonPhucTra[]; dsGiamKhao: GK[] }>(`/phuc-tra${qs}`);
      setDsDon(res.danhSach);
      setDsGK(res.dsGiamKhao);
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không tải được danh sách đơn phúc tra");
    } finally {
      setDangTai(false);
    }
  }, [locTT]);

  useEffect(() => {
    void tai();
  }, [tai]);

  useEffect(() => {
    if (!donChon?.maMC) {
      setAnhMC({ loai: "khong-co" });
      return;
    }
    let huy = false;
    let objectUrl: string | null = null;
    setAnhMC({ loai: "dang-tai" });
    fetch(`/api/minhchung/${encodeURIComponent(donChon.maMC)}`, { credentials: "same-origin" })
      .then(async (res) => {
        if (huy) return;
        if (res.status === 409) {
          const b = (await res.json().catch(() => ({}))) as { thongBao?: string };
          setAnhMC({ loai: "th3", thongBao: b.thongBao ?? "Cảnh báo TH3: Tệp ảnh minh chứng không khớp mã băm SHA-256" });
          return;
        }
        if (!res.ok) {
          const b = (await res.json().catch(() => ({}))) as { thongBao?: string };
          setAnhMC({ loai: "loi", thongBao: b.thongBao ?? `Không tải được ảnh minh chứng (${res.status})` });
          return;
        }
        const blob = await res.blob();
        if (huy) return;
        objectUrl = URL.createObjectURL(blob);
        setAnhMC({ loai: "ok", url: objectUrl, maBam: res.headers.get("X-Ma-Bam-Tep") });
      })
      .catch(() => {
        if (!huy) setAnhMC({ loai: "loi", thongBao: "Không kết nối được máy chủ để tải ảnh minh chứng" });
      });
    return () => {
      huy = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [donChon]);

  const moChiTiet = (d: DonPhucTra) => {
    setDonChon(d);
    setGkChon(d.phieuTraLoi?.maCBPhucTra ?? "");
    const init: Record<string, string> = {};
    for (const ct of d.chiTiet) {
      init[ct.maDT] = String(ct.diemMoi ?? ct.diemCu ?? 0);
    }
    setDiemMoiMap(init);
    setLoi(null);
    setThongBao(null);
  };

  const phanCong = async () => {
    if (!donChon || !gkChon) return;
    setDangLuu(true);
    setLoi(null);
    try {
      await api(`/phuc-tra/${encodeURIComponent(donChon.soDon)}/phan-cong`, {
        method: "POST",
        body: { maCBPhucTra: gkChon },
      });
      setThongBao(`Đã phân công giám khảo phúc tra cho đơn ${donChon.soDon}`);
      setDonChon(null);
      await tai();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không phân công được giám khảo");
    } finally {
      setDangLuu(false);
    }
  };

  const luuChamLai = async () => {
    if (!donChon) return;
    setDangLuu(true);
    setLoi(null);
    try {
      const chiTiet = donChon.chiTiet.map((ct) => ({
        maDT: ct.maDT,
        diemMoi: Number(diemMoiMap[ct.maDT]),
      }));
      const kq = await api<{ ketLuan: string; soPTL: string }>(
        `/phuc-tra/${encodeURIComponent(donChon.soDon)}/cham-lai`,
        {
          method: "POST",
          body: { chiTiet, maCBPhucTra: gkChon || undefined },
        },
      );
      setThongBao(`Đã lập phiếu trả lời ${kq.soPTL} · Kết luận: ${kq.ketLuan}`);
      setDonChon(null);
      await tai();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không lưu được kết quả chấm lại");
    } finally {
      setDangLuu(false);
    }
  };

  const cot: Cot<DonPhucTra>[] = [
    { tieuDe: "Số đơn", o: (r) => <span className="font-mono text-xs font-semibold">{r.soDon}</span> },
    { tieuDe: "Đợt", o: (r) => r.soKH },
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
    { tieuDe: "Ngày nộp", o: (r) => r.ngayNop },
    { tieuDe: "Số động tác", o: (r) => r.chiTiet.length, canPhai: true },
    {
      tieuDe: "Trạng thái",
      o: (r) => <StatusBadge mau={mauTT(r.trangThai)}>{r.trangThai}</StatusBadge>,
    },
    {
      tieuDe: "Kết luận phúc tra",
      o: (r) => r.phieuTraLoi?.ketLuan ?? "–",
    },
    {
      tieuDe: "Thao tác",
      o: (r) => (
        <Button type="button" className="px-3 py-1 text-xs" onClick={() => moChiTiet(r)}>
          {r.trangThai === "Chờ phúc tra" && !chiXem ? (duocXet ? "Xét & chấm lại" : "Chấm lại") : "Xem"}
        </Button>
      ),
      canPhai: true,
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        tieuDe="Phúc tra"
        moTa={
          duocXet
            ? "Tiếp nhận đơn phúc tra theo quy tắc R1–R4, phân công giám khảo khác lần 1 và lập Phiếu trả lời phúc tra"
            : duocChamLai
              ? "Các đơn phúc tra được giao cho bạn chấm lại"
              : "Theo dõi đơn phúc tra và Phiếu trả lời phúc tra"
        }
        maBaoCao="Phiếu trả lời phúc tra"
        chiXem={chiXem}
        phu={
          <select
            aria-label="Lọc trạng thái đơn"
            value={locTT}
            onChange={(e) => setLocTT(e.target.value)}
            className={`${kieuInput} w-auto py-1.5 text-sm`}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="Chờ phúc tra">Chờ phúc tra</option>
            <option value="Đã xử lý">Đã xử lý</option>
            <option value="Không xem xét">Không xem xét</option>
          </select>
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

      <Card tieuDe={`Danh sách đơn phúc tra (${dsDon.length})`}>
        {dangTai ? (
          <p className="text-sm text-slate-600">Đang tải danh sách đơn...</p>
        ) : dsDon.length === 0 ? (
          <EmptyState tieuDe="Chưa có đơn phúc tra" moTa="Các đơn học viên nộp từ màn Kết quả của tôi sẽ hiển thị tại đây." />
        ) : (
          <DataTable<DonPhucTra> cot={cot} dong={dsDon} khoa={(r) => r.soDon} />
        )}
      </Card>

      <Dialog
        mo={!!donChon}
        tieuDe={donChon ? `Đơn ${donChon.soDon} · ${donChon.hoTenHV}` : ""}
        onDong={() => !dangLuu && setDonChon(null)}
        chan={
          donChon && (
            <>
              <Button type="button" disabled={dangLuu} onClick={() => setDonChon(null)}>
                Đóng
              </Button>
              {donChon.phieuTraLoi && (
                <Button type="button" onClick={() => window.print()}>
                  In phiếu trả lời
                </Button>
              )}
              {donChon.trangThai === "Chờ phúc tra" && !chiXem && (
                <>
                  {duocXet && (
                    <Button type="button" disabled={dangLuu || !gkChon} onClick={() => void phanCong()}>
                      Phân công GK
                    </Button>
                  )}
                  <Button type="button" bien="chinh" disabled={dangLuu} onClick={() => void luuChamLai()}>
                    {dangLuu ? "Đang lưu..." : "Lưu chấm lại & lập phiếu trả lời"}
                  </Button>
                </>
              )}
            </>
          )
        }
      >
        {donChon && (
          <div className="space-y-3 text-sm">
            <div className="rounded bg-slate-50 p-3 text-xs text-slate-700">
              <div>
                Đợt: <strong>{donChon.soKH}</strong> · Ngày nộp: <strong>{donChon.ngayNop}</strong>
              </div>
              <div>
                Giám khảo chấm lần 1: <strong>{donChon.tenCBLan1 ?? "–"}</strong> ({donChon.maCBLan1 ?? "–"})
              </div>
              {donChon.lyDoKhongXet && <div className="mt-1 text-red-700">Lý do không xem xét: {donChon.lyDoKhongXet}</div>}
              {donChon.phieuTraLoi && (
                <div className="mt-1 text-emerald-900">
                  Phiếu trả lời phúc tra: <strong>{donChon.phieuTraLoi.soPTL}</strong> · Kết luận:{" "}
                  <strong>{donChon.phieuTraLoi.ketLuan}</strong>
                </div>
              )}
            </div>

            <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="mb-2 font-semibold text-slate-800">Ảnh minh chứng phiếu chấm lần 1</div>
              {anhMC.loai === "khong-co" && <p className="text-slate-500">Chưa có ảnh minh chứng gắn với phiếu chấm lần 1.</p>}
              {anhMC.loai === "dang-tai" && <p className="text-slate-600">Đang kiểm tra mã băm SHA-256 và tải ảnh...</p>}
              {anhMC.loai === "th3" && (
                <div role="alert" className="rounded border border-red-400 bg-red-50 p-2 font-semibold text-red-800">
                  {anhMC.thongBao}
                </div>
              )}
              {anhMC.loai === "loi" && <p className="text-amber-800">{anhMC.thongBao}</p>}
              {anhMC.loai === "ok" && (
                <div className="space-y-1">
                  <img src={anhMC.url} alt="Ảnh phiếu chấm lần 1" className="max-h-56 rounded border border-slate-300 object-contain" />
                  {anhMC.maBam && <div className="font-mono text-[11px] text-slate-600">SHA-256: {anhMC.maBam}</div>}
                </div>
              )}
            </div>

            {donChon.trangThai === "Chờ phúc tra" && duocXet && (
              <O nhan="Giám khảo chấm lại (khác giám khảo lần 1)">
                <select value={gkChon} onChange={(e) => setGkChon(e.target.value)} className={kieuInput}>
                  <option value="">-- Chọn giám khảo --</option>
                  {dsGK
                    .filter((g) => g.maCB !== donChon.maCBLan1)
                    .map((g) => (
                      <option key={g.maCB} value={g.maCB}>
                        {g.hoTen} ({g.maCB})
                      </option>
                    ))}
                </select>
              </O>
            )}

            <div className="space-y-2">
              {donChon.chiTiet.map((ct) => (
                <div key={ct.maDT} className="rounded border border-slate-200 p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {ct.thuTu}. {ct.tenDT}
                    </span>
                    <span className="text-slate-600">
                      Điểm cũ: {ct.diemCu ?? "–"}/{ct.diemToiDa}
                    </span>
                  </div>
                  <div className="mt-1 text-slate-600">Lý do: {ct.lyDoDeNghi}</div>
                  {donChon.trangThai === "Chờ phúc tra" && !chiXem ? (
                    <div className="mt-2 flex items-center gap-2">
                      <span>Điểm chấm lại:</span>
                      <input
                        type="number"
                        min={0}
                        max={ct.diemToiDa}
                        step={0.25}
                        value={diemMoiMap[ct.maDT] ?? ""}
                        onChange={(e) => setDiemMoiMap((prev) => ({ ...prev, [ct.maDT]: e.target.value }))}
                        className="w-24 rounded border border-slate-300 px-2 py-1 text-sm"
                      />
                    </div>
                  ) : (
                    ct.diemMoi !== null && <div className="mt-1 font-medium text-blue-900">Điểm sau phúc tra: {ct.diemMoi}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
