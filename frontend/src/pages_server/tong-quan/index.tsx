/**
 * Trang Tổng quan (mục 5A.4): một trang, một API, nội dung đổi theo hồ sơ.
 * Chỉ tóm tắt và dẫn sang màn của bước đang làm; không có biểu mẫu, không sửa dữ liệu.
 */
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { api } from "../../shared/api";
import { RoleGate, useAuth } from "../../shared/auth";
import { Card, EmptyState, PageHeader, StatusBadge, kieuInput } from "../../shared/ui";
import { BieuDoXepLoai, type NhomXepLoai } from "./BieuDoXepLoai";

type Buoc = { so: number; ten: string; trangThai: "xong" | "dang" | "chua"; chiTiet?: string; duongDan?: string };
type ViecCho = { noiDung: string; mucDo: "do" | "vang" | "lam"; duongDan?: string };
type TienDo = { ma: string; ten: string; quanSo: number; duKiemTra: number; daCham: number; coDanhSach: boolean };
type Lich = { maBan: string; bai: string; diaDiem: string; ngay: string; vaiTro: string; dongNghiep: Array<{ MaCB: string; hoTen: string; vaiTro: string }> };
type TQ = {
  bienThe: "troly" | "chihuy" | "bgd" | "khoa";
  dot: { soKH: string; namHoc: string; dotKT: number; tuNgay: string; denNgay: string; dangDienRa: boolean };
  dsDot: Array<{ soKH: string; nhan: string }>;
  buoc?: Buoc[];
  viecTiepTheo?: { nhan: string; duongDan: string | null } | null;
  chiSo?: {
    quanSo: number; duKiemTra: number; vangCoLyDo: number; daCham: number; banTrucTuyen: number; tongBan: number;
    xungDot: number; tyLeDat: number | null; soKhongDat: number; soKetQua: number; donPhucTraCho?: number; canhBaoMoi?: number;
  };
  nhomTheo?: "lop" | "dai-doi";
  tienDo?: TienDo[];
  xepLoaiDanhMuc?: Array<{ ma: string; ten: string }>;
  xepLoai?: NhomXepLoai[];
  viecCho?: ViecCho[];
  heThong?: { saoLuuCuoi: string | null; quetToanVenCuoi: string | null; dangNhapThatBai24h: number; taiKhoanKhoa: number };
  lichCham?: Lich[];
  capNhatLuc: string;
};

const fmtNgay = (s: string) => s.split("-").reverse().join("/");

