/**
 * MC-4 Kết quả đợt (PR-07: MH04 · MB03).
 * - Bộ lọc đợt, đại đội (theo phạm vi), ô tìm kiếm.
 * - Dải trạng thái: Phiếu đã đồng bộ · Chưa chấm · Xung đột (còn xung đột thì chặn tính điểm).
 * - Bảng 7 cột điểm động tác + ĐTB + xếp loại + trạng thái duyệt.
 * - Bấm dòng mở ngăn xem phiếu gốc + ảnh minh chứng (kiểm tra TH3 409 MINHCHUNG_BI_THAY_DOI).
 * - Mỗi lúc chỉ một nút chính đổi theo trạng thái: Tính ĐTB & xếp loại -> Duyệt kết quả -> In MB03.
 *   Chỉ huy đơn vị và Ban Giám đốc chỉ thấy nút In MB03.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { api, LoiApi } from "../../shared/api";
import { useAuth } from "../../shared/auth";
import { Button, Card, ConfirmDialog, DataTable, EmptyState, PageHeader, StatusBadge, kieuInput, tongDiemMuc, type Cot } from "../../shared/ui";

type DongTacRef = { maDT: string; thuTu: number; tenDT: string; diemToiDa: number };

type ChiTietDT = {
  maDT: string;
  thuTu: number;
  phan?: string;
  tenDT: string;
  diemToiDa: number;
  diem: number | null;
  tenLoi: string | null;
};

type DongKQ = {
  soKH: string;
  maHV: string;
  hoTen: string;
  maDV: string;
  tenDV: string;
  diemTB: number;
  xepLoai: string;
  phaiKTLai: string;
  trangThaiDuyet: string;
  ngayDuyet: string | null;
  soPhieu: string | null;
  maDe?: string | null;
  tenDe?: string | null;
  maBan: string | null;
  ngayCham: string | null;
  tenGiamKhao: string | null;
  tenToTruong: string | null;
  maMC: string | null;
  diem: Record<string, number | null>;
  chiTietDongTac: ChiTietDT[];
};

type BangKetQuaRes = {
  dot: { soKH: string; namHoc: string; dotKT: number; tuNgay: string; denNgay: string; hanPhucTra: string };
  dsDot: Array<{ soKH: string; nhan: string }>;
  dsDonVi: Array<{ maDV: string; tenDV: string }>;
  dongTac: DongTacRef[];
  thongKe: {
    tongDuKiemTra: number;
    daDongBo: number;
    chuaCham: number;
    xungDot: number;
    soKetQua: number;
    soDaDuyet: number;
    trangThaiDuyetDot: "chua-tinh" | "cho-duyet" | "da-duyet";
  };
  danhSach: DongKQ[];
};

type TrangThaiAnh =
  | { loai: "khong-co" }
  | { loai: "dang-tai" }
  | { loai: "ok"; url: string; maBam: string | null }
  | { loai: "th3"; thongBao: string }
  | { loai: "loi"; thongBao: string };

const fmtNgay = (s: string | null) => (s ? s.split("-").reverse().join("/") : "–");

export default function KetQuaDot() {
  const { co } = useAuth();
  const duocTinh = co("KETQUA.TINH");
  const duocDuyet = co("KETQUA.DUYET");
  const duocIn = co("KETQUA.IN");
  const duocXemMC = co("MINHCHUNG.XEM");

  const [soKH, setSoKH] = useState("");
  const [maDV, setMaDV] = useState("");
  const [q, setQ] = useState("");

  const [data, setData] = useState<BangKetQuaRes | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [dangXuLy, setDangXuLy] = useState(false);
  const [dangXuatWord, setDangXuatWord] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);
  const [moXacNhanDuyet, setMoXacNhanDuyet] = useState(false);

  const [dongChon, setDongChon] = useState<DongKQ | null>(null);
  const [anhMC, setAnhMC] = useState<TrangThaiAnh>({ loai: "khong-co" });

  const tai = useCallback(async () => {
    setDangTai(true);
    setLoi(null);
    try {
      const p = new URLSearchParams();
      if (soKH) p.set("soKH", soKH);
      if (maDV) p.set("maDV", maDV);
      if (q.trim()) p.set("q", q.trim());
      const qs = p.toString() ? `?${p.toString()}` : "";
      const res = await api<BangKetQuaRes>(`/ket-qua/bang${qs}`);
      setData(res);
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không tải được bảng kết quả đợt");
    } finally {
      setDangTai(false);
    }
  }, [soKH, maDV, q]);

  useEffect(() => {
    void tai();
  }, [tai]);

  // Tải ảnh minh chứng khi chọn một dòng học viên (kiểm tra TH3 SHA-256 trên máy chủ).
  useEffect(() => {
    if (!dongChon?.maMC || !duocXemMC) {
      setAnhMC({ loai: "khong-co" });
      return;
    }
    let huy = false;
    let objectUrl: string | null = null;
    setAnhMC({ loai: "dang-tai" });

    fetch(`/api/minhchung/${encodeURIComponent(dongChon.maMC)}`, { credentials: "same-origin" })
      .then(async (res) => {
        if (huy) return;
        if (res.status === 409) {
          const body = (await res.json().catch(() => ({}))) as { thongBao?: string };
          setAnhMC({
            loai: "th3",
            thongBao:
              body.thongBao ??
              "Cảnh báo toàn vẹn (TH3): Tệp ảnh minh chứng không khớp mã băm SHA-256",
          });
          return;
        }
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { thongBao?: string };
          setAnhMC({ loai: "loi", thongBao: body.thongBao ?? `Không tải được ảnh minh chứng (${res.status})` });
          return;
        }
        const blob = await res.blob();
        if (huy) return;
        objectUrl = URL.createObjectURL(blob);
        setAnhMC({ loai: "ok", url: objectUrl, maBam: res.headers.get("X-Ma-Bam-Tep") });
      })
      .catch(() => {
        if (!huy) setAnhMC({ loai: "loi", thongBao: "Không kết nối được tới máy chủ để tải ảnh minh chứng" });
      });

    return () => {
      huy = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [dongChon, duocXemMC]);

  const chayTinhDiem = async () => {
    if (!data) return;
    setDangXuLy(true);
    setLoi(null);
    setThongBao(null);
    try {
      const kq = await api<{ soKetQua: number }>("/ket-qua/tinh", {
        method: "POST",
        body: { soKH: data.dot.soKH },
      });
      setThongBao(`Đã tính điểm trung bình và xếp loại cho ${kq.soKetQua} học viên`);
      await tai();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không tính được điểm đợt kiểm tra");
    } finally {
      setDangXuLy(false);
    }
  };

  const chayDuyet = async () => {
    if (!data) return;
    setMoXacNhanDuyet(false);
    setDangXuLy(true);
    setLoi(null);
    setThongBao(null);
    try {
      const kq = await api<{ soDaDuyet: number }>("/ket-qua/duyet", {
        method: "POST",
        body: { soKH: data.dot.soKH },
      });
      setThongBao(`Đã duyệt và khoá kết quả cho ${kq.soDaDuyet} học viên`);
      await tai();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không duyệt được kết quả đợt");
    } finally {
      setDangXuLy(false);
    }
  };

  const trangThaiDot = data?.thongKe.trangThaiDuyetDot ?? "chua-tinh";
  const conXungDot = (data?.thongKe.xungDot ?? 0) > 0;

  const taiWordMB03 = async () => {
    if (!data) return;
    setDangXuatWord(true);
    setLoi(null);
    try {
      const { taiWordMB03: xuat } = await import("./wordMB03");
      const tenDonViLoc = maDV
        ? (data.dsDonVi.find((x) => x.maDV === maDV)?.tenDV ?? maDV)
        : "Toàn bộ đơn vị trong phạm vi";
      await xuat(
        {
          soKH: data.dot.soKH,
          namHoc: data.dot.namHoc,
          dotKT: data.dot.dotKT,
          tuNgay: data.dot.tuNgay,
          denNgay: data.dot.denNgay,
          tenDonViLoc,
          dongTac: data.dongTac,
          danhSach: data.danhSach,
        },
        `BangKetQuaKiemTra_${data.dot.soKH}${maDV ? `_${maDV}` : ""}`,
      );
    } catch {
      setLoi("Không tạo được tệp Word Bảng kết quả kiểm tra");
    } finally {
      setDangXuatWord(false);
    }
  };

  // Trợ lý tính điểm; Trưởng phòng ĐT duyệt, khoá; các cấp có quyền in thì in/tải Word bảng kết quả; còn lại chỉ xem.
  const nutIn = duocIn ? (
    <Button type="button" onClick={() => window.print()} className="print:hidden">
      In bảng kết quả
    </Button>
  ) : null;
  const nutWord = duocIn ? (
    <Button
      type="button"
      disabled={dangXuatWord || !data || data.danhSach.length === 0}
      onClick={() => void taiWordMB03()}
      className="print:hidden"
      title="Tải Bảng kết quả kiểm tra điều lệnh dạng Word (.docx) khổ A4 ngang"
    >
      {dangXuatWord ? "Đang tạo..." : "Tải Word bảng kết quả"}
    </Button>
  ) : null;
  let nutChinh: ReactNode = null;
  let nutPhu: ReactNode = null;
  if (trangThaiDot === "chua-tinh") {
    if (duocTinh) {
      nutChinh = (
        <Button
          type="button"
          bien="chinh"
          disabled={dangXuLy || conXungDot || (data?.thongKe.daDongBo ?? 0) === 0}
          onClick={() => void chayTinhDiem()}
          className="print:hidden"
        >
          {dangXuLy ? "Đang tính..." : "Tính ĐTB & xếp loại"}
        </Button>
      );
    }
  } else if (trangThaiDot === "cho-duyet") {
    if (duocDuyet) {
      nutChinh = (
        <Button
          type="button"
          bien="chinh"
          disabled={dangXuLy || conXungDot}
          onClick={() => setMoXacNhanDuyet(true)}
          className="print:hidden"
        >
          {dangXuLy ? "Đang duyệt..." : "Duyệt kết quả"}
        </Button>
      );
    }
    nutPhu = (
      <div className="flex items-center gap-2 print:hidden">
        {duocTinh && (
          <Button type="button" disabled={dangXuLy || conXungDot} onClick={() => void chayTinhDiem()}>
            Tính lại
          </Button>
        )}
        {nutWord}
        {nutIn}
      </div>
    );
  } else {
    nutChinh = nutIn;
    nutPhu = nutWord;
  }

  const dongTacs = data?.dongTac ?? [];
  const cotBang: Cot<DongKQ>[] = [
    { tieuDe: "Mã HV", o: (r) => <span className="font-mono text-xs font-medium">{r.maHV}</span> },
    { tieuDe: "Họ và tên", o: (r) => <span className="font-medium text-slate-900">{r.hoTen}</span> },
    { tieuDe: "Đơn vị", o: (r) => r.tenDV },
    { tieuDe: "Đề", o: (r) => <span className="font-mono text-xs text-slate-700">{r.maDe ?? "–"}</span> },
    ...dongTacs.map((dt): Cot<DongKQ> => ({
      tieuDe: dt.maDT.startsWith("M") ? `Mục ${dt.thuTu}` : `ĐT${dt.thuTu}`,
      o: (r) => {
        const val = r.diem[dt.maDT] ?? r.diem[`M${dt.thuTu}`];
        return val === null || val === undefined ? "–" : val;
      },
      canPhai: true,
    })),
    {
      tieuDe: "Tổng điểm",
      o: (r) => <span className="font-semibold text-blue-900">{r.diemTB.toFixed(2)}</span>,
      canPhai: true,
    },
    {
      tieuDe: "Xếp loại",
      o: (r) => <StatusBadge mau={r.xepLoai === "Không đạt" ? "do" : "xanh"}>{r.xepLoai}</StatusBadge>,
    },
    {
      tieuDe: "Trạng thái",
      o: (r) => (
        <StatusBadge mau={r.trangThaiDuyet === "Đã duyệt" ? "xanh" : "vang"}>{r.trangThaiDuyet}</StatusBadge>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        tieuDe="Kết quả đợt"
        moTa={data ? `Tổng hợp kết quả kiểm tra đợt ${data.dot.soKH} · Năm học ${data.dot.namHoc}` : "Tổng hợp điểm và xếp loại điều lệnh đội ngũ"}
        maBaoCao="Bảng kết quả kiểm tra điều lệnh"
        chiXem={!duocTinh && !duocDuyet}
        phu={nutPhu}
        nutChinh={nutChinh}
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

      {data && (
        <>
          <Card className="print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Chọn đợt kiểm tra"
                  value={data.dot.soKH}
                  onChange={(e) => {
                    setSoKH(e.target.value);
                    setDongChon(null);
                  }}
                  className={`${kieuInput} w-auto py-1.5 text-sm`}
                >
                  {data.dsDot.map((d) => (
                    <option key={d.soKH} value={d.soKH}>
                      {d.nhan}
                    </option>
                  ))}
                </select>

                {data.dsDonVi.length > 1 && (
                  <select
                    aria-label="Lọc đại đội"
                    value={maDV}
                    onChange={(e) => setMaDV(e.target.value)}
                    className={`${kieuInput} w-auto py-1.5 text-sm`}
                  >
                    <option value="">Tất cả đơn vị</option>
                    {data.dsDonVi.map((dv) => (
                      <option key={dv.maDV} value={dv.maDV}>
                        {dv.tenDV} ({dv.maDV})
                      </option>
                    ))}
                  </select>
                )}

                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Tìm mã hoặc họ tên học viên..."
                  className={`${kieuInput} w-64 py-1.5 text-sm`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-slate-700">
                  Phiếu đã đồng bộ:{" "}
                  <strong className="tabular-nums text-slate-900">
                    {data.thongKe.daDongBo}/{data.thongKe.tongDuKiemTra}
                  </strong>
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-700">
                  Chưa chấm: <strong className="tabular-nums text-slate-900">{data.thongKe.chuaCham}</strong>
                </span>
                <span className="text-slate-400">·</span>
                <span className={conXungDot ? "font-semibold text-red-700" : "text-slate-700"}>
                  Xung đột: <strong className="tabular-nums">{data.thongKe.xungDot}</strong>
                </span>
              </div>
            </div>

            {conXungDot && (
              <div className="mt-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                Còn {data.thongKe.xungDot} phiếu xung đột chưa xử lý. Vui lòng xử lý hết tại màn Giám sát bàn chấm trước khi tính điểm.
              </div>
            )}
          </Card>

          <div className={`grid grid-cols-1 gap-4 ${dongChon ? "xl:grid-cols-[1fr_24rem]" : ""}`}>
            <Card
              tieuDe={`Bảng tổng hợp kết quả (${data.danhSach.length} học viên)`}
              phai={
                <StatusBadge
                  mau={
                    trangThaiDot === "da-duyet" ? "xanh" : trangThaiDot === "cho-duyet" ? "vang" : "xam"
                  }
                >
                  {trangThaiDot === "da-duyet"
                    ? "Đã duyệt"
                    : trangThaiDot === "cho-duyet"
                      ? "Chờ duyệt"
                      : "Chưa tính điểm"}
                </StatusBadge>
              }
            >
              {dangTai ? (
                <p className="text-sm text-slate-600">Đang tải bảng kết quả...</p>
              ) : data.danhSach.length === 0 ? (
                <EmptyState
                  tieuDe="Chưa có kết quả"
                  moTa={
                    duocTinh
                      ? "Bấm nút Tính ĐTB & xếp loại sau khi các bàn chấm đã đồng bộ phiếu về máy chủ."
                      : "Chưa có dữ liệu kết quả cho bộ lọc hiện tại."
                  }
                />
              ) : (
                <DataTable<DongKQ>
                  cot={cotBang}
                  dong={data.danhSach}
                  khoa={(r) => `${r.soKH}-${r.maHV}`}
                  onChon={(r) => setDongChon(r)}
                />
              )}
            </Card>

            {dongChon && (
              <Card
                tieuDe={`Phiếu gốc · ${dongChon.hoTen}`}
                className="print:hidden"
                phai={
                  <Button type="button" className="px-2.5 py-1 text-xs" onClick={() => setDongChon(null)}>
                    Đóng
                  </Button>
                }
              >
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-2 gap-2 rounded-md bg-slate-50 p-3 text-xs text-slate-700">
                    <div>
                      Mã HV: <strong className="text-slate-900">{dongChon.maHV}</strong>
                    </div>
                    <div>
                      Đơn vị: <strong className="text-slate-900">{dongChon.tenDV}</strong>
                    </div>
                    <div>
                      Số phiếu: <strong className="text-slate-900">{dongChon.soPhieu ?? "–"}</strong>
                    </div>
                    <div>
                      Bàn chấm: <strong className="text-slate-900">{dongChon.maBan ?? "–"}</strong>
                    </div>
                    <div>
                      Đề thi: <strong className="text-slate-900">{dongChon.tenDe ?? dongChon.maDe ?? "–"}</strong>
                    </div>
                    <div>Giám khảo: {dongChon.tenGiamKhao ?? "–"}</div>
                    <div>Tổ trưởng: {dongChon.tenToTruong ?? "–"}</div>
                    <div>Ngày chấm: {fmtNgay(dongChon.ngayCham)}</div>
                    <div>Ngày duyệt: {fmtNgay(dongChon.ngayDuyet)}</div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase text-slate-600">
                      Chi tiết điểm ({dongChon.tenDe ?? "từng mục"})
                    </h3>
                    <div className="divide-y divide-slate-100 rounded border border-slate-200 text-xs">
                      {dongChon.chiTietDongTac.map((ct) => (
                        <div key={ct.maDT} className="flex items-center justify-between gap-2 px-3 py-1.5">
                          <div>
                            <div className="font-medium text-slate-800">
                              {ct.thuTu}. {ct.tenDT}
                            </div>
                            {ct.phan && <div className="text-[11px] text-slate-500">{ct.phan}</div>}
                            {ct.tenLoi && <div className="text-red-700">Lỗi: {ct.tenLoi}</div>}
                          </div>
                          <div className="font-semibold tabular-nums text-slate-900">
                            {ct.diem === null ? "–" : `${ct.diem}/${ct.diemToiDa}`}
                          </div>
                        </div>
                      ))}
                      <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-1.5 font-semibold text-slate-900">
                        <div>Tổng điểm</div>
                        <div className="tabular-nums">{(tongDiemMuc(dongChon.chiTietDongTac) ?? "–").replace(/ /g, "")}</div>
                      </div>
                    </div>
                  </div>

                  {duocXemMC && (
                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase text-slate-600">Ảnh phiếu chấm giấy</h3>
                      {anhMC.loai === "khong-co" && (
                        <p className="text-xs text-slate-500">Phiếu này chưa đính kèm ảnh minh chứng.</p>
                      )}
                      {anhMC.loai === "dang-tai" && (
                        <p className="text-xs text-slate-600">Đang kiểm tra mã băm SHA-256 và tải ảnh...</p>
                      )}
                      {anhMC.loai === "th3" && (
                        <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-xs text-red-800">
                          <div className="font-semibold">Cảnh báo toàn vẹn ảnh minh chứng (TH3)</div>
                          <div className="mt-1">{anhMC.thongBao}</div>
                        </div>
                      )}
                      {anhMC.loai === "loi" && (
                        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                          {anhMC.thongBao}
                        </div>
                      )}
                      {anhMC.loai === "ok" && (
                        <div className="space-y-1.5">
                          <img
                            src={anhMC.url}
                            alt={`Phiếu chấm giấy của ${dongChon.hoTen}`}
                            className="w-full rounded border border-slate-200 object-contain"
                          />
                          {anhMC.maBam && (
                            <div className="font-mono text-[11px] text-green-800">
                              SHA-256 hợp lệ: {anhMC.maBam.slice(0, 16)}…
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        mo={moXacNhanDuyet}
        tieuDe="Xác nhận duyệt kết quả đợt"
        noiDung={
          <p>
            Sau khi duyệt đợt <strong>{data?.dot.soKH}</strong>, kết quả của{" "}
            <strong>{data?.thongKe.soKetQua ?? 0} học viên</strong> sẽ bị khoá và học viên có thể tự tra cứu. Bạn có chắc
            chắn muốn duyệt?
            {(data?.thongKe.chuaCham ?? 0) > 0 && (
              <span className="mt-2 block rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                Lưu ý: còn <strong>{data?.thongKe.chuaCham}</strong> học viên dự kiểm tra chưa có phiếu chấm. Họ sẽ không có
                kết quả trong đợt này nếu duyệt bây giờ.
              </span>
            )}
          </p>
        }
        nhanXacNhan="Duyệt và khoá kết quả"
        onDong={() => setMoXacNhanDuyet(false)}
        onXacNhan={() => void chayDuyet()}
      />
    </div>
  );
}
