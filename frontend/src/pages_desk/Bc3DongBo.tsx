/**
 * BC-3: Đồng bộ lô phiếu đã xác nhận về máy chủ tiểu đoàn (chỉ Tổ trưởng bàn chấm).
 * - Hiển thị số phiếu chờ gửi, đã gửi, xung đột; lần đồng bộ cuối; đèn trạng thái mạng; nhật ký lô gần nhất.
 * - Chỉ gửi phiếu "Đã xác nhận" có DaDongBo = 0, đóng gói đúng contracts/lo-dong-bo.schema.json + maBam SHA-256.
 * - Mất mạng giữ nguyên hàng đợi, tự thử gửi lại khi có sự kiện online.
 * - Nút chính: "Gửi lô ngay". Nút phụ: "Xuất tệp lô ra USB" và "Nhập tệp lô từ USB".
 */
import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from "react";

import { canonicalJson, sha256Hex } from "./cryptoUtils";
import { deskDb, type GoiDanhMucRecord, type HangDoiDongBoRecord, type PhieuChamRecord } from "./db";
import type { KetQuaDongBo, LoDongBo, PhieuLo } from "./types";

type Props = {
  goi: GoiDanhMucRecord;
  online: boolean;
  phieuList: PhieuChamRecord[];
  onCapNhat: () => Promise<void>;
};