function ThanhBuoc({ buoc, tiepTheo }: { buoc: Buoc[]; tiepTheo?: TQ["viecTiepTheo"] }) {
  return (
    <Card>
      <ol className="flex flex-wrap items-center gap-2">
        {buoc.map((b, i) => (
          <li key={b.so} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className="h-px w-6 bg-slate-300" />}
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${
                b.trangThai === "xong" ? "bg-green-100 text-green-900" : b.trangThai === "dang" ? "bg-blue-100 font-semibold text-blue-900 ring-2 ring-blue-700" : "bg-slate-100 text-slate-600"
              }`}
            >
              <span className="tabular-nums">({b.so})</span> {b.ten}
              {b.trangThai === "xong" && <span aria-label="xong">✓</span>}
              {b.chiTiet && <span className="tabular-nums">{b.chiTiet}</span>}
            </span>
          </li>
        ))}
      </ol>
      {tiepTheo && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <p className="text-sm text-slate-800">
            Việc tiếp theo: <b>{tiepTheo.nhan}</b>
          </p>
          {tiepTheo.duongDan && (
            <Link to={tiepTheo.duongDan} className="rounded-md bg-blue-800 px-4 py-2 text-sm font-medium text-white hover:bg-blue-900">
              Mở màn này
            </Link>
          )}
        </div>
      )}
    </Card>
  );
}

function O({ nhan, giaTri, phu, mau }: { nhan: string; giaTri: string | number; phu?: string; mau?: "do" }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-sm text-slate-600">{nhan}</div>
      <div className={`mt-1 text-3xl font-semibold tabular-nums ${mau === "do" ? "text-red-700" : "text-slate-900"}`}>{giaTri}</div>
      {phu && <div className="mt-0.5 text-xs text-slate-600">{phu}</div>}
    </div>
  );
}

function TienDoCham({ ds, theoLop }: { ds: TienDo[]; theoLop: boolean }) {
  return (
    <Card tieuDe={`Tiến độ chấm theo ${theoLop ? "lớp" : "đại đội"}`}>
      <ul className="space-y-2.5">
        {ds.map((d) => {
          const tong = d.coDanhSach ? d.duKiemTra : d.quanSo;
          const pt = tong ? Math.round((d.daCham / tong) * 100) : 0;
          return (
            <li key={d.ma} className="grid grid-cols-[3.5rem_1fr_6.5rem] items-center gap-3 text-sm">
              <span className="font-medium">{d.ma}</span>
              <span className="h-3 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={pt} aria-valuemin={0} aria-valuemax={100} aria-label={`${d.ten}: đã chấm ${d.daCham}/${tong}`}>
                <span className={`block h-full rounded-full ${pt >= 100 ? "bg-green-600" : "bg-blue-700"}`} style={{ width: `${pt}%` }} />
              </span>
              <span className="text-right tabular-nums text-slate-700">{d.coDanhSach ? `${d.daCham}/${d.duKiemTra}` : "chưa có DS"}</span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function DanhSachViecCho({ ds }: { ds: ViecCho[] }) {
  return (
    <Card tieuDe="Việc chờ xử lý">
      {ds.length === 0 ? (
        <p className="text-sm text-slate-600">Không có việc nào đang chờ.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {ds.map((v) => (
            <li key={v.noiDung} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="flex items-center gap-2">
                <StatusBadge mau={v.mucDo === "do" ? "do" : v.mucDo === "vang" ? "vang" : "lam"}>{v.mucDo === "do" ? "Cần xử lý" : "Chờ"}</StatusBadge>
                {v.noiDung}
              </span>
              {v.duongDan && (
                <Link to={v.duongDan} className="shrink-0 text-blue-800 hover:underline" aria-label={`Mở: ${v.noiDung}`}>
                  Mở →
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function XepLoai({ tq }: { tq: TQ }) {
  const theoLop = tq.nhomTheo === "lop";
  return (
    <Card tieuDe={`Xếp loại theo ${theoLop ? "lớp" : "đại đội"}`}>
      {tq.xepLoai && tq.xepLoai.length > 0 ? (
        <BieuDoXepLoai danhMuc={tq.xepLoaiDanhMuc ?? []} nhom={tq.xepLoai} />
      ) : (
        <p className="text-sm text-slate-600">Đợt này chưa tính điểm. Biểu đồ hiện sau khi trợ lý tính ĐTB và xếp loại.</p>
      )}
    </Card>
  );
}

function LichCham({ ds }: { ds: Lich[] }) {
  return (
    <Card tieuDe="Lịch chấm của tôi">
      {ds.length === 0 ? (
        <p className="text-sm text-slate-600">Bạn chưa được phân công bàn chấm trong đợt này.</p>
      ) : (
        <ul className="space-y-3">
          {ds.map((l) => (
            <li key={l.maBan + l.vaiTro} className="rounded-md border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-semibold">{l.maBan}</span>
                <StatusBadge mau="lam">{l.vaiTro}</StatusBadge>
                <span className="text-sm text-slate-700">
                  {fmtNgay(l.ngay)} · {l.bai} ({l.diaDiem})
                </span>
              </div>
              {l.dongNghiep.length > 0 && (
                <p className="mt-1 text-sm text-slate-700">Cùng bàn: {l.dongNghiep.map((d) => `${d.hoTen} (${d.vaiTro.toLowerCase()})`).join(", ")}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-sm text-slate-700">Chấm và xác nhận trên máy tính bảng ở chế độ Bàn chấm.</p>
    </Card>
  );
}

export default function TongQuan() {
  const { me } = useAuth();
  const [soKH, setSoKH] = useState<string>("");
  const [tq, setTq] = useState<TQ | null>(null);
  const [loi, setLoi] = useState<string | null>(null);

  const tai = useCallback(() => {
    api<TQ>(`/tong-quan${soKH ? `?soKH=${encodeURIComponent(soKH)}` : ""}`)
      .then((d) => {
        setTq(d);
        setLoi(null);
      })
      .catch((e: Error) => setLoi(e.message));
  }, [soKH]);

  useEffect(tai, [tai]);
  // Tự làm mới mỗi 30 giây để số liệu bàn trực tuyến và tiến độ luôn đồng bộ với bàn chấm.
  useEffect(() => {
    if (!tq) return;
    const id = setInterval(tai, 30_000);
    return () => clearInterval(id);
  }, [tq, tai]);

  const chonDot = (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      Đợt
      <select className={`${kieuInput} w-auto py-1.5 text-sm`} value={tq?.dot.soKH ?? ""} onChange={(e) => setSoKH(e.target.value)}>
        {tq?.dsDot.map((d) => <option key={d.soKH} value={d.soKH}>{d.nhan}</option>)}
      </select>
    </label>
  );

  if (loi) return <EmptyState tieuDe="Không tải được Tổng quan" moTa={loi} />;
  if (!tq) return <p className="text-slate-600">Đang tải...</p>;
  const c = tq.chiSo;
  const moTa = `${fmtNgay(tq.dot.tuNgay)} – ${fmtNgay(tq.dot.denNgay)}${tq.dot.dangDienRa ? " · đang diễn ra, tự làm mới 30 giây" : ""} · Cập nhật ${tq.capNhatLuc.slice(11, 16)}`;

  return (
    <>
      <PageHeader
        tieuDe="Tổng quan"
        moTa={moTa}
        phu={
          <>
            {chonDot}
            <button
              type="button"
              onClick={tai}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Làm mới
            </button>
            {tq.bienThe === "bgd" && (
              <RoleGate quyen="KETQUA.IN">
                <Link to="/ket-qua" className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">
                  In bảng kết quả
                </Link>
              </RoleGate>
            )}
          </>
        }
      />

      {tq.bienThe === "khoa" && <LichCham ds={tq.lichCham ?? []} />}

      {tq.bienThe !== "khoa" && c && (
        <div className="space-y-4">
          {tq.buoc && tq.buoc.length > 0 && <ThanhBuoc buoc={tq.buoc} tiepTheo={tq.viecTiepTheo} />}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tq.bienThe === "troly" && (
              <>
                <O nhan="Dự kiểm tra" giaTri={c.duKiemTra} phu={`Vắng có lý do: ${c.vangCoLyDo}`} />
                <O nhan="Đã chấm" giaTri={`${c.daCham}/${c.duKiemTra}`} />
                <O nhan="Bàn trực tuyến" giaTri={`${c.banTrucTuyen}/${c.tongBan}`} mau={c.banTrucTuyen < c.tongBan ? "do" : undefined} />
                <O nhan="Phiếu xung đột" giaTri={c.xungDot} mau={c.xungDot ? "do" : undefined} />
              </>
            )}
            {tq.bienThe === "chihuy" && (
              <>
                <O nhan={`Quân số ${me?.maDVPhamVi ?? ""}`} giaTri={c.quanSo} />
                <O nhan="Vắng có lý do" giaTri={c.vangCoLyDo} />
                <O nhan="Đã chấm" giaTri={`${c.daCham}/${c.duKiemTra}`} />
                <O nhan="Tỷ lệ đạt" giaTri={c.tyLeDat === null ? "–" : `${c.tyLeDat}%`} phu={c.tyLeDat === null ? "Chưa có kết quả" : undefined} />
              </>
            )}
            {tq.bienThe === "bgd" && (
              <>
                <O nhan="Dự kiểm tra" giaTri={c.duKiemTra} />
                <O nhan="Đã chấm" giaTri={c.daCham} />
                <O nhan="Tỷ lệ đạt toàn tiểu đoàn" giaTri={c.tyLeDat === null ? "–" : `${c.tyLeDat}%`} phu={c.tyLeDat === null ? "Chưa có kết quả" : undefined} />
                <O nhan="Số không đạt" giaTri={c.soKetQua ? c.soKhongDat : "–"} mau={c.soKhongDat ? "do" : undefined} />
              </>
            )}
          </div>

          {tq.bienThe !== "bgd" && (
            <div className="grid gap-4 lg:grid-cols-2">
              <TienDoCham ds={tq.tienDo ?? []} theoLop={tq.nhomTheo === "lop"} />
              <DanhSachViecCho ds={tq.viecCho ?? []} />
            </div>
          )}

          <XepLoai tq={tq} />

          {tq.heThong && (
            <Card tieuDe="Hệ thống" phai={<Link to="/quan-tri" className="text-sm text-blue-800 hover:underline">Quản trị →</Link>}>
              <dl className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
                <div><dt className="text-slate-600">Sao lưu cuối</dt><dd className="font-medium">{tq.heThong.saoLuuCuoi ?? "Chưa có"}</dd></div>
                <div><dt className="text-slate-600">Quét toàn vẹn</dt><dd className="font-medium">{tq.heThong.quetToanVenCuoi ?? "Chưa quét"}</dd></div>
                <div><dt className="text-slate-600">Đăng nhập thất bại 24 giờ</dt><dd className="font-medium tabular-nums">{tq.heThong.dangNhapThatBai24h}</dd></div>
                <div><dt className="text-slate-600">Tài khoản đang khoá</dt><dd className="font-medium tabular-nums">{tq.heThong.taiKhoanKhoa}</dd></div>
              </dl>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
