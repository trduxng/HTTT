/**
 * BC-1: Chấm điểm tại bàn (giao diện sáng tương phản cao ngoài trời, chữ >= 16px, nút điểm >= 48px).
 * - Trái: danh sách học viên trong gói + ô tìm mã/tên + bộ lọc "Chưa chấm".
 * - Phải: đầu phiếu (ảnh thẻ + họ tên + mã HV + đơn vị) + nút phụ "Vắng có lý do",
 *   7 dòng động tác với nút chọn nhanh điểm (0..DiemToiDa) + ô điểm lẻ + chọn lỗi theo động tác,
 *   chụp ảnh phiếu giấy (<input type="file" accept="image/*" capture="environment">) nén JPEG + SHA-256,
 *   nút chính "Lưu phiếu" (khoá khi thiếu 1 trong 7 điểm), ghi chú "AI chấm: hướng phát triển, chưa tích hợp".
 */
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";

import { deskDb, taoPhieuMacDinh, type GoiDanhMucRecord, type PhieuChamRecord } from "./db";
import { nenAnhVaBam, type AnhDaNen } from "./imageUtils";
import type { GiamKhaoGoi, HocVienGoi } from "./types";

type Props = {
  goi: GoiDanhMucRecord;
  giamKhao: GiamKhaoGoi;
  phieuList: PhieuChamRecord[];
  onCapNhat: () => Promise<void>;
};

type DuLieuNhap = {
  maDe?: string;
  diemMap: Record<string, number | undefined>;
  loiMap: Record<string, string>;
  anh?: AnhDaNen | null;
};

function taoNutDiem(max: number): number[] {
  if (max <= 0.5) return [0, 0.25, 0.5].filter((v) => v <= max);
  if (max <= 2) {
    const kq: number[] = [];
    for (let v = 0; v <= max + 0.001; v += 0.5) kq.push(Math.round(v * 100) / 100);
    return kq;
  }
  const kq: number[] = [];
  for (let v = 0; v <= Math.floor(max); v += 1) kq.push(v);
  if (kq[kq.length - 1] !== max) kq.push(max);
  return kq;
}

const TIEN_TO_NHAP = "httt_bc1_nhap";

function taoKhoaNhap(soKH: string, maBan: string, lanKT: 1 | 2, maHV: string): string {
  return `${TIEN_TO_NHAP}:${soKH}:${maBan}:${lanKT}:${maHV}`;
}

