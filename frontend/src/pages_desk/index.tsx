/**
 * Chế độ Bàn chấm PWA ngoại tuyến (BC-0 Mở bàn, BC-1 Chấm điểm, BC-2 Xác nhận, BC-3 Đồng bộ).
 * - Không có thanh bên. Thanh trên cố định: Mã bàn · Tên giám khảo · đèn trạng thái mạng · số phiếu chờ gửi.
 * - 3 thẻ lớn: Chấm điểm · Xác nhận (n) · Đồng bộ (n chờ) — 2 thẻ sau chỉ hiện với tài khoản Tổ trưởng.
 * - Heartbeat 60 giây gửi POST /api/desk/heartbeat khi trực tuyến.
 * - Có mạng trở lại thì tự gửi lô phiếu đã xác nhận còn chờ (thử lại mỗi 30 giây).
 * - Gọi navigator.storage.persist() để giữ bền vững dữ liệu IndexedDB.
 */
import { useCallback, useEffect, useMemo, useState } from "react";

import Bc0MoBan, { donDuLieuBoCuKhiNangCap, kiemTraHopLeGoi, laGoiBoCu } from "./Bc0MoBan";
import Bc1ChamDiem from "./Bc1ChamDiem";
import Bc2XacNhan from "./Bc2XacNhan";
import Bc3DongBo from "./Bc3DongBo";
import { deskDb, type GoiDanhMucRecord, type PhieuChamRecord } from "./db";
import { yeuCauLuuTruBenVung } from "./imageUtils";
import type { GiamKhaoGoi } from "./types";
import { hmacSha256Hex, noiDungTinHieu } from "./cryptoUtils";
import { tuGuiPhieuCho } from "./dongBo";

type TabBanCham = "cham-diem" | "xac-nhan" | "dong-bo";

