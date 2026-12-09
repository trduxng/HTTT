/**
 * MC-1 Đợt kiểm tra (MB01 rút gọn).
 * - Danh sách đợt bên trái, biểu mẫu + bảng phân công 4 bàn chấm bên phải.
 * - Một nút chính duy nhất: "Lưu đợt kiểm tra". Nút phụ: "In / Lưu PDF" (chỉ in văn bản MB01, A4 dọc)
 *   và "Tải Word" (tệp .docx cùng nội dung để chỉnh sửa tiếp).
 * - Ẩn hoàn toàn phần chỉ thiết kế (lịch theo đơn vị, chỉ tiêu) khi ở chế độ thử nghiệm.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

import { api, LoiApi } from "../../shared/api";
import { RoleGate, useAuth } from "../../shared/auth";
import { Button, Card, EmptyState, O, PageHeader, StatusBadge, kieuInput, type MauTrangThai } from "../../shared/ui";
import VanBanMB01, { type DuLieuMB01 } from "./VanBanMB01";

type KeHoachItem = {
  soKH: string;
  ngayLap: string;
  namHoc: string;
  dotKT: number;
  tuNgay: string;
  denNgay: string;
  hanPhucTra: string;
  tenCBLap: string;
};

type BaiItem = { maBai: string; tenBai: string; diaDiem: string; soBanChuKhao: number };
type CanBoItem = { maCB: string; hoTen: string; chucVu: string };

type PhanCongBan = {
  maBan: string;
  maBai: string;
  tenBai: string;
  diaDiem: string;
  trangThai: string;
  maCBGiamKhao: string | null;
  tenGiamKhao: string | null;
  maCBToTruong: string | null;
  tenToTruong: string | null;
};

type DanhSachRes = {
  danhSach: KeHoachItem[];
  dsBai: BaiItem[];
  dsGiamKhao: CanBoItem[];
  dsToTruong: CanBoItem[];
  phamVi: "thu-nghiem" | "day-du";
};

type DaiDoiItem = { maDV: string; tenDV: string };
type LichKiemTraItem = { maDV: string; tenDV: string; ngayKT: string; buoi: "Sáng" | "Chiều"; maBai: string };
type ChiTieuItem = { maDV: string; tenDV: string; tyLeDatKH: number; tyLeKhaGioiKH: number };
type KeHoachLuyenTapItem = { maDV: string; tenDV: string; thang: string; soBuoiKH: number; soLuotKH: number };

type ChiTietRes = KeHoachItem & {
  phanCongBan: PhanCongBan[];
  phamVi: "thu-nghiem" | "day-du";
  dsDaiDoi?: DaiDoiItem[];
  lichKiemTra?: LichKiemTraItem[];
  chiTieu?: ChiTieuItem[];
  thangLuyenTap?: string;
  keHoachLuyenTap?: KeHoachLuyenTapItem[];
};

const fmtNgay = (s: string) => (s ? s.split("-").reverse().join("/") : "");

const mauTrangThaiBan = (tt: string): MauTrangThai => {
  if (tt === "Trực tuyến") return "xanh";
  if (tt === "Ngoại tuyến") return "xam";
  return "do";
};

const BAN_MAC_DINH: PhanCongBan[] = [
  { maBan: "BAN01", maBai: "BAI01", tenBai: "", diaDiem: "", trangThai: "Trực tuyến", maCBGiamKhao: null, tenGiamKhao: null, maCBToTruong: null, tenToTruong: null },
  { maBan: "BAN02", maBai: "BAI01", tenBai: "", diaDiem: "", trangThai: "Trực tuyến", maCBGiamKhao: null, tenGiamKhao: null, maCBToTruong: null, tenToTruong: null },
  { maBan: "BAN03", maBai: "BAI02", tenBai: "", diaDiem: "", trangThai: "Trực tuyến", maCBGiamKhao: null, tenGiamKhao: null, maCBToTruong: null, tenToTruong: null },
  { maBan: "BAN04", maBai: "BAI02", tenBai: "", diaDiem: "", trangThai: "Trực tuyến", maCBGiamKhao: null, tenGiamKhao: null, maCBToTruong: null, tenToTruong: null },
];

export default function DotKiemTra() {
  const { co } = useAuth();
  const duocSua = co("KEHOACH.SUA");

  const [danhSach, setDanhSach] = useState<KeHoachItem[]>([]);
  const [dsBai, setDsBai] = useState<BaiItem[]>([]);
  const dsBaiRef = useRef<BaiItem[]>([]);
  const [dsGiamKhao, setDsGiamKhao] = useState<CanBoItem[]>([]);
  const [dsToTruong, setDsToTruong] = useState<CanBoItem[]>([]);

  const [dangTai, setDangTai] = useState(true);
  const [dangLuu, setDangLuu] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

  const [cheDoMoi, setCheDoMoi] = useState(false);
  const [soKHDangChon, setSoKHDangChon] = useState<string | null>(null);

  const [soKH, setSoKH] = useState("");
  const [namHoc, setNamHoc] = useState("2026-2027");
  const [dotKT, setDotKT] = useState("1");
  const [tuNgay, setTuNgay] = useState("");
  const [denNgay, setDenNgay] = useState("");
  const [hanPhucTra, setHanPhucTra] = useState("");
  const [phanCong, setPhanCong] = useState<PhanCongBan[]>(BAN_MAC_DINH);
  const [ngayLap, setNgayLap] = useState("");
  const [tenCBLap, setTenCBLap] = useState("");
  const [dangXuatWord, setDangXuatWord] = useState(false);

  // Phần mở rộng GĐ2 (chỉ hiển thị & thao tác khi HTTT_PHAM_VI=day-du; ẩn 100% khi thu-nghiem).
  const [phamVi, setPhamVi] = useState<"thu-nghiem" | "day-du">("thu-nghiem");
  const [lichKiemTra, setLichKiemTra] = useState<LichKiemTraItem[]>([]);
  const [chiTieu, setChiTieu] = useState<ChiTieuItem[]>([]);
  const [thangLuyenTap, setThangLuyenTap] = useState("");
  const [keHoachLuyenTap, setKeHoachLuyenTap] = useState<KeHoachLuyenTapItem[]>([]);
  const [dangLuuGD2, setDangLuuGD2] = useState(false);

  const napGD2 = useCallback((ct: ChiTietRes, dsBaiHienTai: BaiItem[]) => {
    setPhamVi(ct.phamVi);
    if (ct.phamVi !== "day-du") {
      setLichKiemTra([]);
      setChiTieu([]);
      setKeHoachLuyenTap([]);
      return;
    }
    const dds = ct.dsDaiDoi ?? [];
    const baiMacDinh = dsBaiHienTai[0]?.maBai ?? "BAI01";
    const thang = ct.thangLuyenTap ?? ct.tuNgay.slice(0, 7);
    setThangLuyenTap(thang);
    const lichMap = new Map((ct.lichKiemTra ?? []).map((x) => [x.maDV, x]));
    const ctMap = new Map((ct.chiTieu ?? []).map((x) => [x.maDV, x]));
    const khltMap = new Map((ct.keHoachLuyenTap ?? []).map((x) => [x.maDV, x]));

    setLichKiemTra(
      dds.map((dd, i) => {
        const ex = lichMap.get(dd.maDV);
        return (
          ex ?? {
            maDV: dd.maDV,
            tenDV: dd.tenDV,
            ngayKT: ct.tuNgay,
            buoi: i % 2 === 0 ? "Sáng" : "Chiều",
            maBai: dsBaiHienTai[i < 3 ? 0 : 1]?.maBai ?? baiMacDinh,
          }
        );
      }),
    );
    setChiTieu(
      dds.map((dd) => {
        const ex = ctMap.get(dd.maDV);
        return ex ?? { maDV: dd.maDV, tenDV: dd.tenDV, tyLeDatKH: 90, tyLeKhaGioiKH: 60 };
      }),
    );
    setKeHoachLuyenTap(
      dds.map((dd) => {
        const ex = khltMap.get(dd.maDV);
        return ex ?? { maDV: dd.maDV, tenDV: dd.tenDV, thang, soBuoiKH: 6, soLuotKH: 400 };
      }),
    );
  }, []);

  const taiChiTiet = useCallback(
    async (ma: string, dsBaiTruyenVao?: BaiItem[]) => {
      setLoi(null);
      setThongBao(null);
      try {
        const ct = await api<ChiTietRes>(`/ke-hoach/${encodeURIComponent(ma)}`);
        setCheDoMoi(false);
        setSoKHDangChon(ct.soKH);
        setSoKH(ct.soKH);
        setNamHoc(ct.namHoc);
        setDotKT(String(ct.dotKT));
        setTuNgay(ct.tuNgay);
        setDenNgay(ct.denNgay);
        setHanPhucTra(ct.hanPhucTra);
        setNgayLap(ct.ngayLap);
        setTenCBLap(ct.tenCBLap);
        setPhanCong(ct.phanCongBan.length > 0 ? ct.phanCongBan : BAN_MAC_DINH);
        napGD2(ct, dsBaiTruyenVao ?? dsBaiRef.current);
      } catch (e) {
        setLoi(e instanceof LoiApi ? e.thongBao : "Không tải được chi tiết đợt kiểm tra");
      }
    },
    [napGD2],
  );

  const taiDanhSach = useCallback(
    async (chonMa?: string) => {
      setDangTai(true);
      try {
        const res = await api<DanhSachRes>("/ke-hoach");
        setDanhSach(res.danhSach);
        dsBaiRef.current = res.dsBai;
        setDsBai(res.dsBai);
        setDsGiamKhao(res.dsGiamKhao);
        setDsToTruong(res.dsToTruong);
        setPhamVi(res.phamVi);
        const ma = chonMa ?? res.danhSach[0]?.soKH;
        if (ma) await taiChiTiet(ma, res.dsBai);
      } catch (e) {
        setLoi(e instanceof LoiApi ? e.thongBao : "Không tải được danh sách đợt kiểm tra");
      } finally {
        setDangTai(false);
      }
    },
    [taiChiTiet],
  );

  useEffect(() => {
    void taiDanhSach();
  }, [taiDanhSach]);

  const batDauTaoMoi = () => {
    setCheDoMoi(true);
    setSoKHDangChon(null);
    setLoi(null);
    setThongBao(null);
    const hom = new Date().toISOString().slice(0, 10);
    setSoKH("");
    setNamHoc("2026-2027");
    setDotKT("2");
    setTuNgay(hom);
    setDenNgay(hom);
    setHanPhucTra(hom);
    setNgayLap(hom);
    setTenCBLap("");
    setPhanCong(
      BAN_MAC_DINH.map((b, i) => ({
        ...b,
        maBai: dsBai[i < 2 ? 0 : 1]?.maBai ?? b.maBai,
      })),
    );
  };

  const suaPhanCong = (maBan: string, truong: "maBai" | "maCBGiamKhao" | "maCBToTruong", giaTri: string) => {
    setPhanCong((prev) =>
      prev.map((b) => (b.maBan === maBan ? { ...b, [truong]: truong === "maBai" ? giaTri : giaTri || null } : b)),
    );
  };

  const luuDot = async (e?: FormEvent) => {
    e?.preventDefault();
    setLoi(null);
    setThongBao(null);
    if (!soKH.trim()) {
      setLoi("Vui lòng nhập số kế hoạch");
      return;
    }
    if (tuNgay > denNgay || denNgay > hanPhucTra) {
      setLoi("Ngày không hợp lệ: Từ ngày ≤ Đến ngày ≤ Hạn phúc tra");
      return;
    }
    for (const b of phanCong) {
      if (b.maCBGiamKhao && b.maCBToTruong && b.maCBGiamKhao === b.maCBToTruong) {
        setLoi(`Bàn ${b.maBan}: tổ trưởng phải khác giám khảo`);
        return;
      }
    }

    setDangLuu(true);
    try {
      const payload = {
        soKH: soKH.trim(),
        namHoc: namHoc.trim(),
        dotKT: Number(dotKT),
        tuNgay,
        denNgay,
        hanPhucTra,
        phanCongBan: phanCong.map((b) => ({
          maBan: b.maBan,
          maBai: b.maBai,
          maCBGiamKhao: b.maCBGiamKhao,
          maCBToTruong: b.maCBToTruong,
        })),
      };
      const kq = cheDoMoi
        ? await api<ChiTietRes>("/ke-hoach", { method: "POST", body: payload })
        : await api<ChiTietRes>(`/ke-hoach/${encodeURIComponent(soKHDangChon!)}`, { method: "PUT", body: payload });
      await taiDanhSach(kq.soKH);
      setThongBao(cheDoMoi ? `Đã tạo đợt kiểm tra ${kq.soKH}` : `Đã lưu thay đổi đợt kiểm tra ${kq.soKH}`);
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không lưu được đợt kiểm tra");
    } finally {
      setDangLuu(false);
    }
  };

  const duLieuIn = useMemo<DuLieuMB01>(() => {
    const timCB = (ds: CanBoItem[], ma: string | null) => (ma ? (ds.find((c) => c.maCB === ma) ?? null) : null);
    return {
      soKH,
      namHoc,
      dotKT,
      tuNgay,
      denNgay,
      hanPhucTra,
      ngayLap,
      tenCBLap,
      ban: phanCong.map((b) => {
        const bai = dsBai.find((x) => x.maBai === b.maBai);
        return {
          maBan: b.maBan,
          tenBai: bai?.tenBai ?? b.tenBai,
          diaDiem: bai?.diaDiem ?? b.diaDiem,
          giamKhao: timCB(dsGiamKhao, b.maCBGiamKhao),
          toTruong: timCB(dsToTruong, b.maCBToTruong),
        };
      }),
    };
  }, [soKH, namHoc, dotKT, tuNgay, denNgay, hanPhucTra, ngayLap, tenCBLap, phanCong, dsBai, dsGiamKhao, dsToTruong]);

  const taiWord = async () => {
    setDangXuatWord(true);
    try {
      const { taiWordMB01 } = await import("./wordMB01");
      await taiWordMB01(duLieuIn, `KeHoachKiemTra_${soKH || "DieuLenh"}`);
    } catch {
      setLoi("Không tạo được tệp Word Kế hoạch kiểm tra");
    } finally {
      setDangXuatWord(false);
    }
  };

  const luuGD2 = async () => {
    if (!soKHDangChon || phamVi !== "day-du") return;
    setDangLuuGD2(true);
    setLoi(null);
    setThongBao(null);
    try {
      const kq = await api<ChiTietRes>(`/ke-hoach/${encodeURIComponent(soKHDangChon)}/chi-tiet-gd2`, {
        method: "PUT",
        body: {
          lichKiemTra: lichKiemTra.map((l) => ({
            maDV: l.maDV,
            ngayKT: l.ngayKT,
            buoi: l.buoi,
            maBai: l.maBai,
          })),
          chiTieu: chiTieu.map((c) => ({
            maDV: c.maDV,
            tyLeDatKH: Number(c.tyLeDatKH),
            tyLeKhaGioiKH: Number(c.tyLeKhaGioiKH),
          })),
          keHoachLuyenTap: keHoachLuyenTap.map((k) => ({
            maDV: k.maDV,
            thang: thangLuyenTap || k.thang,
            soBuoiKH: Math.round(Number(k.soBuoiKH)),
            soLuotKH: Math.round(Number(k.soLuotKH)),
          })),
        },
      });
      napGD2(kq, dsBai);
      setThongBao(`Đã lưu lịch kiểm tra, chỉ tiêu huấn luyện và kế hoạch luyện tập đợt ${soKHDangChon}`);
    } catch (err) {
      setLoi(err instanceof LoiApi ? err.thongBao : "Không lưu được lịch kiểm tra & chỉ tiêu GĐ2");
    } finally {
      setDangLuuGD2(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Văn bản MB01 gắn thẳng vào <body>: ẩn trên màn hình; khi in thì chỉ in văn bản này, ẩn toàn bộ ứng dụng
          (tránh thừa trang do khung giao diện). */}
      {createPortal(
        <div className="trang-mb01 hidden print:block">
          <VanBanMB01 d={duLieuIn} />
        </div>,
        document.body,
      )}
      <PageHeader
        tieuDe="Đợt kiểm tra"
        moTa="Lập kế hoạch kiểm tra điều lệnh và phân công 4 bàn chấm"
        maBaoCao="Kế hoạch kiểm tra điều lệnh"
        chiXem={!duocSua}
        phu={
          <div className="flex gap-2">
            <Button
              type="button"
              onClick={() => window.print()}
              title="In Kế hoạch kiểm tra điều lệnh (A4 dọc). Chọn máy in “Lưu dưới dạng PDF” để xuất PDF."
            >
              In / Lưu PDF
            </Button>
            <Button type="button" onClick={() => void taiWord()} disabled={dangXuatWord} title="Tải Kế hoạch kiểm tra điều lệnh dạng Word (.docx) để chỉnh sửa">
              {dangXuatWord ? "Đang tạo..." : "Tải Word"}
            </Button>
          </div>
        }
        nutChinh={
          <RoleGate quyen="KEHOACH.SUA">
            <Button type="button" bien="chinh" disabled={dangLuu} onClick={() => void luuDot()} className="print:hidden">
              {dangLuu ? "Đang lưu..." : "Lưu đợt kiểm tra"}
            </Button>
          </RoleGate>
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[19rem_1fr]">
        <Card
          tieuDe="Danh sách đợt"
          className="print:hidden"
          phai={
            <RoleGate quyen="KEHOACH.SUA">
              <Button type="button" onClick={batDauTaoMoi} className="px-3 py-1.5 text-xs">
                + Tạo đợt mới
              </Button>
            </RoleGate>
          }
        >
          {dangTai ? (
            <p className="text-sm text-slate-600">Đang tải danh sách...</p>
          ) : danhSach.length === 0 ? (
            <EmptyState tieuDe="Chưa có đợt kiểm tra" moTa="Bấm Tạo đợt mới để lập kế hoạch kiểm tra đầu tiên." />
          ) : (
            <ul className="space-y-2">
              {danhSach.map((d) => {
                const dangChon = !cheDoMoi && d.soKH === soKHDangChon;
                return (
                  <li key={d.soKH}>
                    <button
                      type="button"
                      onClick={() => void taiChiTiet(d.soKH)}
                      className={`w-full rounded-md border px-3 py-2.5 text-left transition-colors ${
                        dangChon
                          ? "border-[#0B5D38] bg-emerald-50 text-emerald-950"
                          : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{d.soKH}</span>
                        <span className="text-xs text-slate-600">Đợt {d.dotKT}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-600">Năm học {d.namHoc}</div>
                      <div className="mt-1 text-xs text-slate-600">
                        {fmtNgay(d.tuNgay)} – {fmtNgay(d.denNgay)}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <form onSubmit={(e) => void luuDot(e)} className="space-y-4">
          <Card tieuDe={cheDoMoi ? "Lập đợt kiểm tra mới" : `Thông tin đợt ${soKH}`}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <O nhan="Số kế hoạch">
                <input
                  value={soKH}
                  onChange={(e) => setSoKH(e.target.value)}
                  disabled={!cheDoMoi || !duocSua}
                  placeholder="Ví dụ: KH2602"
                  className={`${kieuInput} disabled:bg-slate-100`}
                  required
                />
              </O>
              <O nhan="Năm học">
                <input
                  value={namHoc}
                  onChange={(e) => setNamHoc(e.target.value)}
                  disabled={!duocSua}
                  placeholder="Ví dụ: 2026-2027"
                  className={`${kieuInput} disabled:bg-slate-100`}
                  required
                />
              </O>
              <O nhan="Đợt kiểm tra">
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={dotKT}
                  onChange={(e) => setDotKT(e.target.value)}
                  disabled={!duocSua}
                  className={`${kieuInput} disabled:bg-slate-100`}
                  required
                />
              </O>
              <O nhan="Từ ngày">
                <input
                  type="date"
                  value={tuNgay}
                  onChange={(e) => setTuNgay(e.target.value)}
                  disabled={!duocSua}
                  className={`${kieuInput} disabled:bg-slate-100`}
                  required
                />
              </O>
              <O nhan="Đến ngày">
                <input
                  type="date"
                  value={denNgay}
                  onChange={(e) => setDenNgay(e.target.value)}
                  disabled={!duocSua}
                  className={`${kieuInput} disabled:bg-slate-100`}
                  required
                />
              </O>
              <O nhan="Hạn phúc tra">
                <input
                  type="date"
                  value={hanPhucTra}
                  onChange={(e) => setHanPhucTra(e.target.value)}
                  disabled={!duocSua}
                  className={`${kieuInput} disabled:bg-slate-100`}
                  required
                />
              </O>
            </div>
          </Card>

          <Card tieuDe="Phân công 4 bàn chấm">
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-600">
                    <th className="px-3 py-2 font-medium">Bàn chấm</th>
                    <th className="px-3 py-2 font-medium">Bãi kiểm tra</th>
                    <th className="px-3 py-2 font-medium">Giám khảo</th>
                    <th className="px-3 py-2 font-medium">Tổ trưởng</th>
                    <th className="px-3 py-2 font-medium print:hidden">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {phanCong.map((b) => (
                    <tr key={b.maBan} className="border-b border-slate-100">
                      <td className="px-3 py-2.5 font-semibold text-slate-900">{b.maBan}</td>
                      <td className="px-3 py-2">
                        <select
                          value={b.maBai}
                          disabled={!duocSua}
                          onChange={(e) => suaPhanCong(b.maBan, "maBai", e.target.value)}
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                        >
                          {dsBai.map((bai) => (
                            <option key={bai.maBai} value={bai.maBai}>
                              {bai.tenBai} ({bai.diaDiem})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={b.maCBGiamKhao ?? ""}
                          disabled={!duocSua}
                          onChange={(e) => suaPhanCong(b.maBan, "maCBGiamKhao", e.target.value)}
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                        >
                          <option value="">-- Chọn giám khảo --</option>
                          {dsGiamKhao.map((cb) => (
                            <option key={cb.maCB} value={cb.maCB}>
                              {cb.hoTen} ({cb.maCB})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          value={b.maCBToTruong ?? ""}
                          disabled={!duocSua}
                          onChange={(e) => suaPhanCong(b.maBan, "maCBToTruong", e.target.value)}
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                        >
                          <option value="">-- Chọn tổ trưởng --</option>
                          {dsToTruong.map((cb) => (
                            <option key={cb.maCB} value={cb.maCB}>
                              {cb.hoTen} ({cb.maCB})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 print:hidden">
                        <StatusBadge mau={mauTrangThaiBan(b.trangThai)}>{b.trangThai}</StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {phamVi === "day-du" && !cheDoMoi && soKHDangChon && (
            <Card
              tieuDe="Lịch kiểm tra, chỉ tiêu huấn luyện & kế hoạch luyện tập (GĐ2)"
              className="print:hidden"
              phai={
                <RoleGate quyen="KEHOACH.SUA">
                  <Button type="button" disabled={dangLuuGD2} onClick={() => void luuGD2()}>
                    {dangLuuGD2 ? "Đang lưu..." : "Lưu lịch & chỉ tiêu"}
                  </Button>
                </RoleGate>
              }
            >
              <div className="space-y-5">
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-800">1. Lịch kiểm tra theo đại đội</h3>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-slate-600">
                          <th className="px-2 py-1.5 font-medium">Đại đội</th>
                          <th className="px-2 py-1.5 font-medium">Ngày kiểm tra</th>
                          <th className="px-2 py-1.5 font-medium">Buổi</th>
                          <th className="px-2 py-1.5 font-medium">Bãi kiểm tra</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lichKiemTra.map((l) => (
                          <tr key={l.maDV} className="border-b border-slate-100">
                            <td className="px-2 py-1.5 font-medium text-slate-900">{l.tenDV} ({l.maDV})</td>
                            <td className="px-2 py-1.5">
                              <input
                                type="date"
                                value={l.ngayKT}
                                disabled={!duocSua}
                                onChange={(e) =>
                                  setLichKiemTra((prev) =>
                                    prev.map((x) => (x.maDV === l.maDV ? { ...x, ngayKT: e.target.value } : x)),
                                  )
                                }
                                className="rounded border border-slate-300 px-2 py-1 text-sm disabled:bg-slate-100"
                              />
                            </td>
                            <td className="px-2 py-1.5">
                              <select
                                value={l.buoi}
                                disabled={!duocSua}
                                onChange={(e) =>
                                  setLichKiemTra((prev) =>
                                    prev.map((x) =>
                                      x.maDV === l.maDV ? { ...x, buoi: e.target.value as "Sáng" | "Chiều" } : x,
                                    ),
                                  )
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-sm disabled:bg-slate-100"
                              >
                                <option value="Sáng">Sáng</option>
                                <option value="Chiều">Chiều</option>
                              </select>
                            </td>
                            <td className="px-2 py-1.5">
                              <select
                                value={l.maBai}
                                disabled={!duocSua}
                                onChange={(e) =>
                                  setLichKiemTra((prev) =>
                                    prev.map((x) => (x.maDV === l.maDV ? { ...x, maBai: e.target.value } : x)),
                                  )
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-sm disabled:bg-slate-100"
                              >
                                {dsBai.map((bai) => (
                                  <option key={bai.maBai} value={bai.maBai}>
                                    {bai.tenBai}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-800">2. Chỉ tiêu huấn luyện &amp; kế hoạch luyện tập tháng {thangLuyenTap}</h3>
                  <div className="mb-2 flex items-center gap-2 text-xs text-slate-600">
                    <span>Tháng kế hoạch luyện tập:</span>
                    <input
                      type="month"
                      value={thangLuyenTap}
                      disabled={!duocSua}
                      onChange={(e) => setThangLuyenTap(e.target.value)}
                      className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-900 disabled:bg-slate-100"
                    />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-slate-600">
                          <th className="px-2 py-1.5 font-medium">Đại đội</th>
                          <th className="px-2 py-1.5 font-medium">Chỉ tiêu Đạt (%)</th>
                          <th className="px-2 py-1.5 font-medium">Chỉ tiêu Khá/Giỏi (%)</th>
                          <th className="px-2 py-1.5 font-medium">Số buổi LT / tháng</th>
                          <th className="px-2 py-1.5 font-medium">Số lượt LT / tháng</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chiTieu.map((c) => {
                          const khlt = keHoachLuyenTap.find((k) => k.maDV === c.maDV);
                          return (
                            <tr key={c.maDV} className="border-b border-slate-100">
                              <td className="px-2 py-1.5 font-medium text-slate-900">{c.tenDV} ({c.maDV})</td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step={0.5}
                                  value={c.tyLeDatKH}
                                  disabled={!duocSua}
                                  onChange={(e) =>
                                    setChiTieu((prev) =>
                                      prev.map((x) => (x.maDV === c.maDV ? { ...x, tyLeDatKH: Number(e.target.value) } : x)),
                                    )
                                  }
                                  className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-sm tabular-nums disabled:bg-slate-100"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  step={0.5}
                                  value={c.tyLeKhaGioiKH}
                                  disabled={!duocSua}
                                  onChange={(e) =>
                                    setChiTieu((prev) =>
                                      prev.map((x) =>
                                        x.maDV === c.maDV ? { ...x, tyLeKhaGioiKH: Number(e.target.value) } : x,
                                      ),
                                    )
                                  }
                                  className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-sm tabular-nums disabled:bg-slate-100"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={khlt?.soBuoiKH ?? 0}
                                  disabled={!duocSua}
                                  onChange={(e) =>
                                    setKeHoachLuyenTap((prev) =>
                                      prev.map((x) => (x.maDV === c.maDV ? { ...x, soBuoiKH: Number(e.target.value) } : x)),
                                    )
                                  }
                                  className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-sm tabular-nums disabled:bg-slate-100"
                                />
                              </td>
                              <td className="px-2 py-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={5000}
                                  value={khlt?.soLuotKH ?? 0}
                                  disabled={!duocSua}
                                  onChange={(e) =>
                                    setKeHoachLuyenTap((prev) =>
                                      prev.map((x) => (x.maDV === c.maDV ? { ...x, soLuotKH: Number(e.target.value) } : x)),
                                    )
                                  }
                                  className="w-28 rounded border border-slate-300 px-2 py-1 text-right text-sm tabular-nums disabled:bg-slate-100"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </Card>
          )}
        </form>
      </div>
    </div>
  );
}