export default function Bc3DongBo({ goi, online, phieuList, onCapNhat }: Props) {
  const [nhatKy, setNhatKy] = useState<HangDoiDongBoRecord[]>([]);
  const [dangGui, setDangGui] = useState(false);
  const [thongBao, setThongBao] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);

  const phieuChoGui = useMemo(
    () => phieuList.filter((p) => p.SoKH === goi.soKH && p.TrangThai === "Đã xác nhận" && p.DaDongBo === 0),
    [phieuList, goi.soKH],
  );
  const phieuVangChoGui = useMemo(
    () => phieuList.filter((p) => p.SoKH === goi.soKH && p.TrangThai === "Vắng có lý do" && p.DaDongBo === 0),
    [phieuList, goi.soKH],
  );
  const tongChoGui = phieuChoGui.length + phieuVangChoGui.length;
  const phieuDaGui = useMemo(
    () => phieuList.filter((p) => p.SoKH === goi.soKH && (p.TrangThai === "Đã xác nhận" || p.TrangThai === "Vắng có lý do") && p.DaDongBo === 1),
    [phieuList, goi.soKH],
  );
  const phieuXungDot = useMemo(
    () => phieuList.filter((p) => p.SoKH === goi.soKH && p.TrangThai === "Xung đột"),
    [phieuList, goi.soKH],
  );

  const taiNhatKy = useCallback(async () => {
    const list = await deskDb.HANGDOI_DONGBO.orderBy("GuiLuc").reverse().limit(20).toArray();
    setNhatKy(list);
  }, []);

  useEffect(() => {
    void taiNhatKy();
  }, [taiNhatKy]);

  const dongGoiLo = useCallback(async (): Promise<LoDongBo | null> => {
    if (phieuChoGui.length === 0 && phieuVangChoGui.length === 0) return null;
    const phieuLo: PhieuLo[] = [];
    for (const p of phieuChoGui) {
      const [cts, mc] = await Promise.all([
        deskDb.CT_PHIEUCHAM.where("SoPhieu").equals(p.SoPhieu).toArray(),
        deskDb.MINHCHUNG.where("SoPhieu").equals(p.SoPhieu).first(),
      ]);
      const duSoDT = p.LanKT === 1 ? cts.length === 7 : cts.length >= 1;
      if (!duSoDT || !mc || !p.MaCBXacNhan || !p.ThoiDiemXacNhan || !p.MaKiemTra) {
        continue;
      }
      phieuLo.push({
        soPhieu: p.SoPhieu,
        maHV: p.MaHV,
        lanKT: p.LanKT,
        maCB: p.MaCB,
        maCBXacNhan: p.MaCBXacNhan,
        thoiDiemXacNhan: p.ThoiDiemXacNhan,
        maKiemTra: p.MaKiemTra,
        chiTiet: cts.map((c) => ({ maDT: c.MaDT, diem: c.Diem, maLoi: c.MaLoi })),
        minhChung: {
          tenTep: mc.TenTep,
          maBamTep: mc.MaBamTep,
          duLieuBase64: mc.Base64,
        },
      });
    }
    const vangCoLyDo = phieuVangChoGui
      .filter((p) => !!p.LyDoVang?.trim())
      .map((p) => ({
        soPhieu: p.SoPhieu,
        maHV: p.MaHV,
        maCB: p.MaCB,
        lyDoVang: p.LyDoVang!.trim(),
        thoiDiem: p.CapNhatLuc,
      }));
    if (phieuLo.length === 0 && vangCoLyDo.length === 0) return null;

    const guiLuc = new Date().toISOString();
    const maLo = `LO-${goi.maBan}-${Date.now()}`;
    const payload = {
      maLo,
      maBan: goi.maBan,
      soKH: goi.soKH,
      guiLuc,
      phieu: phieuLo,
      ...(vangCoLyDo.length > 0 ? { vangCoLyDo } : {}),
    };
    const maBam = await sha256Hex(canonicalJson(payload));
    return { ...payload, maBam };
  }, [phieuChoGui, phieuVangChoGui, goi.maBan, goi.soKH]);

  const guiLoLenMayChu = useCallback(
    async (lo: LoDongBo) => {
      setDangGui(true);
      setLoi(null);
      setThongBao(null);
      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (goi.khoaDongBo) headers["X-Khoa-Dong-Bo"] = goi.khoaDongBo;
        const res = await fetch("/api/sync/batch", {
          method: "POST",
          credentials: "same-origin",
          headers,
          body: JSON.stringify(lo),
        });
        const data = (await res.json().catch(() => ({}))) as KetQuaDongBo & { thongBao?: string };
        if (!res.ok) {
          throw new Error(data.thongBao || `Máy chủ từ chối lô (HTTP ${res.status})`);
        }

        await deskDb.transaction("rw", deskDb.PHIEUCHAM, deskDb.HANGDOI_DONGBO, async () => {
          for (const sp of data.nhan ?? []) {
            await deskDb.PHIEUCHAM.update(sp, { DaDongBo: 1 });
          }
          for (const sp of data.vangDaCapNhat ?? []) {
            await deskDb.PHIEUCHAM.update(sp, { DaDongBo: 1 });
          }
          for (const sp of data.xungDot ?? []) {
            await deskDb.PHIEUCHAM.update(sp, { TrangThai: "Xung đột", DaDongBo: 1 });
          }
          await deskDb.HANGDOI_DONGBO.put({
            MaLo: lo.maLo,
            MaBan: lo.maBan,
            SoKH: lo.soKH,
            GuiLuc: lo.guiLuc,
            TrangThai: "Đã gửi",
            SoPhieuList: [...lo.phieu.map((p) => p.soPhieu), ...(lo.vangCoLyDo ?? []).map((v) => v.soPhieu)],
            KetQua: {
              nhan: data.nhan ?? [],
              xungDot: data.xungDot ?? [],
              tuChoi: data.tuChoi ?? [],
              vangDaCapNhat: data.vangDaCapNhat ?? [],
            },
          });
        });

        await Promise.all([onCapNhat(), taiNhatKy()]);
        setThongBao(
          `Đồng bộ xong lô ${lo.maLo}: Nhận ${data.nhan?.length ?? 0}, Vắng bù ${data.vangDaCapNhat?.length ?? 0}, Xung đột ${data.xungDot?.length ?? 0}, Từ chối ${data.tuChoi?.length ?? 0}.`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Mất kết nối máy chủ — phiếu vẫn giữ trong hàng đợi.";
        await deskDb.HANGDOI_DONGBO.put({
          MaLo: lo.maLo,
          MaBan: lo.maBan,
          SoKH: lo.soKH,
          GuiLuc: lo.guiLuc,
          TrangThai: "Lỗi",
          SoPhieuList: lo.phieu.map((p) => p.soPhieu),
          Loi: msg,
        });
        await taiNhatKy();
        setLoi(msg);
      } finally {
        setDangGui(false);
      }
    },
    [goi.khoaDongBo, onCapNhat, taiNhatKy],
  );

  const guiLoNgay = useCallback(async () => {
    if (!online) {
      setLoi("Đang mất kết nối mạng. Hàng đợi được giữ nguyên và sẽ tự thử gửi lại khi có mạng.");
      return;
    }
    const lo = await dongGoiLo();
    if (!lo) {
      setThongBao("Không có phiếu đã xác nhận nào đang chờ đồng bộ.");
      return;
    }
    await guiLoLenMayChu(lo);
  }, [online, dongGoiLo, guiLoLenMayChu]);

  // Tự thử gửi lại khi có mạng trở lại
  useEffect(() => {
    if (online && tongChoGui > 0 && !dangGui) {
      // Chỉ tự động thử nếu trước đó từng có lô lỗi
      const coLoiGanNhat = nhatKy[0]?.TrangThai === "Lỗi";
      if (coLoiGanNhat) {
        void guiLoNgay();
      }
    }
  }, [online, tongChoGui, dangGui, nhatKy, guiLoNgay]);

  const xuatTepUsb = async () => {
    setLoi(null);
    const lo = await dongGoiLo();
    if (!lo) {
      setLoi("Không có phiếu đã xác nhận nào chờ gửi để xuất ra USB.");
      return;
    }
    const blob = new Blob([JSON.stringify(lo, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${lo.maLo}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setThongBao(`Đã xuất tệp lô ${lo.maLo}.json (${lo.phieu.length} phiếu) ra USB.`);
  };

  const nhapTepUsb = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLoi(null);
    setThongBao(null);
    try {
      const text = await file.text();
      const lo = JSON.parse(text) as LoDongBo;
      if (!lo.maLo || !lo.maBan || !lo.soKH || !Array.isArray(lo.phieu) || !lo.maBam) {
        throw new Error("Tệp USB không đúng cấu trúc lô đồng bộ.");
      }
      await guiLoLenMayChu(lo);
    } catch (err) {
      setLoi(err instanceof Error ? err.message : "Không đọc được tệp lô từ USB");
    }
  };

  const lanDongBoCuoi = nhatKy.find((n) => n.TrangThai === "Đã gửi")?.GuiLuc ?? null;

  return (
    <div className="space-y-4">
      {/* 4 thẻ số trạng thái */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border-2 border-amber-500 bg-amber-50 p-4">
          <div className="text-base font-semibold text-amber-950">Chờ gửi</div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-amber-900">{tongChoGui}</div>
          {phieuVangChoGui.length > 0 && (
            <div className="mt-1 text-xs font-semibold text-amber-900">Gồm {phieuVangChoGui.length} vắng có lý do</div>
          )}
        </div>
        <div className="rounded-xl border-2 border-green-600 bg-green-50 p-4">
          <div className="text-base font-semibold text-green-950">Đã gửi</div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-green-900">{phieuDaGui.length}</div>
        </div>
        <div className="rounded-xl border-2 border-red-600 bg-red-50 p-4">
          <div className="text-base font-semibold text-red-950">Xung đột</div>
          <div className="mt-1 text-3xl font-bold tabular-nums text-red-900">{phieuXungDot.length}</div>
        </div>
        <div className="rounded-xl border-2 border-slate-300 bg-white p-4">
          <div className="text-base font-semibold text-slate-900">Trạng thái mạng</div>
          <div className={`mt-1 text-xl font-bold ${online ? "text-green-800" : "text-red-700"}`}>
            {online ? "● Trực tuyến" : "● Ngoại tuyến"}
          </div>
          <div className="mt-1 text-xs text-slate-700">
            Đồng bộ cuối: {lanDongBoCuoi ? new Date(lanDongBoCuoi).toLocaleTimeString("vi-VN") : "Chưa gửi"}
          </div>
        </div>
      </div>

      {loi && (
        <div role="alert" className="rounded-lg border-2 border-red-600 bg-red-50 px-4 py-3 text-base font-semibold text-red-900">
          {loi}
        </div>
      )}
      {thongBao && (
        <div className="rounded-lg border-2 border-green-700 bg-green-50 px-4 py-3 text-base font-semibold text-green-900">
          {thongBao}
        </div>
      )}

      {/* Nút thao tác */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-slate-300 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={tongChoGui === 0}
            onClick={() => void xuatTepUsb()}
            className="min-h-[48px] rounded-lg border-2 border-slate-700 bg-white px-4 text-base font-bold text-slate-950 hover:bg-slate-100 disabled:opacity-50"
          >
            Xuất tệp lô ra USB
          </button>
          <label className="inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-lg border-2 border-slate-700 bg-slate-100 px-4 text-base font-bold text-slate-950 hover:bg-slate-200">
            <span>Nhập tệp lô từ USB</span>
            <input type="file" accept="application/json,.json" onChange={(e) => void nhapTepUsb(e)} className="hidden" />
          </label>
        </div>

        <button
          type="button"
          disabled={dangGui || tongChoGui === 0}
          onClick={() => void guiLoNgay()}
          className="min-h-[52px] rounded-lg bg-blue-800 px-8 text-lg font-bold text-white hover:bg-blue-900 disabled:bg-slate-400"
        >
          {dangGui ? "Đang gửi lô..." : `Gửi lô ngay (${tongChoGui})`}
        </button>
      </div>

      {/* Nhật ký các lô gần nhất */}
      <div className="rounded-xl border-2 border-slate-300 bg-white p-4">
        <h3 className="mb-3 text-lg font-bold text-slate-950">Nhật ký lô đồng bộ gần nhất</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full text-base">
            <thead>
              <tr className="border-b-2 border-slate-300 text-left text-slate-900">
                <th className="px-3 py-2">Mã lô</th>
                <th className="px-3 py-2">Thời điểm</th>
                <th className="px-3 py-2">Số phiếu</th>
                <th className="px-3 py-2">Trạng thái</th>
                <th className="px-3 py-2">Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {nhatKy.map((n) => (
                <tr key={n.MaLo} className="border-b border-slate-200">
                  <td className="px-3 py-2 font-mono text-sm font-bold text-slate-900">{n.MaLo}</td>
                  <td className="px-3 py-2 text-sm text-slate-800">{new Date(n.GuiLuc).toLocaleString("vi-VN")}</td>
                  <td className="px-3 py-2 font-bold tabular-nums">{n.SoPhieuList.length}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-3 py-0.5 text-sm font-bold ${
                        n.TrangThai === "Đã gửi"
                          ? "bg-green-100 text-green-900"
                          : n.TrangThai === "Lỗi"
                            ? "bg-red-100 text-red-900"
                            : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {n.TrangThai}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-sm text-slate-800">
                    {n.KetQua
                      ? `Nhận ${n.KetQua.nhan.length} · Xung đột ${n.KetQua.xungDot.length} · Từ chối ${n.KetQua.tuChoi.length}`
                      : n.Loi ?? "—"}
                  </td>
                </tr>
              ))}
              {nhatKy.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-slate-700">
                    Chưa có lô đồng bộ nào được gửi.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
