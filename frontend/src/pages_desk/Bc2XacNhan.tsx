/**
 * BC-2: Xác nhận phiếu chấm (chỉ Tổ trưởng bàn chấm).
 * - Rà soát phiếu "Chưa xác nhận" kèm cột cảnh báo (thiếu điểm, vượt thang, chưa có ảnh, trùng người chấm).
 * - Bấm dòng mở panel xem 7 điểm + ảnh phiếu giấy cạnh nhau để đối chiếu.
 * - Có nút phụ "Trả lại giám khảo" kèm ghi chú trước khi xác nhận.
 * - Phiếu có cảnh báo hoặc chưa có ảnh không chọn được.
 * - Nút chính: "Xác nhận các phiếu đã chọn" -> tính MaKiemTra SHA-256, ghi MaCBXacNhan, ThoiDiemXacNhan,
 *   khoá phiếu ("Đã xác nhận") với DaDongBo = 0 để vào hàng đợi đồng bộ BC-3.
 */
import { useEffect, useMemo, useState } from "react";

import { tinhMaKiemTraLocal } from "./cryptoUtils";
import {
  deskDb,
  type CtPhieuChamRecord,
  type GoiDanhMucRecord,
  type MinhChungRecord,
  type PhieuChamRecord,
} from "./db";
import type { GiamKhaoGoi } from "./types";

type Props = {
  goi: GoiDanhMucRecord;
  toTruong: GiamKhaoGoi;
  phieuList: PhieuChamRecord[];
  onCapNhat: () => Promise<void>;
};

type PhieuDayDu = {
  phieu: PhieuChamRecord;
  chiTiet: CtPhieuChamRecord[];
  minhChung?: MinhChungRecord;
  canhBao: string[];
  diemTB: string;
};

