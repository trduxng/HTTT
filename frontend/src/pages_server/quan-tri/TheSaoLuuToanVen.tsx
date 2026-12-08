/** Thẻ 3 của MC-0 Quản trị: Sao lưu SQLite, Quét toàn vẹn (TH2), Dọn ảnh minh chứng quá hạn. */
import { useCallback, useEffect, useState } from "react";

import { api, LoiApi } from "../../shared/api";
import { Button, Card, ConfirmDialog, DataTable, StatusBadge, type Cot } from "../../shared/ui";

type TepSaoLuu = { tenTep: string; kichThuoc: number; thoiDiem: string };
type MinhChungHetHan = { maMC: string; soPhieu: string; duongDan: string; thoiDiemGhi: string; hanLuuTru: string };

type KetQuaQuet = {
  thoiDiem: string;
  tongPhieuCham: number;
  phieuChamLoi: Array<{ soPhieu: string; soKH: string; maHV: string; trangThai: string; lyDo: string }>;
  tongKetQua: number;
  ketQuaLoi: Array<{ soKH: string; maHV: string; diemTB: number; maXL: string; trangThaiDuyet: string; lyDo: string }>;
  chuoiNhatKy: { hopLe: boolean; tong: number; dongLoi: number[] };
  hopLe: boolean;
};

