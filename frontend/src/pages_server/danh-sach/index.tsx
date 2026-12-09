/**
 * MC-2: Danh sách dự kiểm tra (MB02) và Xuất gói danh mục cho bàn chấm.
 * - Chỉ huy đơn vị (DANHSACH.LAP): xem danh sách học viên của đơn vị mình lấy sẵn từ HOCVIEN, tick Vắng + lý do.
 * - Trợ lý Ban Quân huấn (DANHSACH.CHOT): xem 6 thẻ đại đội c1-c6, đối chiếu quân số, Trả lại kèm ghi chú hoặc Chốt,
 *   và nút chính duy nhất "Xuất gói danh mục cho bàn chấm".
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import { api, LoiApi } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  kieuInput,
  O,
  PageHeader,
  StatusBadge,
  type MauTrangThai,
} from "../../shared/ui";

type DotOption = {
  soKH: string;
  namHoc: string;
  dotKT: number;
  tuNgay: string;
  denNgay: string;
};

type BanChamOption = {
  maBan: string;
  maBai: string;
  tenBai: string;
  diaDiem: string;
  trangThai: string;
};

type TrangThaiDS = "Chưa gửi" | "Chờ đối chiếu" | "Sai lệch" | "Trả lại" | "Đã chốt";

type DaiDoiItem = {
  maDV: string;
  tenDV: string;
  soDS: string | null;
  ngayLap: string | null;
  quanSoThucTe: number;
  quanSoKhaiBao: number;
  soDongChiTiet: number;
  soDuKiemTra: number;
  soKiemTraBu: number;
  trangThai: TrangThaiDS;
  ghiChuTraLai: string | null;
};

type TongHopResponse = {
  soKH: string;
  keHoach: DotOption;
  daiDoi: DaiDoiItem[];
  daChotTatCa: boolean;
};

type HocVienDong = {
  maHV: string;
  hoTen: string;
  maDV: string;
  tenLop: string;
  tenCapBac: string;
  tenNganh: string;
  trangThai: "Dự kiểm tra" | "Kiểm tra bù";
  lyDoVang: string;
};

type ChiTietDaiDoiResponse = {
  soKH: string;
  maDV: string;
  tenDV: string;
  soDS: string | null;
  trangThai: TrangThaiDS;
  ghiChuTraLai: string | null;
  quanSoThucTe: number;
  hocVien: HocVienDong[];
};

const MAU_TRANG_THAI: Record<TrangThaiDS, MauTrangThai> = {
  "Đã chốt": "xanh",
  "Chờ đối chiếu": "vang",
  "Sai lệch": "do",
  "Trả lại": "do",
  "Chưa gửi": "xam",
};

type PhanChiaBan = {
  maBan: string;
  maBai: string;
  tenBai: string;
  coLich: boolean;
  daiDoi: Array<{ maDV: string; tenDV: string; ngayKT: string; buoi: string; soHV: number }>;
  soHocVien: number;
};
type PhanChiaResponse = { soKH: string; coLich: boolean; ban: PhanChiaBan[]; daiDoiChuaCoBan: string[] };

const ngayNgan = (iso: string) => (iso && iso.length >= 10 ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : iso);

export default function DanhSach() {
  const { co } = useAuth();
  const laTroLy = co("DANHSACH.CHOT");
  // Chỉ huy đơn vị lập danh sách; trợ lý đối chiếu, chốt; các cấp khác chỉ xem.
  const duocLap = co("DANHSACH.LAP");
  const chiXem = !laTroLy && !duocLap;

  const [dsDot, setDsDot] = useState<DotOption[]>([]);
  const [dsBan, setDsBan] = useState<BanChamOption[]>([]);
  const [soKH, setSoKH] = useState<string>("");
  const [tongHop, setTongHop] = useState<TongHopResponse | null>(null);
  const [maDVChon, setMaDVChon] = useState<string>("");
  const [chiTiet, setChiTiet] = useState<ChiTietDaiDoiResponse | null>(null);
  const [dsHocVien, setDsHocVien] = useState<HocVienDong[]>([]);
  const [tuKhoa, setTuKhoa] = useState("");
  const [chiXemVang, setChiXemVang] = useState(false);

  const [dangTai, setDangTai] = useState(true);
  const [dangLuu, setDangLuu] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

  // Hộp thoại trả lại (Trợ lý)
  const [moTraLai, setMoTraLai] = useState(false);
  const [ghiChuTraLai, setGhiChuTraLai] = useState("");

  // Hộp thoại xuất gói cho bàn chấm (Trợ lý)
  const [moXuatGoi, setMoXuatGoi] = useState(false);
  const [maBanXuat, setMaBanXuat] = useState("BAN01");
  const [dangXuatGoi, setDangXuatGoi] = useState(false);
  const [phanChia, setPhanChia] = useState<PhanChiaResponse | null>(null);

  // Xem trước cách chia học viên cho từng bàn khi mở hộp thoại xuất gói
  useEffect(() => {
    if (!moXuatGoi || !soKH) return;
    let huy = false;
    setPhanChia(null);
    api<PhanChiaResponse>(`/desk/package-preview?soKH=${encodeURIComponent(soKH)}`)
      .then((res) => {
        if (!huy) setPhanChia(res);
      })
      .catch(() => {
        if (!huy) setPhanChia(null);
      });
    return () => {
      huy = true;
    };
  }, [moXuatGoi, soKH]);

  // Nạp danh sách đợt & bàn chấm
  useEffect(() => {
    let huy = false;
    api<{ dot: DotOption[]; banCham: BanChamOption[] }>("/danh-sach/dot")
      .then((res) => {
        if (huy) return;
        setDsDot(res.dot);
        setDsBan(res.banCham);
        if (res.dot[0]) setSoKH(res.dot[0].soKH);
        if (res.banCham[0]) setMaBanXuat(res.banCham[0].maBan);
      })
      .catch((err) => {
        if (!huy) setLoi(err instanceof LoiApi ? err.thongBao : "Không tải được danh sách đợt kiểm tra");
      })
      .finally(() => {
        if (!huy) setDangTai(false);
      });
    return () => {
      huy = true;
    };
  }, []);

  const taiTongHop = useCallback(async (kh: string) => {
    if (!kh) return;
    setDangTai(true);
    setLoi(null);
    try {
      const res = await api<TongHopResponse>(`/danh-sach?soKH=${encodeURIComponent(kh)}`);
      setTongHop(res);
      setMaDVChon((cu) => {
        if (cu && res.daiDoi.some((d) => d.maDV === cu)) return cu;
        return res.daiDoi[0]?.maDV ?? "";
      });
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không tải được tổng hợp danh sách");
    } finally {
      setDangTai(false);
    }
  }, []);

  useEffect(() => {
    if (soKH) void taiTongHop(soKH);
  }, [soKH, taiTongHop]);

  const taiChiTiet = useCallback(async (kh: string, maDV: string) => {
    if (!kh || !maDV) {
      setChiTiet(null);
      setDsHocVien([]);
      return;
    }
    setLoi(null);
    try {
      const res = await api<ChiTietDaiDoiResponse>(
        `/danh-sach/${encodeURIComponent(maDV)}?soKH=${encodeURIComponent(kh)}`,
      );
      setChiTiet(res);
      setDsHocVien(res.hocVien);
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không tải được chi tiết đại đội");
    }
  }, []);

  useEffect(() => {
    if (soKH && maDVChon) void taiChiTiet(soKH, maDVChon);
  }, [soKH, maDVChon, taiChiTiet]);

  const hvHienThi = useMemo(() => {
    const q = tuKhoa.trim().toLowerCase();
    return dsHocVien.filter((hv) => {
      if (chiXemVang && hv.trangThai !== "Kiểm tra bù") return false;
      if (!q) return true;
      return (
        hv.maHV.toLowerCase().includes(q) ||
        hv.hoTen.toLowerCase().includes(q) ||
        hv.tenLop.toLowerCase().includes(q)
      );
    });
  }, [dsHocVien, tuKhoa, chiXemVang]);

  const soVangHienTai = useMemo(
    () => dsHocVien.filter((hv) => hv.trangThai === "Kiểm tra bù").length,
    [dsHocVien],
  );

  const daKhoaSua = !duocLap || chiTiet?.trangThai === "Đã chốt";

  const doiVang = (maHV: string, vang: boolean) => {
    setDsHocVien((prev) =>
      prev.map((hv) =>
        hv.maHV === maHV
          ? {
              ...hv,
              trangThai: vang ? "Kiểm tra bù" : "Dự kiểm tra",
              lyDoVang: vang ? hv.lyDoVang : "",
            }
          : hv,
      ),
    );
  };

  const doiLyDoVang = (maHV: string, lyDo: string) => {
    setDsHocVien((prev) => prev.map((hv) => (hv.maHV === maHV ? { ...hv, lyDoVang: lyDo } : hv)));
  };

  const luuDanhSach = async () => {
    if (!soKH || !maDVChon) return;
    const thieuLyDo = dsHocVien.find((hv) => hv.trangThai === "Kiểm tra bù" && !hv.lyDoVang.trim());
    if (thieuLyDo) {
      setLoi(`Vui lòng nhập lý do vắng cho học viên ${thieuLyDo.maHV} (${thieuLyDo.hoTen})`);
      return;
    }
    setDangLuu(true);
    setLoi(null);
    setThongBao(null);
    try {
      await api(`/danh-sach/${encodeURIComponent(maDVChon)}`, {
        method: "PUT",
        body: {
          soKH,
          hocVien: dsHocVien.map((hv) => ({
            maHV: hv.maHV,
            trangThai: hv.trangThai,
            lyDoVang: hv.trangThai === "Kiểm tra bù" ? hv.lyDoVang.trim() : null,
          })),
        },
      });
      setThongBao(`Đã lưu và gửi đối chiếu danh sách ${chiTiet?.tenDV ?? maDVChon}`);
      await Promise.all([taiTongHop(soKH), taiChiTiet(soKH, maDVChon)]);
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Lỗi khi lưu danh sách");
    } finally {
      setDangLuu(false);
    }
  };

  const chotDaiDoi = async () => {
    if (!soKH || !maDVChon) return;
    setDangLuu(true);
    setLoi(null);
    setThongBao(null);
    try {
      await api(`/danh-sach/${encodeURIComponent(maDVChon)}/chot`, {
        method: "POST",
        body: { soKH },
      });
      setThongBao(`Đã chốt danh sách ${chiTiet?.tenDV ?? maDVChon}`);
      await Promise.all([taiTongHop(soKH), taiChiTiet(soKH, maDVChon)]);
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không chốt được danh sách");
    } finally {
      setDangLuu(false);
    }
  };

  const xacNhanTraLai = async () => {
    if (!soKH || !maDVChon) return;
    if (!ghiChuTraLai.trim()) {
      setLoi("Vui lòng nhập ghi chú lý do trả lại");
      return;
    }
    setDangLuu(true);
    setLoi(null);
    setThongBao(null);
    try {
      await api(`/danh-sach/${encodeURIComponent(maDVChon)}/tra-lai`, {
        method: "POST",
        body: { soKH, ghiChu: ghiChuTraLai.trim() },
      });
      setMoTraLai(false);
      setGhiChuTraLai("");
      setThongBao(`Đã trả lại danh sách ${chiTiet?.tenDV ?? maDVChon} cho chỉ huy đơn vị`);
      await Promise.all([taiTongHop(soKH), taiChiTiet(soKH, maDVChon)]);
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không trả lại được danh sách");
    } finally {
      setDangLuu(false);
    }
  };

  const taiGoiDanhMuc = async (maBan: string) => {
    if (!soKH || !maBan) return;
    setDangXuatGoi(true);
    setLoi(null);
    setThongBao(null);
    try {
      const goi = await api<Record<string, unknown>>(
        `/desk/package/${encodeURIComponent(maBan)}?soKH=${encodeURIComponent(soKH)}`,
      );
      const blob = new Blob([JSON.stringify(goi, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `goi-danh-muc_${soKH}_${maBan}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setThongBao(`Đã xuất tệp gói danh mục cho ${maBan} (${soKH})`);
      setMoXuatGoi(false);
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không xuất được gói danh mục");
    } finally {
      setDangXuatGoi(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        tieuDe="Danh sách dự kiểm tra"
        moTa={
          laTroLy
            ? "Đối chiếu quân số 6 đại đội, chốt danh sách và xuất gói danh mục cho bàn chấm."
            : duocLap
              ? "Đánh dấu học viên vắng có lý do (kiểm tra bù) và gửi trợ lý đối chiếu."
              : "Theo dõi tình trạng lập và chốt danh sách dự kiểm tra của 6 đại đội."
        }
        maBaoCao="Danh sách học viên dự kiểm tra"
        chiXem={chiXem}
        phu={
          <select
            aria-label="Chọn đợt kiểm tra"
            value={soKH}
            onChange={(e) => setSoKH(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            {dsDot.map((d) => (
              <option key={d.soKH} value={d.soKH}>
                Đợt {d.soKH} ({d.namHoc} · Đợt {d.dotKT})
              </option>
            ))}
          </select>
        }
        nutChinh={
          laTroLy ? (
            <Button
              bien="chinh"
              disabled={!tongHop?.daChotTatCa}
              title={tongHop?.daChotTatCa ? "Xuất gói danh mục JSON cho bàn chấm" : "Cần chốt đủ 6 đại đội trước khi xuất gói"}
              onClick={() => setMoXuatGoi(true)}
            >
              Xuất gói danh mục cho bàn chấm
            </Button>
          ) : duocLap ? (
            <Button bien="chinh" disabled={dangLuu || daKhoaSua || !chiTiet} onClick={luuDanhSach}>
              {dangLuu ? "Đang lưu..." : "Lưu & gửi đối chiếu"}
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
        <div className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">
          {thongBao}
        </div>
      )}

      {dangTai && !tongHop ? (
        <div className="text-sm text-slate-600">Đang tải danh sách...</div>
      ) : !tongHop || tongHop.daiDoi.length === 0 ? (
        <EmptyState tieuDe="Chưa có dữ liệu đại đội" moTa="Không có đơn vị nào trong phạm vi quản lý của bạn." />
      ) : (
        <>
          {/* Thẻ các đại đội (Trợ lý thấy 6 thẻ c1-c6; Chỉ huy tiểu đoàn thấy c1-c6; Chỉ huy đại đội thấy 1 thẻ) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tongHop.daiDoi.map((dd) => {
              const dangChon = dd.maDV === maDVChon;
              return (
                <button
                  key={dd.maDV}
                  type="button"
                  onClick={() => setMaDVChon(dd.maDV)}
                  className={`rounded-lg border p-4 text-left transition-colors ${
                    dangChon
                      ? "border-blue-700 bg-blue-50/50 ring-2 ring-blue-700/20"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-semibold text-slate-900">
                      {dd.tenDV} ({dd.maDV})
                    </span>
                    <StatusBadge mau={MAU_TRANG_THAI[dd.trangThai]}>{dd.trangThai}</StatusBadge>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-slate-600">
                    <div>
                      <div className="text-slate-500">Quân số</div>
                      <div className="font-semibold text-slate-900 tabular-nums">
                        {dd.soDongChiTiet}/{dd.quanSoThucTe}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Dự kiểm tra</div>
                      <div className="font-semibold text-green-700 tabular-nums">{dd.soDuKiemTra}</div>
                    </div>
                    <div>
                      <div className="text-slate-500">Kiểm tra bù</div>
                      <div className="font-semibold text-amber-800 tabular-nums">{dd.soKiemTraBu}</div>
                    </div>
                  </div>
                  {dd.ghiChuTraLai && (
                    <p className="mt-2 rounded bg-red-50 px-2 py-1 text-xs text-red-700">
                      Trả lại: {dd.ghiChuTraLai}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Chi tiết học viên của đại đội đang chọn */}
          {chiTiet && (
            <Card
              tieuDe={
                <span className="flex items-center gap-2">
                  <span>
                    Danh sách {chiTiet.tenDV} ({chiTiet.quanSoThucTe} học viên · Vắng: {soVangHienTai})
                  </span>
                  <StatusBadge mau={MAU_TRANG_THAI[chiTiet.trangThai]}>{chiTiet.trangThai}</StatusBadge>
                </span>
              }
              phai={
                <div className="flex flex-wrap items-center gap-2">
                  {laTroLy && (
                    <>
                      <Button
                        bien="phu"
                        disabled={dangLuu || !chiTiet.soDS}
                        onClick={() => {
                          setGhiChuTraLai(chiTiet.ghiChuTraLai ?? "");
                          setMoTraLai(true);
                        }}
                      >
                        Trả lại
                      </Button>
                      <Button
                        bien="phu"
                        disabled={dangLuu || !chiTiet.soDS || chiTiet.trangThai === "Sai lệch" || chiTiet.trangThai === "Đã chốt"}
                        onClick={chotDaiDoi}
                      >
                        Chốt danh sách
                      </Button>
                    </>
                  )}
                </div>
              }
            >
              {chiTiet.ghiChuTraLai && (
                <div className="mb-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  <strong>Ghi chú trả lại từ trợ lý:</strong> {chiTiet.ghiChuTraLai}
                </div>
              )}

              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <input
                  type="search"
                  value={tuKhoa}
                  onChange={(e) => setTuKhoa(e.target.value)}
                  placeholder="Tìm theo mã học viên, họ tên, lớp..."
                  className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={chiXemVang}
                    onChange={(e) => setChiXemVang(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  Chỉ hiện học viên vắng (kiểm tra bù)
                </label>
              </div>

              <div className="max-h-[480px] overflow-auto">
                <table className="min-w-full text-sm">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr className="border-b border-slate-200 text-left text-slate-600">
                      <th className="px-3 py-2 font-medium">Mã HV</th>
                      <th className="px-3 py-2 font-medium">Họ và tên</th>
                      <th className="px-3 py-2 font-medium">Lớp</th>
                      <th className="px-3 py-2 font-medium">Cấp bậc</th>
                      <th className="px-3 py-2 font-medium">Vắng (KT bù)</th>
                      <th className="px-3 py-2 font-medium">Lý do vắng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hvHienThi.map((hv) => {
                      const vang = hv.trangThai === "Kiểm tra bù";
                      return (
                        <tr key={hv.maHV} className="border-b border-slate-100 hover:bg-slate-50">
                          <td className="px-3 py-2 font-mono text-xs font-medium text-slate-800">{hv.maHV}</td>
                          <td className="px-3 py-2 font-medium text-slate-900">{hv.hoTen}</td>
                          <td className="px-3 py-2 text-slate-700">{hv.tenLop}</td>
                          <td className="px-3 py-2 text-slate-700">{hv.tenCapBac}</td>
                          <td className="px-3 py-2">
                            <label className="inline-flex cursor-pointer items-center gap-2">
                              <input
                                type="checkbox"
                                disabled={daKhoaSua}
                                checked={vang}
                                onChange={(e) => doiVang(hv.maHV, e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300"
                              />
                              <span className={vang ? "font-medium text-amber-800" : "text-slate-600"}>
                                {vang ? "Vắng" : "Có mặt"}
                              </span>
                            </label>
                          </td>
                          <td className="px-3 py-2">
                            {vang ? (
                              <input
                                type="text"
                                disabled={daKhoaSua}
                                value={hv.lyDoVang}
                                onChange={(e) => doiLyDoVang(hv.maHV, e.target.value)}
                                placeholder="Nhập lý do vắng (bắt buộc)..."
                                className="w-full min-w-[200px] rounded border border-amber-400 bg-white px-2 py-1 text-sm"
                              />
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {hvHienThi.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                          Không có học viên phù hợp bộ lọc.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Hộp thoại trả lại danh sách */}
      <Dialog
        mo={moTraLai}
        tieuDe={`Trả lại danh sách ${chiTiet?.tenDV ?? ""}`}
        onDong={() => setMoTraLai(false)}
        chan={
          <>
            <Button onClick={() => setMoTraLai(false)}>Huỷ</Button>
            <Button bien="nguy" disabled={dangLuu} onClick={xacNhanTraLai}>
              Xác nhận trả lại
            </Button>
          </>
        }
      >
        <O nhan="Ghi chú lý do trả lại">
          <textarea
            rows={3}
            value={ghiChuTraLai}
            onChange={(e) => setGhiChuTraLai(e.target.value)}
            placeholder="Ví dụ: Thiếu 2 học viên so với quân số đơn vị..."
            className={kieuInput}
          />
        </O>
      </Dialog>

      {/* Hộp thoại xuất gói danh mục cho bàn chấm */}
      <Dialog
        mo={moXuatGoi}
        tieuDe="Xuất gói danh mục cho bàn chấm"
        onDong={() => setMoXuatGoi(false)}
        chan={
          <>
            <Button onClick={() => setMoXuatGoi(false)}>Đóng</Button>
            <Button
              onClick={() => window.open(`/ban-cham?ban=${encodeURIComponent(maBanXuat)}`, "_blank")}
              title="Mở BC-0 Mở bàn chấm trong thẻ mới, chọn sẵn bàn này"
            >
              Mở bàn chấm {maBanXuat}
            </Button>
            <Button bien="chinh" disabled={dangXuatGoi} onClick={() => void taiGoiDanhMuc(maBanXuat)}>
              {dangXuatGoi ? "Đang xuất..." : `Tải gói ${maBanXuat}`}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-700">
          <p>
            Mỗi bàn nhận một gói JSON riêng: học viên của các đại đội kiểm tra tại bãi đặt bàn (theo lịch kiểm tra của đợt,
            không chứa ngày sinh), bộ đề thi, lỗi động tác, tài khoản giám khảo đã băm và mã băm SHA-256 toàn gói để nạp
            ngoại tuyến tại <strong>BC-0 Mở bàn</strong>.
          </p>
          <O nhan="Chọn bàn chấm">
            <select value={maBanXuat} onChange={(e) => setMaBanXuat(e.target.value)} className={kieuInput}>
              {(phanChia?.ban ?? dsBan.map((b) => ({ maBan: b.maBan, tenBai: b.tenBai, soHocVien: -1 }))).map((b) => (
                <option key={b.maBan} value={b.maBan}>
                  {b.maBan} · {b.tenBai}
                  {b.soHocVien >= 0 ? ` · ${b.soHocVien} học viên` : ""}
                </option>
              ))}
            </select>
          </O>
          {phanChia && (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-2 py-1.5">Bàn</th>
                    <th className="px-2 py-1.5">Bãi</th>
                    <th className="px-2 py-1.5">Đại đội kiểm tra tại bãi (lịch)</th>
                    <th className="px-2 py-1.5 text-right">Học viên</th>
                  </tr>
                </thead>
                <tbody>
                  {phanChia.ban.map((b) => (
                    <tr
                      key={b.maBan}
                      onClick={() => setMaBanXuat(b.maBan)}
                      className={`cursor-pointer border-t border-slate-100 ${b.maBan === maBanXuat ? "bg-emerald-50 font-semibold" : ""}`}
                    >
                      <td className="px-2 py-1.5">{b.maBan}</td>
                      <td className="px-2 py-1.5">{b.tenBai}</td>
                      <td className="px-2 py-1.5">
                        {!b.coLich
                          ? "Toàn tiểu đoàn (đợt chưa có lịch kiểm tra)"
                          : b.daiDoi.length === 0
                            ? "Không có đại đội nào"
                            : b.daiDoi.map((d) => `${d.maDV} (${ngayNgan(d.ngayKT)} ${d.buoi.toLowerCase()})`).join(", ")}
                      </td>
                      <td className="px-2 py-1.5 text-right">{b.soHocVien}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {phanChia && phanChia.daiDoiChuaCoBan.length > 0 && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-amber-900">
              Đại đội {phanChia.daiDoiChuaCoBan.join(", ")} có lịch ở bãi chưa có bàn chấm nào, nên không nằm trong gói nào.
            </p>
          )}
          <p className="text-xs text-slate-600">
            Các bàn cùng bãi dùng chung danh sách; học viên lên bàn nào trống thì bàn đó chấm, trùng phiếu được báo xung đột
            khi đồng bộ. Muốn đổi cách chia: sửa bãi của bàn hoặc lịch kiểm tra từng đại đội ở trang Đợt kiểm tra.
          </p>
          <p>
            Máy bàn chấm mở địa chỉ <code>/ban-cham</code> (hoặc liên kết “Mở chế độ bàn chấm” ở màn đăng nhập). Dùng nút{" "}
            <strong>Mở bàn chấm</strong> để mở ngay trên máy này: bàn đã được chọn sẵn và có thể tải gói trực tiếp từ máy chủ.
          </p>
        </div>
      </Dialog>
    </div>
  );
}