export default function Bc2XacNhan({ goi, toTruong, phieuList, onCapNhat }: Props) {
  const [danhSach, setDanhSach] = useState<PhieuDayDu[]>([]);
  const [chonSet, setChonSet] = useState<Set<string>>(new Set());
  const [soPhieuXem, setSoPhieuXem] = useState<string | null>(null);
  const [dangXuLy, setDangXuLy] = useState(false);
  const [thongBao, setThongBao] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);

  // Hộp thoại trả lại giám khảo
  const [moTraLai, setMoTraLai] = useState(false);
  const [ghiChuTraLai, setGhiChuTraLai] = useState("");

  const hvMap = useMemo(() => new Map(goi.hocVien.map((h) => [h.maHV, h])), [goi.hocVien]);
  const dtMap = useMemo(() => new Map(goi.dongTac.map((d) => [d.maDT, d])), [goi.dongTac]);
  const loiMap = useMemo(() => new Map(goi.loi.map((l) => [l.maLoi, l.tenLoi])), [goi.loi]);
  const coNhieuDe = useMemo(() => new Set(goi.dongTac.map((d) => d.maDe).filter(Boolean)).size > 1, [goi.dongTac]);

  const phieuCho = useMemo(
    () => phieuList.filter((p) => p.SoKH === goi.soKH && p.TrangThai === "Chưa xác nhận"),
    [phieuList, goi.soKH],
  );

  useEffect(() => {
    let huy = false;
    const nap = async () => {
      const kq: PhieuDayDu[] = [];
      for (const p of phieuCho) {
        const [cts, mc] = await Promise.all([
          deskDb.CT_PHIEUCHAM.where("SoPhieu").equals(p.SoPhieu).toArray(),
          deskDb.MINHCHUNG.where("SoPhieu").equals(p.SoPhieu).first(),
        ]);
        const maDe = p.MaDe || (cts[0] ? dtMap.get(cts[0].MaDT)?.maDe : undefined);
        const soMucBatBuoc =
          coNhieuDe && maDe ? goi.dongTac.filter((d) => d.maDe === maDe).length || 7 : goi.dongTac.length || 7;
        const canhBao: string[] = [];
        if (p.LanKT === 1 && cts.length < soMucBatBuoc) canhBao.push(`Thiếu điểm (${cts.length}/${soMucBatBuoc} mục)`);
        if (p.LanKT === 2 && cts.length < 1) canhBao.push("Phiếu phúc tra chưa có mục nào");
        for (const ct of cts) {
          const dt = dtMap.get(ct.MaDT);
          if (dt && (ct.Diem < 0 || ct.Diem > dt.diemToiDa)) {
            canhBao.push(`Mục ${dt.thuTu} vượt thang (${ct.Diem}/${dt.diemToiDa})`);
          }
        }
        if (!mc) canhBao.push("Chưa có ảnh phiếu giấy");
        if (p.MaCB === toTruong.maCB) canhBao.push("Tổ trưởng không tự xác nhận phiếu mình chấm");

        const tongDiem = cts.reduce((s, c) => s + c.Diem, 0);
        const tongMax = cts.reduce((s, c) => s + (dtMap.get(c.MaDT)?.diemToiDa ?? 0), 0);
        const diemTB =
          cts.length > 0
            ? (tongMax > 0 && tongMax <= 10.01
                ? Math.round(tongDiem * 100) / 100
                : Math.round((tongDiem / cts.length) * 100) / 100
              ).toFixed(2)
            : "—";
        kq.push({ phieu: p, chiTiet: cts, minhChung: mc, canhBao, diemTB });
      }
      if (!huy) {
        setDanhSach(kq);
        setChonSet((prev) => {
          const hopLe = new Set(kq.filter((x) => x.canhBao.length === 0).map((x) => x.phieu.SoPhieu));
          const next = new Set<string>();
          prev.forEach((sp) => {
            if (hopLe.has(sp)) next.add(sp);
          });
          return next;
        });
      }
    };
    void nap();
    return () => {
      huy = true;
    };
  }, [phieuCho, dtMap, toTruong.maCB]);

  const phieuDangXem = useMemo(
    () => danhSach.find((x) => x.phieu.SoPhieu === soPhieuXem) ?? null,
    [danhSach, soPhieuXem],
  );

  const toggleChon = (sp: string, hopLe: boolean) => {
    if (!hopLe) return;
    setChonSet((prev) => {
      const next = new Set(prev);
      if (next.has(sp)) next.delete(sp);
      else next.add(sp);
      return next;
    });
  };

  const chonTatCaHopLe = () => {
    const all = danhSach.filter((x) => x.canhBao.length === 0).map((x) => x.phieu.SoPhieu);
    setChonSet(new Set(all));
  };

  const xacNhanDaChon = async () => {
    if (chonSet.size === 0) return;
    setDangXuLy(true);
    setLoi(null);
    setThongBao(null);
    try {
      const ts = new Date().toISOString().replace("T", " ").slice(0, 19);
      let dem = 0;
      for (const item of danhSach) {
        if (!chonSet.has(item.phieu.SoPhieu)) continue;
        if (item.canhBao.length > 0) continue;
        const mkt = await tinhMaKiemTraLocal(
          item.phieu.SoPhieu,
          item.phieu.SoKH,
          item.phieu.MaHV,
          item.phieu.LanKT,
          item.chiTiet.map((c) => [c.MaDT, c.Diem]),
          "Đã xác nhận",
        );
        await deskDb.PHIEUCHAM.update(item.phieu.SoPhieu, {
          TrangThai: "Đã xác nhận",
          MaCBXacNhan: toTruong.maCB,
          ThoiDiemXacNhan: ts,
          MaKiemTra: mkt,
          DaDongBo: 0,
          GhiChuTraLai: null,
          CapNhatLuc: new Date().toISOString(),
        });
        dem++;
      }
      setChonSet(new Set());
      setSoPhieuXem(null);
      await onCapNhat();
      setThongBao(`Đã xác nhận và khoá ${dem} phiếu chấm — chuyển sang hàng đợi đồng bộ (BC-3).`);
    } catch (err) {
      setLoi(err instanceof Error ? err.message : "Lỗi khi xác nhận phiếu");
    } finally {
      setDangXuLy(false);
    }
  };

  const traLaiGiamKhao = async () => {
    if (!phieuDangXem) return;
    if (!ghiChuTraLai.trim()) {
      setLoi("Vui lòng nhập ghi chú lý do trả lại cho giám khảo");
      return;
    }
    setDangXuLy(true);
    setLoi(null);
    try {
      await deskDb.PHIEUCHAM.update(phieuDangXem.phieu.SoPhieu, {
        GhiChuTraLai: ghiChuTraLai.trim(),
        CapNhatLuc: new Date().toISOString(),
      });
      setMoTraLai(false);
      setGhiChuTraLai("");
      await onCapNhat();
      setThongBao(`Đã trả lại phiếu ${phieuDangXem.phieu.SoPhieu} cho giám khảo.`);
    } catch (err) {
      setLoi(err instanceof Error ? err.message : "Không trả lại được phiếu");
    } finally {
      setDangXuLy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-slate-300 bg-white p-4">
        <div>
          <h2 className="text-xl font-bold text-slate-950">BC-2 · Xác nhận phiếu chấm ({danhSach.length} phiếu chờ)</h2>
          <p className="text-base text-slate-800">
            Kiểm tra cảnh báo và đối chiếu ảnh phiếu giấy trước khi ký xác nhận. Phiếu có cảnh báo không chọn được.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={chonTatCaHopLe}
            className="min-h-[48px] rounded-lg border-2 border-slate-600 bg-white px-4 text-base font-semibold text-slate-950 hover:bg-slate-100"
          >
            Chọn tất cả hợp lệ
          </button>
          <button
            type="button"
            disabled={chonSet.size === 0 || dangXuLy}
            onClick={() => void xacNhanDaChon()}
            className="min-h-[48px] rounded-lg bg-[#0B5D38] px-6 text-base font-bold text-white shadow-sm hover:bg-[#084429] disabled:bg-slate-400"
          >
            {dangXuLy ? "Đang xác nhận..." : `Xác nhận các phiếu đã chọn (${chonSet.size})`}
          </button>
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Bảng phiếu chờ xác nhận */}
        <div className="rounded-xl border-2 border-slate-300 bg-white p-4">
          <div className="overflow-x-auto">
            <table className="min-w-full text-base">
              <thead>
                <tr className="border-b-2 border-slate-300 text-left text-slate-900">
                  <th className="px-2 py-2">Chọn</th>
                  <th className="px-2 py-2">Học viên</th>
                  <th className="px-2 py-2">ĐTB</th>
                  <th className="px-2 py-2">Cảnh báo</th>
                </tr>
              </thead>
              <tbody>
                {danhSach.map((item) => {
                  const hv = hvMap.get(item.phieu.MaHV);
                  const hopLe = item.canhBao.length === 0;
                  const dangXem = soPhieuXem === item.phieu.SoPhieu;
                  return (
                    <tr
                      key={item.phieu.SoPhieu}
                      onClick={() => setSoPhieuXem(item.phieu.SoPhieu)}
                      className={`cursor-pointer border-b border-slate-200 ${
                        dangXem ? "bg-emerald-50" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-2 py-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          disabled={!hopLe}
                          checked={chonSet.has(item.phieu.SoPhieu)}
                          onChange={() => toggleChon(item.phieu.SoPhieu, hopLe)}
                          className="h-5 w-5 rounded border-slate-500 disabled:opacity-40"
                        />
                      </td>
                      <td className="px-2 py-3">
                        <div className="font-bold text-slate-950">{hv?.hoTenChe ?? item.phieu.MaHV}</div>
                        <div className="font-mono text-sm text-slate-800">
                          {item.phieu.MaHV} · GK: {item.phieu.MaCB}
                        </div>
                      </td>
                      <td className="px-2 py-3 font-bold tabular-nums text-[#084429]">{item.diemTB}</td>
                      <td className="px-2 py-3">
                        {hopLe ? (
                          <span className="inline-block rounded-full bg-green-100 px-3 py-1 text-sm font-bold text-green-900">
                            Hợp lệ
                          </span>
                        ) : (
                          <div className="space-y-1">
                            {item.canhBao.map((cb) => (
                              <div key={cb} className="rounded bg-red-100 px-2 py-0.5 text-sm font-bold text-red-900">
                                {cb}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {danhSach.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-base font-medium text-slate-700">
                      Không có phiếu nào đang chờ xác nhận.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Đối chiếu chi tiết phiếu + ảnh phiếu giấy cạnh nhau */}
        <div className="rounded-xl border-2 border-slate-300 bg-white p-4">
          {!phieuDangXem ? (
            <div className="py-12 text-center text-base font-semibold text-slate-700">
              Bấm một dòng bên trái để đối chiếu chi tiết điểm và ảnh phiếu giấy.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <div className="text-lg font-bold text-slate-950">
                    {hvMap.get(phieuDangXem.phieu.MaHV)?.hoTenChe ?? phieuDangXem.phieu.MaHV} ({phieuDangXem.phieu.MaHV})
                  </div>
                  <div className="text-sm font-medium text-slate-800">
                    Số phiếu: {phieuDangXem.phieu.SoPhieu} · Giám khảo: {phieuDangXem.phieu.MaCB}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setGhiChuTraLai(phieuDangXem.phieu.GhiChuTraLai ?? "");
                    setMoTraLai(true);
                  }}
                  className="min-h-[44px] rounded-lg border-2 border-red-700 bg-red-50 px-4 text-base font-bold text-red-900 hover:bg-red-100"
                >
                  Trả lại giám khảo
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  {(() => {
                    const maDeXem =
                      phieuDangXem.phieu.MaDe ||
                      (phieuDangXem.chiTiet[0] ? dtMap.get(phieuDangXem.chiTiet[0].MaDT)?.maDe : undefined);
                    const dsMucXem =
                      coNhieuDe && maDeXem ? goi.dongTac.filter((d) => d.maDe === maDeXem) : goi.dongTac;
                    const tenDeXem = dsMucXem[0]?.tenDe || maDeXem;
                    return (
                      <>
                        <h3 className="mb-2 text-base font-bold text-slate-950">
                          {tenDeXem ? `${tenDeXem} — Tổng điểm: ${phieuDangXem.diemTB}` : `Điểm chi tiết (ĐTB: ${phieuDangXem.diemTB})`}
                        </h3>
                        <ul className="space-y-1.5 text-base">
                          {dsMucXem.map((dt) => {
                            const ct = phieuDangXem.chiTiet.find((c) => c.MaDT === dt.maDT);
                            return (
                              <li
                                key={dt.maDT}
                                className="flex items-center justify-between gap-2 rounded border border-slate-200 px-3 py-1.5"
                              >
                                <span className="font-medium text-slate-900">
                                  {dt.thuTu}. {dt.tenDT}
                                  {ct?.MaLoi && (
                                    <span className="ml-1 text-sm text-amber-900">({loiMap.get(ct.MaLoi) ?? ct.MaLoi})</span>
                                  )}
                                </span>
                                <span className="whitespace-nowrap font-bold tabular-nums text-[#084429]">
                                  {ct ? `${ct.Diem}/${dt.diemToiDa}` : "Thiếu"}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </>
                    );
                  })()}
                </div>

                <div>
                  <h3 className="mb-2 text-base font-bold text-slate-950">Ảnh phiếu giấy</h3>
                  {phieuDangXem.minhChung ? (
                    <div className="space-y-2">
                      <img
                        src={phieuDangXem.minhChung.DataUrl}
                        alt="Ảnh phiếu chấm giấy"
                        className="max-h-72 w-full rounded-lg border-2 border-slate-300 object-contain"
                      />
                      <div className="truncate font-mono text-xs text-slate-800">
                        SHA-256: {phieuDangXem.minhChung.MaBamTep}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg border-2 border-dashed border-red-500 bg-red-50 p-6 text-center text-base font-bold text-red-900">
                      Chưa có ảnh phiếu chấm giấy!
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Hộp thoại trả lại giám khảo */}
      {moTraLai && phieuDangXem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-slate-950">Trả lại phiếu cho giám khảo</h3>
            <p className="mt-1 text-base text-slate-800">{phieuDangXem.phieu.SoPhieu}</p>
            <textarea
              rows={3}
              value={ghiChuTraLai}
              onChange={(e) => setGhiChuTraLai(e.target.value)}
              placeholder="Nhập lý do trả lại (ảnh mờ, sai điểm động tác...)"
              className="mt-3 w-full rounded-lg border-2 border-slate-400 p-3 text-base text-slate-950"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMoTraLai(false)}
                className="min-h-[48px] rounded-lg border-2 border-slate-400 bg-white px-4 text-base font-semibold text-slate-900"
              >
                Huỷ
              </button>
              <button
                type="button"
                disabled={dangXuLy}
                onClick={() => void traLaiGiamKhao()}
                className="min-h-[48px] rounded-lg bg-red-700 px-5 text-base font-bold text-white"
              >
                Xác nhận trả lại
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