export default function DeskApp() {
  const [goi, setGoi] = useState<GoiDanhMucRecord | null>(null);
  const [giamKhao, setGiamKhao] = useState<GiamKhaoGoi | null>(null);
  const [tab, setTab] = useState<TabBanCham>("cham-diem");
  const [online, setOnline] = useState<boolean>(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [ketNoiMayChu, setKetNoiMayChu] = useState<boolean | null>(null);
  const [trangThaiServer, setTrangThaiServer] = useState<string | null>(null);
  const [phieuList, setPhieuList] = useState<PhieuChamRecord[]>([]);
  const [dangKhoiTao, setDangKhoiTao] = useState(true);

  const taiPhieu = useCallback(async (soKH?: string) => {
    const list = soKH
      ? await deskDb.PHIEUCHAM.where("SoKH").equals(soKH).toArray()
      : await deskDb.PHIEUCHAM.toArray();
    setPhieuList(list);
  }, []);

  const [canhBaoNangCapGoi, setCanhBaoNangCapGoi] = useState<string | null>(null);

  useEffect(() => {
    void yeuCauLuuTruBenVung();
    if (typeof indexedDB === "undefined") {
      setDangKhoiTao(false);
      return;
    }
    const khoiTao = async () => {
      const g = await deskDb.GOI_DANHMUC.orderBy("napLuc").reverse().first();
      if (!g) return;

      let goiDung: GoiDanhMucRecord | null = g;
      if (laGoiBoCu(g)) {
        let daNangCap = false;
        if (typeof navigator === "undefined" || navigator.onLine) {
          try {
            const res = await fetch(`/api/desk/package/${encodeURIComponent(g.maBan)}`, {
              credentials: "same-origin",
            });
            if (res.ok) {
              const raw = (await res.json()) as unknown;
              const goiMoi = await kiemTraHopLeGoi(raw);
              if (!laGoiBoCu(goiMoi)) {
                goiDung = { ...goiMoi, napLuc: new Date().toISOString() };
                await deskDb.GOI_DANHMUC.put(goiDung);
                await donDuLieuBoCuKhiNangCap();
                daNangCap = true;
              }
            }
          } catch {
            /* bỏ qua nếu ngoại tuyến hoặc chưa đăng nhập troly */
          }
        }
        if (!daNangCap) {
          const phieuCon = await deskDb.PHIEUCHAM.filter(
            (p) => (p.TrangThai === "Đã xác nhận" || p.TrangThai === "Vắng có lý do") && p.DaDongBo === 0,
          ).count();
          if (phieuCon === 0) {
            await deskDb.GOI_DANHMUC.clear();
            await donDuLieuBoCuKhiNangCap();
            goiDung = null;
            setCanhBaoNangCapGoi(
              "Hệ thống đã cập nhật bộ 10 đề thi mới (ĐỀ 01–ĐỀ 10). Vui lòng nạp lại gói từ máy chủ (hoặc chọn tệp goi_BANxx.json mới) trước khi vào bàn chấm.",
            );
          } else {
            setCanhBaoNangCapGoi(
              "Đang dùng gói đề cũ trong bộ nhớ trình duyệt. Hãy đồng bộ hết phiếu chờ rồi về BC-0 nạp lại gói 10 đề mới.",
            );
          }
        }
      }

      if (goiDung) {
        setGoi(goiDung);
        await taiPhieu(goiDung.soKH);
      }
    };
    khoiTao()
      .catch(() => undefined)
      .finally(() => setDangKhoiTao(false));
  }, [taiPhieu]);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => {
      setOnline(false);
      setKetNoiMayChu(false);
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const soChoXacNhan = useMemo(
    () => phieuList.filter((p) => p.TrangThai === "Chưa xác nhận").length,
    [phieuList],
  );
  const soChoDongBo = useMemo(
    () =>
      phieuList.filter(
        (p) => (p.TrangThai === "Đã xác nhận" || p.TrangThai === "Vắng có lý do") && p.DaDongBo === 0,
      ).length,
    [phieuList],
  );

  // Tự gửi lô khi có mạng trở lại (và thử lại mỗi 30 giây khi còn phiếu đã xác nhận chờ gửi).
  const [thongBaoTuGui, setThongBaoTuGui] = useState<string | null>(null);
  useEffect(() => {
    if (!goi || !online || soChoDongBo === 0) return;
    let huy = false;
    const thuGui = async () => {
      try {
        const kq = await tuGuiPhieuCho(goi);
        if (kq && !huy) {
          setThongBaoTuGui(
            `Đã tự gửi lô khi có mạng: nhận ${kq.nhan?.length ?? 0}, xung đột ${kq.xungDot?.length ?? 0}, từ chối ${kq.tuChoi?.length ?? 0}.`,
          );
        }
      } catch {
        /* Giữ hàng đợi, lần sau thử lại. */
      } finally {
        if (!huy) await taiPhieu(goi.soKH);
      }
    };
    void thuGui();
    const timer = window.setInterval(() => void thuGui(), 30_000);
    return () => {
      huy = true;
      window.clearInterval(timer);
    };
  }, [goi, online, soChoDongBo, taiPhieu]);

  useEffect(() => {
    if (!thongBaoTuGui) return;
    const t = window.setTimeout(() => setThongBaoTuGui(null), 8000);
    return () => window.clearTimeout(t);
  }, [thongBaoTuGui]);

  // Đồng bộ trạng thái bàn chấm với máy chủ (30 giây/lần khi đã mở gói + gửi ngay khi đổi số phiếu chờ hoặc đóng tab).
  useEffect(() => {
    if (!goi) return;
    if (!online) {
      setKetNoiMayChu(false);
      return;
    }
    let huy = false;
    const khoaKy = goi.khoaKy;

    const guiHeartbeat = async (trangThaiGui: "Trực tuyến" | "Mất kết nối" = "Trực tuyến") => {
      if (!khoaKy) {
        try {
          const ping = await fetch("/api/suc-khoe", { credentials: "same-origin" });
          if (!huy) setKetNoiMayChu(ping.ok);
        } catch {
          if (!huy) setKetNoiMayChu(false);
        }
        return;
      }
      const b = {
        maBan: goi.maBan,
        trangThai: trangThaiGui,
        soLuotChoDongBo: soChoDongBo,
        thoiDiem: new Date().toISOString(),
      };
      const chuKy = await hmacSha256Hex(khoaKy, noiDungTinHieu(b));
      const res = await fetch("/api/desk/heartbeat", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...b, chuKy }),
      });
      if (!huy) {
        if (res.ok) {
          setKetNoiMayChu(true);
          const body = (await res.json().catch(() => ({}))) as { trangThai?: string };
          if (typeof body.trangThai === "string") setTrangThaiServer(body.trangThai);
        } else {
          setKetNoiMayChu(false);
        }
      }
    };

    const onPageHide = () => {
      if (!khoaKy || !navigator.onLine) return;
      const b = {
        maBan: goi.maBan,
        trangThai: "Mất kết nối",
        soLuotChoDongBo: soChoDongBo,
        thoiDiem: new Date().toISOString(),
      };
      void hmacSha256Hex(khoaKy, noiDungTinHieu(b)).then((chuKy) =>
        fetch("/api/desk/heartbeat", {
          method: "POST",
          credentials: "same-origin",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...b, chuKy }),
        }).catch(() => undefined),
      );
    };

    void guiHeartbeat("Trực tuyến").catch(() => {
      if (!huy) setKetNoiMayChu(false);
    });
    const timer = window.setInterval(() => {
      void guiHeartbeat("Trực tuyến").catch(() => {
        if (!huy) setKetNoiMayChu(false);
      });
    }, 30_000);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      huy = true;
      window.clearInterval(timer);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [goi, online, soChoDongBo]);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-950">
      {/* Thanh trên cố định — nhận diện Học viện KTQS, độ tương phản cao ngoài trời */}
      <header className="sticky top-0 z-30 border-b-2 border-[#D4A017] bg-[#072B1C] px-4 py-3 text-white shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-base font-bold">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white p-0.5 ring-2 ring-[#EAB308]">
              <img src="/logo-mta.png" alt="Logo Học viện KTQS" className="h-full w-full rounded-full object-contain" />
            </div>
            <span className="rounded-md bg-[#0E6A40] px-3 py-1 text-white ring-1 ring-emerald-400/40">
              {goi ? `${goi.maBan} · ${goi.soKH}` : "Chế độ Bàn chấm"}
            </span>
            {giamKhao && (
              <span className="text-white">
                {giamKhao.hoTen} ({giamKhao.laToTruong ? "Tổ trưởng" : "Giám khảo"})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-base font-semibold">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${
                !online
                  ? "bg-slate-200 text-slate-900"
                  : ketNoiMayChu === false
                    ? "bg-red-100 text-red-900"
                    : "bg-emerald-100 text-emerald-950"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  !online ? "bg-slate-600" : ketNoiMayChu === false ? "bg-red-600" : "bg-emerald-600"
                }`}
              />
              {!online ? "Ngoại tuyến" : ketNoiMayChu === false ? "Mất kết nối máy chủ" : "Trực tuyến"}
            </span>
            {goi && (trangThaiServer === "Ngoại tuyến" || trangThaiServer === "Hỏng") && (
              <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-bold text-red-900">
                Máy chủ đánh dấu bàn: {trangThaiServer}
              </span>
            )}
            {goi && (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-950">
                Chờ gửi: {soChoDongBo}
              </span>
            )}
            {giamKhao && (
              <button
                type="button"
                onClick={() => {
                  setGiamKhao(null);
                  setTab("cham-diem");
                }}
                className="min-h-[40px] rounded-lg border-2 border-emerald-200/80 bg-white px-3 text-sm font-bold text-slate-950 hover:bg-emerald-50"
              >
                Đổi giám khảo
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Nội dung chính */}
      {dangKhoiTao ? (
        <div className="flex min-h-[60vh] items-center justify-center text-lg font-semibold text-slate-900">
          Đang tải dữ liệu bàn chấm...
        </div>
      ) : !goi || !giamKhao ? (
        <div className="space-y-4">
          {canhBaoNangCapGoi && (
            <div role="status" className="mx-auto mt-4 max-w-2xl rounded-lg border-2 border-amber-600 bg-amber-50 px-4 py-3 text-base font-semibold text-amber-950">
              {canhBaoNangCapGoi}
            </div>
          )}
          <Bc0MoBan
            goiHienTai={goi}
            onNapGoi={(g) => {
              setCanhBaoNangCapGoi(null);
              setGoi(g);
              void taiPhieu(g.soKH);
            }}
            onDangNhapThanhCong={(gk) => {
              setGiamKhao(gk);
              setTab("cham-diem");
            }}
          />
        </div>
      ) : (
        <main className="mx-auto max-w-7xl space-y-4 p-4">
          {thongBaoTuGui && (
            <div role="status" className="rounded-lg border-2 border-green-700 bg-green-50 px-4 py-3 text-base font-semibold text-green-900">
              {thongBaoTuGui}
            </div>
          )}
          {/* 3 thẻ lớn điều hướng (Xác nhận & Đồng bộ chỉ hiện với Tổ trưởng) */}
          <nav aria-label="Chức năng bàn chấm" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setTab("cham-diem")}
              className={`min-h-[56px] rounded-xl border-2 px-5 text-lg font-bold transition-colors ${
                tab === "cham-diem"
                  ? "border-[#072B1C] bg-[#0B5D38] text-white shadow-sm"
                  : "border-slate-400 bg-white text-slate-950 hover:bg-emerald-50"
              }`}
            >
              Chấm điểm
            </button>

            {giamKhao.laToTruong && (
              <>
                <button
                  type="button"
                  onClick={() => setTab("xac-nhan")}
                  className={`min-h-[56px] rounded-xl border-2 px-5 text-lg font-bold transition-colors ${
                    tab === "xac-nhan"
                      ? "border-[#072B1C] bg-[#0B5D38] text-white shadow-sm"
                      : "border-slate-400 bg-white text-slate-950 hover:bg-emerald-50"
                  }`}
                >
                  Xác nhận ({soChoXacNhan})
                </button>
                <button
                  type="button"
                  onClick={() => setTab("dong-bo")}
                  className={`min-h-[56px] rounded-xl border-2 px-5 text-lg font-bold transition-colors ${
                    tab === "dong-bo"
                      ? "border-[#072B1C] bg-[#0B5D38] text-white shadow-sm"
                      : "border-slate-400 bg-white text-slate-950 hover:bg-emerald-50"
                  }`}
                >
                  Đồng bộ ({soChoDongBo} chờ)
                </button>
              </>
            )}
          </nav>

          {tab === "cham-diem" && (
            <Bc1ChamDiem
              goi={goi}
              giamKhao={giamKhao}
              phieuList={phieuList}
              onCapNhat={() => taiPhieu(goi.soKH)}
            />
          )}
          {tab === "xac-nhan" && giamKhao.laToTruong && (
            <Bc2XacNhan
              goi={goi}
              toTruong={giamKhao}
              phieuList={phieuList}
              onCapNhat={() => taiPhieu(goi.soKH)}
            />
          )}
          {tab === "dong-bo" && giamKhao.laToTruong && (
            <Bc3DongBo
              goi={goi}
              online={online}
              phieuList={phieuList}
              onCapNhat={() => taiPhieu(goi.soKH)}
            />
          )}
        </main>
      )}
    </div>
  );
}