const fmtSize = (bytes: number) => (bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(2)} MB`);

export function TheSaoLuuToanVen() {
  const [dsSaoLuu, setDsSaoLuu] = useState<TepSaoLuu[]>([]);
  const [dsHetHan, setDsHetHan] = useState<MinhChungHetHan[]>([]);
  const [ketQuaQuet, setKetQuaQuet] = useState<KetQuaQuet | null>(null);
  const [dangChay, setDangChay] = useState(false);
  const [moXacNhanDon, setMoXacNhanDon] = useState(false);
  const [tepPhucHoi, setTepPhucHoi] = useState<string | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const [thongBao, setThongBao] = useState<string | null>(null);

  const tai = useCallback(async () => {
    try {
      const [sl, hh] = await Promise.all([
        api<{ danhSach: TepSaoLuu[] }>("/quan-tri/sao-luu"),
        api<{ danhSach: MinhChungHetHan[] }>("/quan-tri/minh-chung-het-han"),
      ]);
      setDsSaoLuu(sl.danhSach);
      setDsHetHan(hh.danhSach);
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không tải được trạng thái sao lưu");
    }
  }, []);

  useEffect(() => {
    void tai();
  }, [tai]);

  const chaySaoLuu = async () => {
    setDangChay(true);
    setLoi(null);
    setThongBao(null);
    try {
      const kq = await api<TepSaoLuu>("/quan-tri/sao-luu", { method: "POST" });
      setThongBao(`Đã tạo bản sao lưu ${kq.tenTep} (${fmtSize(kq.kichThuoc)})`);
      await tai();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không tạo được bản sao lưu");
    } finally {
      setDangChay(false);
    }
  };

  const chayQuetToanVen = async () => {
    setDangChay(true);
    setLoi(null);
    setThongBao(null);
    try {
      const kq = await api<KetQuaQuet>("/quan-tri/quet-toan-ven", { method: "POST" });
      setKetQuaQuet(kq);
      setThongBao(kq.hopLe ? "Toàn bộ dữ liệu và chuỗi nhật ký đều nguyên vẹn" : "Phát hiện bản ghi sai lệch toàn vẹn dữ liệu");
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không quét được toàn vẹn dữ liệu");
    } finally {
      setDangChay(false);
    }
  };

  const chayDonMinhChung = async () => {
    setMoXacNhanDon(false);
    setDangChay(true);
    setLoi(null);
    setThongBao(null);
    try {
      const kq = await api<{ soBanGhiDaXoa: number; soTepDaXoa: number }>("/quan-tri/don-minh-chung", { method: "POST" });
      setThongBao(`Đã dọn ${kq.soBanGhiDaXoa} bản ghi minh chứng quá hạn (${kq.soTepDaXoa} tệp ảnh)`);
      await tai();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không dọn được ảnh minh chứng");
    } finally {
      setDangChay(false);
    }
  };

  const chayPhucHoi = async () => {
    if (!tepPhucHoi) return;
    const ten = tepPhucHoi;
    setTepPhucHoi(null);
    setDangChay(true);
    setLoi(null);
    setThongBao(null);
    try {
      const kq = await api<{ tenTep: string; banDuPhongTruocKhiPhucHoi: string }>(
        `/quan-tri/sao-luu/${encodeURIComponent(ten)}/phuc-hoi`,
        { method: "POST" },
      );
      setThongBao(`Đã phục hồi CSDL từ ${kq.tenTep} (đã tự tạo bản dự phòng ${kq.banDuPhongTruocKhiPhucHoi})`);
      await tai();
    } catch (e) {
      setLoi(e instanceof LoiApi ? e.thongBao : "Không phục hồi được CSDL từ bản sao lưu");
    } finally {
      setDangChay(false);
    }
  };

  const cotSaoLuu: Cot<TepSaoLuu>[] = [
    { tieuDe: "Tên tệp sao lưu", o: (r) => <span className="font-mono text-xs">{r.tenTep}</span> },
    { tieuDe: "Dung lượng", o: (r) => fmtSize(r.kichThuoc), canPhai: true },
    { tieuDe: "Thời điểm tạo", o: (r) => <span className="tabular-nums">{r.thoiDiem}</span> },
    {
      tieuDe: "Thao tác",
      canPhai: true,
      o: (r) => (
        <div className="flex justify-end gap-2">
          <a
            href={`/api/quan-tri/sao-luu/${encodeURIComponent(r.tenTep)}/tai`}
            download={r.tenTep}
            className="inline-flex items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Tải về
          </a>
          <Button type="button" bien="nguy" disabled={dangChay} className="px-2.5 py-1 text-xs" onClick={() => setTepPhucHoi(r.tenTep)}>
            Phục hồi
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {loi && <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{loi}</div>}
      {thongBao && <div role="status" className="rounded-md border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800">{thongBao}</div>}

      <Card
        tieuDe="Sao lưu cơ sở dữ liệu"
        phai={
          <Button type="button" bien="chinh" disabled={dangChay} onClick={() => void chaySaoLuu()}>
            Tạo bản sao lưu
          </Button>
        }
      >
        <DataTable cot={cotSaoLuu} dong={dsSaoLuu} khoa={(r) => r.tenTep} trong="Chưa có tệp sao lưu nào" />
      </Card>

      <Card
        tieuDe="Quét toàn vẹn dữ liệu và chuỗi nhật ký"
        phai={
          <Button type="button" disabled={dangChay} onClick={() => void chayQuetToanVen()}>
            Quét toàn vẹn ngay
          </Button>
        }
      >
        {!ketQuaQuet ? (
          <p className="text-sm text-slate-600">Bấm "Quét toàn vẹn ngay" để đối chiếu mã toàn vẹn của toàn bộ phiếu chấm, kết quả và chuỗi băm nhật ký thay đổi.</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge mau={ketQuaQuet.hopLe ? "xanh" : "do"}>
                {ketQuaQuet.hopLe ? "Nguyên vẹn 100%" : "Phát hiện sai lệch"}
              </StatusBadge>
              <span className="text-sm text-slate-700">Phiếu chấm kiểm tra: <b>{ketQuaQuet.tongPhieuCham}</b> (lệch: <b>{ketQuaQuet.phieuChamLoi.length}</b>)</span>
              <span className="text-sm text-slate-700">Kết quả kiểm tra: <b>{ketQuaQuet.tongKetQua}</b> (lệch: <b>{ketQuaQuet.ketQuaLoi.length}</b>)</span>
              <span className="text-sm text-slate-700">Chuỗi nhật ký: <b>{ketQuaQuet.chuoiNhatKy.hopLe ? "Hợp lệ" : `${ketQuaQuet.chuoiNhatKy.dongLoi.length} dòng lỗi`}</b></span>
            </div>

            {ketQuaQuet.phieuChamLoi.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-red-800">Phiếu chấm sai lệch toàn vẹn</h3>
                <DataTable
                  cot={[
                    { tieuDe: "Số phiếu", o: (r) => r.soPhieu },
                    { tieuDe: "Đợt", o: (r) => r.soKH },
                    { tieuDe: "Mã HV", o: (r) => r.maHV },
                    { tieuDe: "Trạng thái", o: (r) => r.trangThai },
                    { tieuDe: "Chi tiết", o: (r) => <span className="text-red-700">{r.lyDo}</span> },
                  ]}
                  dong={ketQuaQuet.phieuChamLoi}
                  khoa={(r) => r.soPhieu}
                />
              </div>
            )}

            {ketQuaQuet.ketQuaLoi.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-red-800">Kết quả sai lệch toàn vẹn</h3>
                <DataTable
                  cot={[
                    { tieuDe: "Đợt", o: (r) => r.soKH },
                    { tieuDe: "Mã HV", o: (r) => r.maHV },
                    { tieuDe: "ĐTB", o: (r) => r.diemTB.toFixed(2), canPhai: true },
                    { tieuDe: "Xếp loại", o: (r) => r.maXL },
                    { tieuDe: "Chi tiết", o: (r) => <span className="text-red-700">{r.lyDo}</span> },
                  ]}
                  dong={ketQuaQuet.ketQuaLoi}
                  khoa={(r) => `${r.soKH}-${r.maHV}`}
                />
              </div>
            )}
          </div>
        )}
      </Card>

      <Card
        tieuDe={`Ảnh minh chứng quá hạn lưu trữ (${dsHetHan.length})`}
        phai={
          <Button type="button" bien="nguy" disabled={dangChay || dsHetHan.length === 0} onClick={() => setMoXacNhanDon(true)}>
            Dọn ảnh hết hạn
          </Button>
        }
      >
        <DataTable
          cot={[
            { tieuDe: "Mã minh chứng", o: (r) => r.maMC },
            { tieuDe: "Số phiếu", o: (r) => r.soPhieu },
            { tieuDe: "Thời điểm ghi", o: (r) => r.thoiDiemGhi },
            { tieuDe: "Hạn lưu trữ", o: (r) => r.hanLuuTru },
          ]}
          dong={dsHetHan}
          khoa={(r) => r.maMC}
          trong="Không có ảnh minh chứng nào quá hạn lưu trữ"
        />
      </Card>

      <ConfirmDialog
        mo={moXacNhanDon}
        tieuDe="Dọn ảnh minh chứng quá hạn"
        noiDung={`Xoá ${dsHetHan.length} ảnh minh chứng đã quá hạn lưu trữ? Thao tác này không thể hoàn tác.`}
        nhanXacNhan="Xoá ảnh hết hạn"
        onDong={() => setMoXacNhanDon(false)}
        onXacNhan={() => void chayDonMinhChung()}
      />

      <ConfirmDialog
        mo={!!tepPhucHoi}
        tieuDe="Phục hồi cơ sở dữ liệu"
        noiDung={`Ghi đè cơ sở dữ liệu hiện tại bằng bản sao lưu ${tepPhucHoi ?? ""}? Hệ thống sẽ tự sao lưu bản hiện tại trước khi phục hồi.`}
        nhanXacNhan="Phục hồi ngay"
        onDong={() => setTepPhucHoi(null)}
        onXacNhan={() => void chayPhucHoi()}
      />
    </div>
  );
}