function docNhap(khoa: string): DuLieuNhap | null {
  try {
    const raw = localStorage.getItem(khoa);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DuLieuNhap;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function ghiNhap(khoa: string, data: DuLieuNhap): void {
  const coDuLieu =
      Object.values(data.diemMap).some((v) => typeof v === "number" && !Number.isNaN(v)) ||
      Object.values(data.loiMap).some(Boolean) ||
      Boolean(data.anh) ||
      Boolean(data.maDe);
  try {
    if (!coDuLieu) {
      localStorage.removeItem(khoa);
      return;
    }
    localStorage.setItem(khoa, JSON.stringify(data));
  } catch {
    // Nếu ảnh quá lớn vượt giới hạn localStorage, vẫn giữ điểm và lỗi đã chấm.
    try {
      localStorage.setItem(khoa, JSON.stringify({ diemMap: data.diemMap, loiMap: data.loiMap }));
    } catch {
      /* bỏ qua nếu trình duyệt chặn lưu trữ */
    }
  }
}

function xoaNhap(khoa: string): void {
  try {
    localStorage.removeItem(khoa);
  } catch {
    /* bỏ qua */
  }
}

function taoSoPhieu(soKH: string, maBan: string, maHV: string, lanKT: number): string {
  const kh = soKH.replace(/^KH/i, "");
  return `PC${kh}-${maBan}-${maHV}-L${lanKT}`;
}

export default function Bc1ChamDiem({ goi, giamKhao, phieuList, onCapNhat }: Props) {
  const dsDeThi = useMemo(() => {
    if (goi.deThi && goi.deThi.length > 0) return goi.deThi;
    const map = new Map<string, string>();
    for (const dt of goi.dongTac) {
      if (dt.maDe) map.set(dt.maDe, dt.tenDe || dt.maDe);
    }
    if (map.size > 0) return [...map.entries()].map(([maDe, tenDe]) => ({ maDe, tenDe }));
    return [];
  }, [goi.deThi, goi.dongTac]);

  const [lanKT, setLanKT] = useState<1 | 2>(1);
  const [tuKhoa, setTuKhoa] = useState("");
  const [chiChuaCham, setChiChuaCham] = useState(true);
  const [maHVChon, setMaHVChon] = useState<string>(goi.hocVien[0]?.maHV ?? "");
  const [maDeChon, setMaDeChon] = useState<string>(dsDeThi[0]?.maDe ?? "DE01");
  const [diemMap, setDiemMap] = useState<Record<string, number | undefined>>({});
  const [loiMap, setLoiMap] = useState<Record<string, string>>({});
  const [anh, setAnh] = useState<AnhDaNen | null>(null);
  const [dangNenAnh, setDangNenAnh] = useState(false);
  const [dangLuu, setDangLuu] = useState(false);
  const [thongBao, setThongBao] = useState<string | null>(null);
  const [canhBao, setCanhBao] = useState<string | null>(null);

  // Hộp thoại vắng có lý do
  const [moVang, setMoVang] = useState(false);
  const [lyDoVang, setLyDoVang] = useState("");

  const phieuTheoHV = useMemo(() => {
    const m = new Map<string, PhieuChamRecord>();
    for (const p of phieuList) {
      if (p.SoKH === goi.soKH && p.LanKT === lanKT) m.set(p.MaHV, p);
    }
    return m;
  }, [phieuList, goi.soKH, lanKT]);

  const hvLoc = useMemo(() => {
    const q = tuKhoa.trim().toLowerCase();
    return goi.hocVien.filter((hv) => {
      const p = phieuTheoHV.get(hv.maHV);
      // Khi lọc "Chưa chấm / chưa xác nhận": giữ HV chưa chấm và phiếu "Chưa xác nhận" để GK có thể sửa lại trước khi Tổ trưởng khoá.
      if (chiChuaCham && p && p.TrangThai !== "Chưa xác nhận") return false;
      if (!q) return true;
      return (
        hv.maHV.toLowerCase().includes(q) ||
        hv.hoTenChe.toLowerCase().includes(q) ||
        hv.maDV.toLowerCase().includes(q)
      );
    });
  }, [goi.hocVien, phieuTheoHV, chiChuaCham, tuKhoa]);

  const hvHienTai: HocVienGoi | undefined = useMemo(
    () => goi.hocVien.find((h) => h.maHV === maHVChon) ?? hvLoc[0],
    [goi.hocVien, maHVChon, hvLoc],
  );

  const phieuHienTai = hvHienTai ? phieuTheoHV.get(hvHienTai.maHV) : undefined;
  const daKhoa = phieuHienTai?.TrangThai === "Đã xác nhận" || phieuHienTai?.TrangThai === "Xung đột";
  const khoaNapCuRef = useRef<string>("");

  const capNhatNhap = (
    nextDiem: Record<string, number | undefined>,
    nextLoi: Record<string, string>,
    nextAnh: AnhDaNen | null,
    nextMaDe: string = maDeChon,
  ) => {
    if (!hvHienTai || daKhoa) return;
    ghiNhap(taoKhoaNhap(goi.soKH, goi.maBan, lanKT, hvHienTai.maHV), {
      maDe: nextMaDe,
      diemMap: nextDiem,
      loiMap: nextLoi,
      anh: nextAnh,
    });
  };

  // Nạp lại điểm + ảnh từ phiếu cục bộ hoặc bản nháp; chỉ nạp khi đổi HV/lần KT hoặc bản ghi DB thật sự đổi.
  useEffect(() => {
    const maHV = hvHienTai?.maHV ?? "";
    const p = maHV ? phieuTheoHV.get(maHV) : undefined;
    const khoaNap = `${goi.soKH}:${goi.maBan}:${lanKT}:${maHV}:${p?.SoPhieu ?? ""}:${p?.TrangThai ?? ""}:${p?.CapNhatLuc ?? ""}`;
    if (khoaNap === khoaNapCuRef.current) return;
    khoaNapCuRef.current = khoaNap;

    let huy = false;
    const nap = async () => {
      setCanhBao(null);
      if (!hvHienTai) {
        setDiemMap({});
        setLoiMap({});
        setAnh(null);
        return;
      }

      const nhap = docNhap(taoKhoaNhap(goi.soKH, goi.maBan, lanKT, hvHienTai.maHV));
      if (!p) {
        if (nhap?.maDe) setMaDeChon(nhap.maDe);
        else if (dsDeThi.length > 0 && !dsDeThi.some((d) => d.maDe === maDeChon)) setMaDeChon(dsDeThi[0].maDe);
        setDiemMap(nhap?.diemMap ?? {});
        setLoiMap(nhap?.loiMap ?? {});
        setAnh(nhap?.anh ?? null);
        return;
      }

      const [cts, mc] = await Promise.all([
        deskDb.CT_PHIEUCHAM.where("SoPhieu").equals(p.SoPhieu).toArray(),
        deskDb.MINHCHUNG.where("SoPhieu").equals(p.SoPhieu).first(),
      ]);
      if (huy) return;
      const maDeTuPhieu =
        p.MaDe || (cts[0] ? goi.dongTac.find((d) => d.maDT === cts[0].MaDT)?.maDe : undefined);
      const khoaPhieu = p.TrangThai === "Đã xác nhận" || p.TrangThai === "Xung đột";
      if (!khoaPhieu && nhap) {
        if (nhap.maDe || maDeTuPhieu) setMaDeChon(nhap.maDe ?? maDeTuPhieu!);
        setDiemMap(nhap.diemMap ?? {});
        setLoiMap(nhap.loiMap ?? {});
        setAnh(
          nhap.anh ??
            (mc
              ? {
                  tenTep: mc.TenTep,
                  dataUrl: mc.DataUrl,
                  base64: mc.Base64,
                  maBamTep: mc.MaBamTep,
                  kichThuoc: Math.round((mc.Base64.length * 3) / 4),
                }
              : null),
        );
        return;
      }

      if (maDeTuPhieu) setMaDeChon(maDeTuPhieu);

      const dMap: Record<string, number | undefined> = {};
      const lMap: Record<string, string> = {};
      for (const ct of cts) {
        dMap[ct.MaDT] = ct.Diem;
        if (ct.MaLoi) lMap[ct.MaDT] = ct.MaLoi;
      }
      setDiemMap(dMap);
      setLoiMap(lMap);
      setAnh(
        mc
          ? {
              tenTep: mc.TenTep,
              dataUrl: mc.DataUrl,
              base64: mc.Base64,
              maBamTep: mc.MaBamTep,
              kichThuoc: Math.round((mc.Base64.length * 3) / 4),
            }
          : null,
      );
    };
    void nap();
    return () => {
      huy = true;
    };
  }, [goi.soKH, goi.maBan, lanKT, hvHienTai, phieuTheoHV]);

  const loiTheoDT = useMemo(() => {
    const map = new Map<string, typeof goi.loi>();
    for (const l of goi.loi) {
      const arr = map.get(l.maDT) ?? [];
      arr.push(l);
      map.set(l.maDT, arr);
    }
    return map;
  }, [goi.loi]);

  const dongTacTheoDe = useMemo(
    () => (dsDeThi.length > 0 ? goi.dongTac.filter((dt) => dt.maDe === maDeChon) : goi.dongTac),
    [dsDeThi.length, goi.dongTac, maDeChon],
  );

  const dongTacDaNhap = useMemo(
    () => dongTacTheoDe.filter((dt) => diemMap[dt.maDT] !== undefined && !Number.isNaN(diemMap[dt.maDT])),
    [dongTacTheoDe, diemMap],
  );

  const dongTacThieu = useMemo(
    () => dongTacTheoDe.filter((dt) => diemMap[dt.maDT] === undefined || Number.isNaN(diemMap[dt.maDT])),
    [dongTacTheoDe, diemMap],
  );

  const thieuDieuKienLuu = lanKT === 1 ? dongTacThieu.length > 0 : dongTacDaNhap.length === 0;

  const { diemTB, laTongDiem } = useMemo(() => {
    const vals = dongTacTheoDe
      .map((dt) => diemMap[dt.maDT])
      .filter((v): v is number => typeof v === "number" && !Number.isNaN(v));
    if (vals.length === 0) return { diemTB: null as string | null, laTongDiem: true };
    const tongMax = dongTacTheoDe.reduce((s, d) => s + d.diemToiDa, 0);
    const tong = vals.reduce((a, b) => a + b, 0);
    if (tongMax > 0 && tongMax <= 10.01) {
      return { diemTB: (Math.round(tong * 100) / 100).toFixed(2), laTongDiem: true };
    }
    return { diemTB: (Math.round((tong / vals.length) * 100) / 100).toFixed(2), laTongDiem: false };
  }, [dongTacTheoDe, diemMap]);

  const datDiem = (maDT: string, giaTri: number, diemToiDa: number) => {
    if (daKhoa) return;
    if (!Number.isFinite(giaTri) || giaTri < 0 || giaTri > diemToiDa) {
      setCanhBao(`Điểm phải nằm trong khoảng 0 đến ${diemToiDa}`);
      return;
    }
    setCanhBao(null);
    setThongBao(null);
    const next = { ...diemMap, [maDT]: Math.round(giaTri * 100) / 100 };
    setDiemMap(next);
    capNhatNhap(next, loiMap, anh);
  };

  const xuLyChupAnh = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setDangNenAnh(true);
    setCanhBao(null);
    try {
      const kq = await nenAnhVaBam(file, `${hvHienTai?.maHV ?? "phieu"}.jpg`);
      setAnh(kq);
      capNhatNhap(diemMap, loiMap, kq);
    } catch (err) {
      setCanhBao(err instanceof Error ? err.message : "Không xử lý được ảnh phiếu giấy");
    } finally {
      setDangNenAnh(false);
    }
  };

  const chuyenHocVienKeTiep = (daChamMaHV: string) => {
    const idx = goi.hocVien.findIndex((h) => h.maHV === daChamMaHV);
    const keTiep =
      goi.hocVien.slice(idx + 1).find((h) => !phieuTheoHV.has(h.maHV)) ??
      goi.hocVien.find((h) => h.maHV !== daChamMaHV && !phieuTheoHV.has(h.maHV));
    if (keTiep) setMaHVChon(keTiep.maHV);
  };

  const luuPhieu = async () => {
    if (!hvHienTai || daKhoa) return;
    if (lanKT === 1 && dongTacThieu.length > 0) {
      const nhanMuc = dsDeThi.length > 0 ? "Mục" : "Động tác";
      setCanhBao(`Còn thiếu điểm: ${dongTacThieu.map((d) => `${nhanMuc} ${d.thuTu}`).join(", ")}`);
      return;
    }
    if (lanKT === 2 && dongTacDaNhap.length === 0) {
      setCanhBao("Chế độ chấm lại phúc tra cần nhập ít nhất 1 mục");
      return;
    }
    setDangLuu(true);
    setCanhBao(null);
    setThongBao(null);
    try {
      const soPhieu = phieuHienTai?.SoPhieu ?? taoSoPhieu(goi.soKH, goi.maBan, hvHienTai.maHV, lanKT);
      const ngayCham = new Date().toISOString().slice(0, 10);
      const record = taoPhieuMacDinh({
        SoPhieu: soPhieu,
        SoKH: goi.soKH,
        MaHV: hvHienTai.maHV,
        LanKT: lanKT,
        MaCB: giamKhao.maCB,
        MaBai: goi.maBai,
        MaDe: dsDeThi.length > 0 ? maDeChon : null,
        NgayCham: ngayCham,
        TrangThai: "Chưa xác nhận",
        MaCBXacNhan: null,
        MaBan: goi.maBan,
        DaDongBo: 0,
        ThoiDiemXacNhan: null,
        MaKiemTra: null,
        GhiChuTraLai: null,
        LyDoVang: null,
      });

      const dsLuu = lanKT === 1 ? dongTacTheoDe : dongTacDaNhap;
      await deskDb.transaction("rw", deskDb.PHIEUCHAM, deskDb.CT_PHIEUCHAM, deskDb.MINHCHUNG, async () => {
        await deskDb.PHIEUCHAM.put(record);
        await deskDb.CT_PHIEUCHAM.where("SoPhieu").equals(soPhieu).delete();
        await deskDb.CT_PHIEUCHAM.bulkPut(
          dsLuu.map((dt) => ({
            SoPhieu: soPhieu,
            MaDT: dt.maDT,
            Diem: diemMap[dt.maDT]!,
            MaLoi: loiMap[dt.maDT] || null,
          })),
        );
        if (anh) {
          await deskDb.MINHCHUNG.where("SoPhieu").equals(soPhieu).delete();
          await deskDb.MINHCHUNG.put({
            MaMC: `MC-${soPhieu}`,
            SoPhieu: soPhieu,
            TenTep: anh.tenTep,
            DataUrl: anh.dataUrl,
            Base64: anh.base64,
            ThoiDiemGhi: new Date().toISOString(),
            MaBamTep: anh.maBamTep,
          });
        }
      });

      xoaNhap(taoKhoaNhap(goi.soKH, goi.maBan, lanKT, hvHienTai.maHV));
      await onCapNhat();
      setThongBao(`Đã lưu phiếu ${hvHienTai.maHV} (${hvHienTai.hoTenChe}) — chờ tổ trưởng xác nhận.`);
      chuyenHocVienKeTiep(hvHienTai.maHV);
    } catch (err) {
      setCanhBao(err instanceof Error ? err.message : "Lỗi khi lưu phiếu chấm");
    } finally {
      setDangLuu(false);
    }
  };

  const luuVangCoLyDo = async () => {
    if (!hvHienTai || daKhoa) return;
    if (!lyDoVang.trim()) {
      setCanhBao("Vui lòng nhập lý do vắng");
      return;
    }
    const soPhieu = phieuHienTai?.SoPhieu ?? taoSoPhieu(goi.soKH, goi.maBan, hvHienTai.maHV, lanKT);
    const record = taoPhieuMacDinh({
      SoPhieu: soPhieu,
      SoKH: goi.soKH,
      MaHV: hvHienTai.maHV,
      LanKT: lanKT,
      MaCB: giamKhao.maCB,
      MaBai: goi.maBai,
      NgayCham: new Date().toISOString().slice(0, 10),
      TrangThai: "Vắng có lý do",
      MaCBXacNhan: null,
      MaBan: goi.maBan,
      DaDongBo: 0,
      ThoiDiemXacNhan: null,
      MaKiemTra: null,
      GhiChuTraLai: null,
      LyDoVang: lyDoVang.trim(),
    });
    xoaNhap(taoKhoaNhap(goi.soKH, goi.maBan, lanKT, hvHienTai.maHV));
    await deskDb.PHIEUCHAM.put(record);
    await onCapNhat();
    setMoVang(false);
    setLyDoVang("");
    setThongBao(`Đã ghi nhận ${hvHienTai.maHV} vắng có lý do (kiểm tra bù).`);
    chuyenHocVienKeTiep(hvHienTai.maHV);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
      {/* Cột trái: Danh sách học viên */}
      <aside className="flex flex-col rounded-xl border-2 border-slate-300 bg-white p-4">
        <div className="space-y-3">
          <input
            type="search"
            value={tuKhoa}
            onChange={(e) => setTuKhoa(e.target.value)}
            placeholder="Tìm mã HV, họ tên, đơn vị..."
            className="min-h-[48px] w-full rounded-lg border-2 border-slate-400 px-3 text-base text-slate-950"
          />
          <label className="flex cursor-pointer items-center gap-2 text-base font-semibold text-slate-900">
            <input
              type="checkbox"
              checked={chiChuaCham}
              onChange={(e) => setChiChuaCham(e.target.checked)}
              className="h-5 w-5 rounded border-slate-500"
            />
            Chỉ hiện chưa chấm ({goi.hocVien.length - phieuTheoHV.size}/{goi.hocVien.length})
          </label>
        </div>

        <div className="mt-3 max-h-[65vh] flex-1 space-y-2 overflow-y-auto pr-1">
          {hvLoc.map((hv) => {
            const p = phieuTheoHV.get(hv.maHV);
            const chon = hvHienTai?.maHV === hv.maHV;
            return (
              <button
                key={hv.maHV}
                type="button"
                onClick={() => {
                  setThongBao(null);
                  setMaHVChon(hv.maHV);
                }}
                className={`w-full rounded-lg border-2 p-3 text-left transition-colors ${
                  chon
                    ? "border-[#0B5D38] bg-emerald-50 text-slate-950"
                    : "border-slate-200 bg-white text-slate-900 hover:border-slate-400"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-base font-bold">{hv.maHV}</span>
                  <span className="rounded bg-slate-200 px-2 py-0.5 text-sm font-semibold text-slate-900">{hv.maDV}</span>
                </div>
                <div className="mt-1 text-base font-semibold">{hv.hoTenChe}</div>
                {p && (
                  <div
                    className={`mt-1 text-sm font-bold ${
                      p.TrangThai === "Đã xác nhận"
                        ? "text-green-800"
                        : p.GhiChuTraLai
                          ? "text-red-700"
                          : "text-amber-800"
                    }`}
                  >
                    {p.GhiChuTraLai ? `Bị trả lại: ${p.GhiChuTraLai}` : p.TrangThai}
                  </div>
                )}
              </button>
            );
          })}
          {hvLoc.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-400 p-4 text-center text-base text-slate-800">
              Không còn học viên nào khớp bộ lọc.
            </div>
          )}
        </div>
      </aside>

      {/* Cột phải: Phiếu chấm 7 động tác */}
      <section className="space-y-4 rounded-xl border-2 border-slate-300 bg-white p-5">
        {!hvHienTai ? (
          <div className="py-12 text-center text-lg font-semibold text-slate-800">
            Chọn một học viên bên trái để bắt đầu chấm điểm.
          </div>
        ) : (
          <>
            {/* Chế độ chấm: Chính thức (Lần 1) / Chấm lại phúc tra (Lần 2) */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 p-2">
              <span className="px-2 text-sm font-bold text-slate-800">Chế độ chấm:</span>
              <button
                type="button"
                onClick={() => {
                  setThongBao(null);
                  setLanKT(1);
                }}
                className={`min-h-[40px] rounded-md px-3 text-sm font-bold ${
                  lanKT === 1 ? "bg-[#0B5D38] text-white" : "border border-slate-400 bg-white text-slate-900"
                }`}
              >
                Chính thức (Lần 1)
              </button>
              <button
                type="button"
                onClick={() => {
                  setThongBao(null);
                  setLanKT(2);
                }}
                className={`min-h-[40px] rounded-md px-3 text-sm font-bold ${
                  lanKT === 2 ? "bg-amber-700 text-white" : "border border-slate-400 bg-white text-slate-900"
                }`}
              >
                Chấm lại phúc tra (Lần 2)
              </button>
            </div>

            {/* Đầu phiếu: ảnh thẻ + họ tên + mã HV + đơn vị cỡ chữ lớn */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-slate-200 pb-4">
              <div className="flex items-center gap-4">
                {hvHienTai.anhThe ? (
                  <img
                    src={hvHienTai.anhThe}
                    alt={hvHienTai.hoTenChe}
                    className="h-20 w-16 rounded-lg border-2 border-slate-400 object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-16 items-center justify-center rounded-lg border-2 border-slate-400 bg-slate-200 text-lg font-bold text-slate-800">
                    {hvHienTai.maHV.slice(-2)}
                  </div>
                )}
                <div>
                  <div className="text-2xl font-bold text-slate-950">{hvHienTai.hoTenChe}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-lg font-semibold text-slate-900">
                    <span className="font-mono text-[#084429]">{hvHienTai.maHV}</span>
                    <span>·</span>
                    <span>Đơn vị: {hvHienTai.maDV}</span>
                    {diemTB !== null && (
                      <>
                        <span>·</span>
                        <span className="rounded-md bg-emerald-100 px-2.5 py-0.5 text-emerald-950">
                          {laTongDiem ? "Tổng điểm tạm tính" : "ĐTB tạm tính"}: {diemTB}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={daKhoa}
                onClick={() => {
                  setLyDoVang(phieuHienTai?.LyDoVang ?? "");
                  setMoVang(true);
                }}
                className="min-h-[48px] rounded-lg border-2 border-amber-700 bg-amber-50 px-4 text-base font-bold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
              >
                Vắng có lý do
              </button>
            </div>

            {phieuHienTai?.GhiChuTraLai && (
              <div className="rounded-lg border-2 border-red-600 bg-red-50 px-4 py-3 text-base font-semibold text-red-900">
                Tổ trưởng trả lại: {phieuHienTai.GhiChuTraLai}
              </div>
            )}
            {daKhoa && (
              <div className="rounded-lg border-2 border-green-700 bg-green-50 px-4 py-3 text-base font-semibold text-green-900">
                Phiếu đã khoá ({phieuHienTai?.TrangThai}) — không thể chỉnh sửa.
              </div>
            )}
            {canhBao && (
              <div role="alert" className="rounded-lg border-2 border-red-600 bg-red-50 px-4 py-3 text-base font-semibold text-red-900">
                {canhBao}
              </div>
            )}
            {thongBao && (
              <div className="rounded-lg border-2 border-green-700 bg-green-50 px-4 py-3 text-base font-semibold text-green-900">
                {thongBao}
              </div>
            )}

            {/* Bộ chọn đề thi (Đề 01 – Đề 10) */}
            {dsDeThi.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#0B5D38]/30 bg-emerald-50/70 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-bold text-slate-950">Đề kiểm tra:</span>
                  <select
                    aria-label="Chọn đề kiểm tra"
                    disabled={daKhoa}
                    value={maDeChon}
                    onChange={(e) => {
                      const nextDe = e.target.value;
                      setMaDeChon(nextDe);
                      capNhatNhap(diemMap, loiMap, anh, nextDe);
                    }}
                    className="min-h-[48px] rounded-lg border-2 border-slate-500 bg-white px-3 text-base font-bold text-slate-950 disabled:bg-slate-100"
                  >
                    {dsDeThi.map((de) => (
                      <option key={de.maDe} value={de.maDe}>
                        {de.tenDe}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={daKhoa || dsDeThi.length <= 1}
                  onClick={() => {
                    const idx = Math.floor(Math.random() * dsDeThi.length);
                    const nextDe = dsDeThi[idx]?.maDe ?? maDeChon;
                    setMaDeChon(nextDe);
                    capNhatNhap(diemMap, loiMap, anh, nextDe);
                  }}
                  className="min-h-[48px] rounded-lg border-2 border-[#0B5D38] bg-white px-4 text-base font-bold text-[#084429] hover:bg-emerald-100 disabled:opacity-50"
                >
                  Bốc thăm đề
                </button>
              </div>
            )}

            {/* Danh sách câu hỏi & tiêu chí chấm điểm */}
            <div className="space-y-4">
              {dongTacTheoDe.map((dt, idx) => {
                const diem = diemMap[dt.maDT];
                const dsLoi = loiTheoDT.get(dt.maDT) ?? [];
                const nutDiem = taoNutDiem(dt.diemToiDa);
                const prev = idx > 0 ? dongTacTheoDe[idx - 1] : null;
                const hienTieuDePhan = dt.phan && (!prev || prev.phan !== dt.phan);
                return (
                  <div key={dt.maDT} className="space-y-2">
                    {hienTieuDePhan && (
                      <div className="rounded-lg border-l-4 border-[#0B5D38] bg-emerald-50 px-3 py-2 text-base font-bold text-[#072B1C]">
                        {dt.phan}
                        {dt.cauHoi && <div className="mt-0.5 text-sm font-normal text-slate-800">{dt.cauHoi}</div>}
                      </div>
                    )}
                    <div className="rounded-xl border-2 border-slate-300 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="text-lg font-bold text-slate-950">
                          {dt.thuTu}. {dt.tenDT}{" "}
                          <span className="text-base font-semibold text-[#084429]">(tối đa {dt.diemToiDa} đ)</span>
                        </div>
                        <div className="text-sm font-semibold text-slate-700">{dt.khauLenh}</div>
                      </div>
                      {dt.yeuCauKyThuat && (
                        <details className="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800">
                          <summary className="cursor-pointer font-semibold text-[#084429]">
                            Xem đáp án / yêu cầu kỹ thuật chi tiết
                          </summary>
                          <div className="mt-1.5 whitespace-pre-line leading-relaxed text-slate-800">
                            {dt.yeuCauKyThuat}
                          </div>
                        </details>
                      )}

                      {/* Hàng nút chọn nhanh điểm >= 48px + ô điểm lẻ */}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {nutDiem.map((v) => {
                          const chon = diem === v;
                          return (
                            <button
                              key={v}
                              type="button"
                              disabled={daKhoa}
                              onClick={() => datDiem(dt.maDT, v, dt.diemToiDa)}
                              className={`min-h-[48px] min-w-[48px] rounded-lg border-2 px-2 text-lg font-bold transition-colors ${
                                chon
                                  ? "border-[#072B1C] bg-[#0B5D38] text-white shadow-sm"
                                  : "border-slate-400 bg-white text-slate-950 hover:bg-emerald-50"
                              } disabled:opacity-60`}
                            >
                              {v}
                            </button>
                          );
                        })}

                        <input
                          type="number"
                          step="0.25"
                          min={0}
                          max={dt.diemToiDa}
                          disabled={daKhoa}
                          aria-label={`Điểm lẻ ${dt.tenDT}`}
                          value={diem ?? ""}
                          onChange={(e) => {
                            if (e.target.value === "") {
                              const next = { ...diemMap, [dt.maDT]: undefined };
                              setDiemMap(next);
                              capNhatNhap(next, loiMap, anh);
                              return;
                            }
                            const n = Number(e.target.value);
                            if (n > dt.diemToiDa || n < 0) {
                              setCanhBao(`Điểm mục ${dt.thuTu} không được vượt quá 0..${dt.diemToiDa}`);
                              return;
                            }
                            datDiem(dt.maDT, n, dt.diemToiDa);
                          }}
                          placeholder="Lẻ"
                          className="min-h-[48px] w-24 rounded-lg border-2 border-slate-500 bg-white px-3 text-center text-lg font-bold text-slate-950"
                        />

                        <select
                          aria-label={`Lỗi chính ${dt.tenDT}`}
                          disabled={daKhoa}
                          value={loiMap[dt.maDT] ?? ""}
                          onChange={(e) => {
                            const next = { ...loiMap, [dt.maDT]: e.target.value };
                            setLoiMap(next);
                            capNhatNhap(diemMap, next, anh);
                          }}
                          className="min-h-[48px] min-w-[200px] flex-1 rounded-lg border-2 border-slate-400 bg-white px-3 text-base text-slate-950"
                        >
                          <option value="">-- Không lỗi --</option>
                          {dsLoi.map((l) => (
                            <option key={l.maLoi} value={l.maLoi}>
                              {l.tenLoi}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Chụp ảnh phiếu giấy */}
            <div className="rounded-xl border-2 border-slate-300 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-lg font-bold text-slate-950">Ảnh chụp phiếu chấm giấy có chữ ký</div>
                  <div className="text-base text-slate-800">
                                      </div>
                </div>
                <label
                  className={`inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-lg border-2 border-slate-800 bg-white px-5 text-base font-bold text-slate-950 hover:bg-slate-100 ${
                    daKhoa ? "pointer-events-none opacity-50" : ""
                  }`}
                >
                  <span>{dangNenAnh ? "Đang nén & băm..." : anh ? "Chụp lại ảnh phiếu" : "Chụp ảnh phiếu giấy"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={daKhoa || dangNenAnh}
                    onChange={(e) => void xuLyChupAnh(e)}
                    className="hidden"
                  />
                </label>
              </div>

              {anh && (
                <div className="mt-3 flex flex-wrap items-center gap-4 rounded-lg border border-slate-300 bg-white p-3">
                  <img
                    src={anh.dataUrl}
                    alt="Ảnh phiếu chấm giấy"
                    className="h-24 w-24 rounded border border-slate-300 object-cover"
                  />
                  <div className="text-base text-slate-900">
                    <div className="font-bold">{anh.tenTep}</div>
                    <div className="font-mono text-sm">SHA-256: {anh.maBamTep.slice(0, 20)}...</div>
                    <div className="text-sm text-slate-700">Dung lượng sau nén: ~{Math.round(anh.kichThuoc / 1024)} KB</div>
                  </div>
                </div>
              )}
            </div>

            {/* Thanh lưu phiếu */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-slate-200 pt-4">
              <div className={`text-base font-semibold ${thieuDieuKienLuu ? "text-slate-700" : "text-emerald-800"}`}>
                {lanKT === 1
                  ? dongTacThieu.length > 0
                    ? `Đã nhập ${dongTacDaNhap.length}/${dongTacTheoDe.length} ${dsDeThi.length > 0 ? "mục" : "động tác"}.`
                    : `Đã nhập đủ ${dongTacTheoDe.length} ${dsDeThi.length > 0 ? "mục" : "động tác"} — sẵn sàng lưu.`
                  : dongTacDaNhap.length === 0
                    ? `Chế độ phúc tra: hãy nhập ít nhất 1 ${dsDeThi.length > 0 ? "mục" : "động tác"} cần chấm lại.`
                    : `Chế độ phúc tra: đã nhập ${dongTacDaNhap.length}/${dongTacTheoDe.length} ${dsDeThi.length > 0 ? "mục" : "động tác"}.`}
              </div>
              <button
                type="button"
                disabled={daKhoa || dangLuu}
                onClick={() => void luuPhieu()}
                className="min-h-[52px] rounded-lg bg-[#0B5D38] px-8 text-lg font-bold text-white shadow-sm hover:bg-[#084429] disabled:bg-slate-400"
              >
                {dangLuu ? "Đang lưu..." : "Lưu phiếu"}
              </button>
            </div>

            <p className="text-right text-sm font-medium text-slate-700">
              AI chấm: hướng phát triển, chưa tích hợp
            </p>
          </>
        )}
      </section>

      {/* Hộp thoại Vắng có lý do */}
      {moVang && hvHienTai && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-slate-950">Ghi nhận vắng có lý do</h3>
            <p className="mt-1 text-base text-slate-800">
              {hvHienTai.maHV} · {hvHienTai.hoTenChe}
            </p>
            <textarea
              rows={3}
              value={lyDoVang}
              onChange={(e) => setLyDoVang(e.target.value)}
              placeholder="Nhập lý do vắng (ốm, công tác, nằm viện...)"
              className="mt-3 w-full rounded-lg border-2 border-slate-400 p-3 text-base text-slate-950"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMoVang(false)}
                className="min-h-[48px] rounded-lg border-2 border-slate-400 bg-white px-4 text-base font-semibold text-slate-900"
              >
                Huỷ
              </button>
              <button
                type="button"
                onClick={() => void luuVangCoLyDo()}
                className="min-h-[48px] rounded-lg bg-[#0B5D38] px-5 text-base font-bold text-white hover:bg-[#084429]"
              >
                Lưu vắng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
