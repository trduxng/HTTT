/**
 * MC-7: Luyện tập điều lệnh (Giai đoạn 2 — chỉ hiện khi HTTT_PHAM_VI=day-du).
 * Gồm 2 thẻ:
 *  1. Đăng ký luyện tập (MB06) kèm gợi ý học viên ưu tiên theo công thức QD3.
 *  2. Nhận xét lỗi động tác sau buổi tập (MB07) cho cán bộ hướng dẫn Khoa QSC.
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import { api, LoiApi } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import { Button, Card, EmptyState, kieuInput, O, PageHeader, StatusBadge } from "../../shared/ui";

type DonViOpt = { maDV: string; tenDV: string };
type BaiOpt = { maBai: string; tenBai: string; diaDiem: string };
type CanBoOpt = { maCB: string; hoTen: string; chucVu: string };
type LoiOpt = { maLoi: string; maDT: string; tenDT: string; tenLoi: string };
type GoiYHV = {
  maHV: string;
  hoTen: string;
  maDV: string;
  daiDoi: string | null;
  khongDat: number;
  loiLap: number;
  diemDuoi5: number;
  diemUuTien: number;
};

type PhieuDangKy = {
  soPDK: string;
  maDV: string;
  tenDV: string;
  ngayLap: string;
  ngayTap: string;
  buoi: string;
  maBai: string;
  tenBai: string;
  maCBHuongDan: string;
  tenCBHuongDan: string;
  hocVien: Array<{ maHV: string; hoTen: string; maDV: string; ghiChu: string }>;
};

type PhieuNhanXet = {
  soPNX: string;
  soPDK: string;
  maHV: string;
  hoTenHV: string;
  tenCB: string;
  ngayLap: string;
  ngayTap: string;
  buoi: string;
  ketQuaSauBuoi: string;
  chiTiet: Array<{
    maLoi: string;
    tenLoi: string;
    tenDT: string;
    mucDo: string;
    huongKhacPhuc: string;
    moTaThem: string;
  }>;
};

type DongLoiNhap = { maLoi: string; mucDo: "Nhẹ" | "Trung bình" | "Nặng"; huongKhacPhuc: string; moTaThem: string };

export default function LuyenTap() {
  const { co } = useAuth();
  const coDangKy = co("LUYENTAP.DANGKY");
  const coNhanXet = co("LUYENTAP.NHANXET");

  const [tab, setTab] = useState<"mb06" | "mb07">(coDangKy ? "mb06" : "mb07");
  const [donVi, setDonVi] = useState<DonViOpt[]>([]);
  const [baiList, setBaiList] = useState<BaiOpt[]>([]);
  const [cbList, setCbList] = useState<CanBoOpt[]>([]);
  const [loiList, setLoiList] = useState<LoiOpt[]>([]);
  const [goiY, setGoiY] = useState<GoiYHV[]>([]);
  const [dsPDK, setDsPDK] = useState<PhieuDangKy[]>([]);
  const [dsPNX, setDsPNX] = useState<PhieuNhanXet[]>([]);

  // Form MB06
  const [maDV, setMaDV] = useState("");
  const [ngayTap, setNgayTap] = useState(() => new Date().toISOString().slice(0, 10));
  const [buoi, setBuoi] = useState<"Sáng" | "Chiều">("Chiều");
  const [maBai, setMaBai] = useState("");
  const [maCBHuongDan, setMaCBHuongDan] = useState("");
  const [hvChon, setHvChon] = useState<Set<string>>(new Set());

  // Form MB07
  const [soPDKChon, setSoPDKChon] = useState("");
  const [maHVChon, setMaHVChon] = useState("");
  const [ketQuaSauBuoi, setKetQuaSauBuoi] = useState<"Đạt yêu cầu" | "Cần luyện tập tiếp">("Cần luyện tập tiếp");
  const [dsLoiNhap, setDsLoiNhap] = useState<DongLoiNhap[]>([
    { maLoi: "", mucDo: "Trung bình", huongKhacPhuc: "", moTaThem: "" },
  ]);

  const [dangTai, setDangTai] = useState(true);
  const [dangLuu, setDangLuu] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

  const taiDuLieu = useCallback(async () => {
    setDangTai(true);
    setLoi(null);
    try {
      const [dm, pdk, pnx] = await Promise.all([
        api<{
          donVi: DonViOpt[];
          baiKiemTra: BaiOpt[];
          canBoHuongDan: CanBoOpt[];
          loiDongTac: LoiOpt[];
          goiYUuTien: GoiYHV[];
        }>("/luyen-tap/danh-muc"),
        api<{ phieuDangKy: PhieuDangKy[] }>("/luyen-tap/dang-ky"),
        api<{ phieuNhanXet: PhieuNhanXet[] }>("/luyen-tap/nhan-xet"),
      ]);
      setDonVi(dm.donVi);
      setBaiList(dm.baiKiemTra);
      setCbList(dm.canBoHuongDan);
      setLoiList(dm.loiDongTac);
      setGoiY(dm.goiYUuTien);
      setDsPDK(pdk.phieuDangKy);
      setDsPNX(pnx.phieuNhanXet);

      if (!maDV && dm.donVi[0]) setMaDV(dm.donVi[0].maDV);
      if (!maBai && dm.baiKiemTra[0]) setMaBai(dm.baiKiemTra[0].maBai);
      if (!maCBHuongDan && dm.canBoHuongDan[0]) setMaCBHuongDan(dm.canBoHuongDan[0].maCB);
      if (!soPDKChon && pdk.phieuDangKy[0]) {
        setSoPDKChon(pdk.phieuDangKy[0].soPDK);
        setMaHVChon(pdk.phieuDangKy[0].hocVien[0]?.maHV ?? "");
      }
      if (dm.loiDongTac[0]) {
        setDsLoiNhap((prev) =>
          prev.map((d, idx) => (idx === 0 && !d.maLoi ? { ...d, maLoi: dm.loiDongTac[0]!.maLoi } : d)),
        );
      }
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không tải được dữ liệu luyện tập");
    } finally {
      setDangTai(false);
    }
  }, [maDV, maBai, maCBHuongDan, soPDKChon]);

  useEffect(() => {
    void taiDuLieu();
  }, [taiDuLieu]);

  const goiYTheoDV = useMemo(
    () => goiY.filter((g) => !maDV || g.daiDoi === maDV || g.maDV === maDV),
    [goiY, maDV],
  );

  const pdkDangChon = useMemo(() => dsPDK.find((p) => p.soPDK === soPDKChon), [dsPDK, soPDKChon]);

  const toggleHV = (maHV: string) => {
    setHvChon((prev) => {
      const next = new Set(prev);
      if (next.has(maHV)) next.delete(maHV);
      else next.add(maHV);
      return next;
    });
  };

  const lapPhieuDangKy = async () => {
    if (hvChon.size === 0) {
      setLoi("Vui lòng chọn ít nhất 1 học viên trong bảng gợi ý ưu tiên");
      return;
    }
    setDangLuu(true);
    setLoi(null);
    setThongBao(null);
    try {
      const res = await api<{ soPDK: string }>("/luyen-tap/dang-ky", {
        method: "POST",
        body: {
          maDV,
          ngayTap,
          buoi,
          maBai,
          maCBHuongDan,
          hocVien: [...hvChon].map((id) => ({ maHV: id })),
        },
      });
      setHvChon(new Set());
      setThongBao(`Đã lập phiếu đăng ký luyện tập ${res.soPDK}`);
      await taiDuLieu();
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không lập được phiếu đăng ký luyện tập");
    } finally {
      setDangLuu(false);
    }
  };

  const lapPhieuNhanXet = async () => {
    if (!soPDKChon || !maHVChon) {
      setLoi("Vui lòng chọn phiếu đăng ký và học viên");
      return;
    }
    const hopLe = dsLoiNhap.filter((d) => d.maLoi && d.huongKhacPhuc.trim());
    if (hopLe.length === 0) {
      setLoi("Cần nhập ít nhất 1 lỗi động tác kèm hướng khắc phục");
      return;
    }
    setDangLuu(true);
    setLoi(null);
    setThongBao(null);
    try {
      const res = await api<{ soPNX: string }>("/luyen-tap/nhan-xet", {
        method: "POST",
        body: {
          soPDK: soPDKChon,
          maHV: maHVChon,
          ketQuaSauBuoi,
          chiTiet: hopLe.map((d) => ({
            maLoi: d.maLoi,
            mucDo: d.mucDo,
            huongKhacPhuc: d.huongKhacPhuc.trim(),
            moTaThem: d.moTaThem.trim() || undefined,
          })),
        },
      });
      setThongBao(`Đã lập phiếu nhận xét ${res.soPNX} cho học viên ${maHVChon}`);
      setDsLoiNhap([{ maLoi: loiList[0]?.maLoi ?? "", mucDo: "Trung bình", huongKhacPhuc: "", moTaThem: "" }]);
      await taiDuLieu();
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không lập được phiếu nhận xét");
    } finally {
      setDangLuu(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        tieuDe="Luyện tập điều lệnh"
        moTa="Lập Phiếu đăng ký luyện tập bổ sung theo gợi ý ưu tiên và Phiếu nhận xét luyện tập lỗi động tác."
        maBaoCao="Phiếu đăng ký & Phiếu nhận xét luyện tập"
        chiXem={!coDangKy && !coNhanXet}
        nutChinh={
          tab === "mb06" && coDangKy ? (
            <Button bien="chinh" disabled={dangLuu || hvChon.size === 0} onClick={() => void lapPhieuDangKy()}>
              {dangLuu ? "Đang lưu..." : `Lập phiếu đăng ký (${hvChon.size} HV)`}
            </Button>
          ) : tab === "mb07" && coNhanXet ? (
            <Button bien="chinh" disabled={dangLuu || !soPDKChon || !maHVChon} onClick={() => void lapPhieuNhanXet()}>
              {dangLuu ? "Đang lưu..." : "Lưu phiếu nhận xét"}
            </Button>
          ) : undefined
        }
      />

      {/* 2 thẻ chuyển đổi MB06 / MB07 */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setTab("mb06")}
          className={`rounded-md px-4 py-2 text-sm font-semibold ${
            tab === "mb06" ? "bg-[#0B5D38] text-white" : "bg-white text-slate-700 hover:bg-slate-100"
          }`}
        >
          Phiếu đăng ký luyện tập
        </button>
        <button
          type="button"
          onClick={() => setTab("mb07")}
          className={`rounded-md px-4 py-2 text-sm font-semibold ${
            tab === "mb07" ? "bg-[#0B5D38] text-white" : "bg-white text-slate-700 hover:bg-slate-100"
          }`}
        >
          Phiếu nhận xét luyện tập
        </button>
      </div>

      {loi && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
          {loi}
        </div>
      )}
      {thongBao && (
        <div className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
          {thongBao}
        </div>
      )}

      {dangTai ? (
        <div className="text-sm text-slate-600">Đang tải dữ liệu luyện tập...</div>
      ) : tab === "mb06" ? (
        <div className="space-y-4">
          {coDangKy && (
            <Card tieuDe="Lập phiếu đăng ký luyện tập mới">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <O nhan="Đơn vị">
                  <select
                    value={maDV}
                    onChange={(e) => {
                      setMaDV(e.target.value);
                      setHvChon(new Set());
                    }}
                    className={kieuInput}
                  >
                    {donVi.map((d) => (
                      <option key={d.maDV} value={d.maDV}>
                        {d.tenDV} ({d.maDV})
                      </option>
                    ))}
                  </select>
                </O>
                <O nhan="Ngày tập">
                  <input type="date" value={ngayTap} onChange={(e) => setNgayTap(e.target.value)} className={kieuInput} />
                </O>
                <O nhan="Buổi">
                  <select
                    value={buoi}
                    onChange={(e) => setBuoi(e.target.value as "Sáng" | "Chiều")}
                    className={kieuInput}
                  >
                    <option value="Sáng">Sáng</option>
                    <option value="Chiều">Chiều</option>
                  </select>
                </O>
                <O nhan="Bãi tập">
                  <select value={maBai} onChange={(e) => setMaBai(e.target.value)} className={kieuInput}>
                    {baiList.map((b) => (
                      <option key={b.maBai} value={b.maBai}>
                        {b.tenBai}
                      </option>
                    ))}
                  </select>
                </O>
                <O nhan="Cán bộ hướng dẫn">
                  <select value={maCBHuongDan} onChange={(e) => setMaCBHuongDan(e.target.value)} className={kieuInput}>
                    {cbList.map((c) => (
                      <option key={c.maCB} value={c.maCB}>
                        {c.hoTen}
                      </option>
                    ))}
                  </select>
                </O>
              </div>

              <div className="mt-4">
                <div className="mb-2 text-sm font-semibold text-slate-800">
                  Gợi ý học viên ưu tiên luyện tập theo quy tắc QD3 (3×Không đạt + 2×Lỗi lặp + 1×Điểm&lt;5)
                </div>
                <div className="max-h-64 overflow-auto rounded border border-slate-200">
                  <table className="min-w-full text-sm">
                    <thead className="sticky top-0 bg-slate-50">
                      <tr className="border-b border-slate-200 text-left text-slate-600">
                        <th className="px-3 py-2">Chọn</th>
                        <th className="px-3 py-2">Mã HV</th>
                        <th className="px-3 py-2">Họ tên</th>
                        <th className="px-3 py-2">Lớp</th>
                        <th className="px-3 py-2 text-right">Điểm ưu tiên QD3</th>
                      </tr>
                    </thead>
                    <tbody>
                      {goiYTheoDV.map((g) => (
                        <tr key={g.maHV} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={hvChon.has(g.maHV)}
                              onChange={() => toggleHV(g.maHV)}
                              className="h-4 w-4"
                            />
                          </td>
                          <td className="px-3 py-2 font-mono text-xs">{g.maHV}</td>
                          <td className="px-3 py-2 font-medium text-slate-900">{g.hoTen}</td>
                          <td className="px-3 py-2 text-slate-700">{g.maDV}</td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-blue-800">
                            {g.diemUuTien}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card>
          )}

          <Card tieuDe={`Danh sách phiếu đăng ký đã lập (${dsPDK.length})`}>
            {dsPDK.length === 0 ? (
              <EmptyState tieuDe="Chưa có phiếu đăng ký luyện tập" />
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-600">
                      <th className="px-3 py-2">Số phiếu</th>
                      <th className="px-3 py-2">Đơn vị</th>
                      <th className="px-3 py-2">Ngày / Buổi</th>
                      <th className="px-3 py-2">Bãi tập</th>
                      <th className="px-3 py-2">Cán bộ hướng dẫn</th>
                      <th className="px-3 py-2 text-right">Số HV</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dsPDK.map((p) => (
                      <tr key={p.soPDK} className="border-b border-slate-100">
                        <td className="px-3 py-2 font-mono text-xs font-semibold">{p.soPDK}</td>
                        <td className="px-3 py-2">{p.tenDV}</td>
                        <td className="px-3 py-2">
                          {p.ngayTap} · {p.buoi}
                        </td>
                        <td className="px-3 py-2">{p.tenBai}</td>
                        <td className="px-3 py-2">{p.tenCBHuongDan}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">{p.hocVien.length}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          {coNhanXet && (
            <Card tieuDe="Lập phiếu nhận xét luyện tập">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <O nhan="Phiếu đăng ký luyện tập">
                  <select
                    value={soPDKChon}
                    onChange={(e) => {
                      setSoPDKChon(e.target.value);
                      const p = dsPDK.find((x) => x.soPDK === e.target.value);
                      setMaHVChon(p?.hocVien[0]?.maHV ?? "");
                    }}
                    className={kieuInput}
                  >
                    <option value="">-- Chọn phiếu đăng ký --</option>
                    {dsPDK.map((p) => (
                      <option key={p.soPDK} value={p.soPDK}>
                        {p.soPDK} · {p.tenDV} ({p.ngayTap})
                      </option>
                    ))}
                  </select>
                </O>
                <O nhan="Học viên">
                  <select value={maHVChon} onChange={(e) => setMaHVChon(e.target.value)} className={kieuInput}>
                    <option value="">-- Chọn học viên --</option>
                    {(pdkDangChon?.hocVien ?? []).map((h) => (
                      <option key={h.maHV} value={h.maHV}>
                        {h.maHV} · {h.hoTen}
                      </option>
                    ))}
                  </select>
                </O>
                <O nhan="Kết quả sau buổi tập">
                  <select
                    value={ketQuaSauBuoi}
                    onChange={(e) => setKetQuaSauBuoi(e.target.value as "Đạt yêu cầu" | "Cần luyện tập tiếp")}
                    className={kieuInput}
                  >
                    <option value="Đạt yêu cầu">Đạt yêu cầu</option>
                    <option value="Cần luyện tập tiếp">Cần luyện tập tiếp</option>
                  </select>
                </O>
              </div>

              <div className="mt-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-800">Chi tiết lỗi động tác & hướng khắc phục</span>
                  <Button
                    bien="phu"
                    onClick={() =>
                      setDsLoiNhap((prev) => [
                        ...prev,
                        { maLoi: loiList[0]?.maLoi ?? "", mucDo: "Trung bình", huongKhacPhuc: "", moTaThem: "" },
                      ])
                    }
                  >
                    + Thêm lỗi
                  </Button>
                </div>
                {dsLoiNhap.map((dong, idx) => (
                  <div key={idx} className="grid grid-cols-1 gap-2 rounded border border-slate-200 p-2 sm:grid-cols-4">
                    <select
                      value={dong.maLoi}
                      onChange={(e) =>
                        setDsLoiNhap((prev) => prev.map((x, i) => (i === idx ? { ...x, maLoi: e.target.value } : x)))
                      }
                      className={kieuInput}
                    >
                      {loiList.map((l) => (
                        <option key={l.maLoi} value={l.maLoi}>
                          {l.tenDT} — {l.tenLoi}
                        </option>
                      ))}
                    </select>
                    <select
                      value={dong.mucDo}
                      onChange={(e) =>
                        setDsLoiNhap((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, mucDo: e.target.value as "Nhẹ" | "Trung bình" | "Nặng" } : x,
                          ),
                        )
                      }
                      className={kieuInput}
                    >
                      <option value="Nhẹ">Nhẹ</option>
                      <option value="Trung bình">Trung bình</option>
                      <option value="Nặng">Nặng</option>
                    </select>
                    <input
                      type="text"
                      value={dong.huongKhacPhuc}
                      onChange={(e) =>
                        setDsLoiNhap((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, huongKhacPhuc: e.target.value } : x)),
                        )
                      }
                      placeholder="Hướng khắc phục (bắt buộc)..."
                      className={`${kieuInput} sm:col-span-2`}
                    />
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card tieuDe={`Phiếu nhận xét đã lập (${dsPNX.length})`}>
            {dsPNX.length === 0 ? (
              <EmptyState tieuDe="Chưa có phiếu nhận xét luyện tập" />
            ) : (
              <div className="space-y-3">
                {dsPNX.map((p) => (
                  <div key={p.soPNX} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-slate-900">
                        {p.soPNX} · {p.maHV} ({p.hoTenHV}) · Buổi {p.ngayTap} ({p.buoi})
                      </div>
                      <StatusBadge mau={p.ketQuaSauBuoi === "Đạt yêu cầu" ? "xanh" : "vang"}>
                        {p.ketQuaSauBuoi}
                      </StatusBadge>
                    </div>
                    <ul className="mt-2 space-y-1 text-sm text-slate-700">
                      {p.chiTiet.map((c) => (
                        <li key={c.maLoi}>
                          <strong>
                            {c.tenDT} — {c.tenLoi}
                          </strong>{" "}
                          ({c.mucDo}): {c.huongKhacPhuc}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
