/**
 * Đóng gói và gửi lô phiếu đã xác nhận về máy chủ (dùng chung cho BC-3 và việc tự gửi khi có mạng lại).
 * - Gửi phiếu "Đã xác nhận" và lượt "Vắng có lý do" có DaDongBo = 0 của đúng đợt trong gói danh mục.
 * - Phiếu lần 1 phải đủ 7 động tác; phiếu chấm lại (phúc tra, lần 2) có từ 1 đến 7 động tác.
 * - Lô có maBam SHA-256 và chữ ký HMAC bằng khoá của bàn (migration 018).
 * - Một khoá dùng chung trong trang để không gửi trùng hai lô cùng lúc.
 */
import { canonicalJson, hmacSha256Hex, sha256Hex } from "./cryptoUtils";
import { deskDb, type GoiDanhMucRecord, type PhieuChamRecord } from "./db";
import type { KetQuaDongBo, LoDongBo, PhieuLo, VangCoLyDoLo } from "./types";

export const laPhieuChoGui = (p: PhieuChamRecord, soKH: string) =>
  p.SoKH === soKH && p.TrangThai === "Đã xác nhận" && p.DaDongBo === 0;
export const laVangChoGui = (p: PhieuChamRecord, soKH: string) =>
  p.SoKH === soKH && p.TrangThai === "Vắng có lý do" && p.DaDongBo === 0 && !!p.LyDoVang?.trim();
export const laChoGui = (p: PhieuChamRecord, soKH: string) => laPhieuChoGui(p, soKH) || laVangChoGui(p, soKH);

export async function dongGoiLo(goi: GoiDanhMucRecord, phieuChoGui: PhieuChamRecord[]): Promise<LoDongBo | null> {
  if (phieuChoGui.length === 0) return null;
  const phieuLo: PhieuLo[] = [];
  const dtMap = new Map(goi.dongTac.map((d) => [d.maDT, d]));
  const coNhieuDe = new Set(goi.dongTac.map((d) => d.maDe).filter(Boolean)).size > 1;
  for (const p of phieuChoGui.filter((x) => laPhieuChoGui(x, goi.soKH))) {
    const [cts, mc] = await Promise.all([
      deskDb.CT_PHIEUCHAM.where("SoPhieu").equals(p.SoPhieu).toArray(),
      deskDb.MINHCHUNG.where("SoPhieu").equals(p.SoPhieu).first(),
    ]);
    const maDe = p.MaDe || (cts[0] ? dtMap.get(cts[0].MaDT)?.maDe : undefined);
    const soMucBatBuoc =
      coNhieuDe && maDe
        ? goi.dongTac.filter((d) => d.maDe === maDe).length || 7
        : goi.dongTac.length || 7;
    const duSoDT = p.LanKT === 1 ? cts.length === soMucBatBuoc : cts.length >= 1 && cts.length <= soMucBatBuoc;
    if (!duSoDT || !mc || !p.MaCBXacNhan || !p.ThoiDiemXacNhan || !p.MaKiemTra) continue;
    phieuLo.push({
      soPhieu: p.SoPhieu,
      maHV: p.MaHV,
      lanKT: p.LanKT,
      maCB: p.MaCB,
      ...(maDe ? { maDe } : {}),
      maCBXacNhan: p.MaCBXacNhan,
      thoiDiemXacNhan: p.ThoiDiemXacNhan,
      maKiemTra: p.MaKiemTra,
      chiTiet: cts.map((c) => ({ maDT: c.MaDT, diem: c.Diem, maLoi: c.MaLoi })),
      minhChung: { tenTep: mc.TenTep, maBamTep: mc.MaBamTep, duLieuBase64: mc.Base64 },
    });
  }
  const vangCoLyDo: VangCoLyDoLo[] = phieuChoGui
    .filter((x) => laVangChoGui(x, goi.soKH))
    .map((p) => ({ soPhieu: p.SoPhieu, maHV: p.MaHV, maCB: p.MaCB, lyDoVang: p.LyDoVang!.trim(), thoiDiem: p.CapNhatLuc }));
  if (phieuLo.length === 0 && vangCoLyDo.length === 0) return null;

  const payload = {
    maLo: `LO-${goi.maBan}-${Date.now()}`,
    maBan: goi.maBan,
    soKH: goi.soKH,
    guiLuc: new Date().toISOString(),
    phieu: phieuLo,
    ...(vangCoLyDo.length > 0 ? { vangCoLyDo } : {}),
  };
  const maBam = await sha256Hex(canonicalJson(payload));
  const chuKy = goi.khoaKy ? await hmacSha256Hex(goi.khoaKy, maBam) : undefined;
  return { ...payload, maBam, chuKy };
}

const soPhieuCuaLo = (lo: LoDongBo) => [...lo.phieu.map((p) => p.soPhieu), ...(lo.vangCoLyDo ?? []).map((v) => v.soPhieu)];

let dangGuiLo = false;

/** Gửi lô lên máy chủ, cập nhật IndexedDB và nhật ký lô. Ném lỗi (đã ghi nhật ký "Lỗi") nếu không gửi được. */
export async function guiLo(lo: LoDongBo): Promise<KetQuaDongBo> {
  if (dangGuiLo) throw new Error("Đang gửi một lô khác, vui lòng chờ trong giây lát.");
  dangGuiLo = true;
  try {
    let data: KetQuaDongBo & { thongBao?: string };
    try {
      const res = await fetch("/api/sync/batch", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lo),
      });
      data = (await res.json().catch(() => ({}))) as KetQuaDongBo & { thongBao?: string };
      if (!res.ok) throw new Error(data.thongBao || `Máy chủ từ chối lô (HTTP ${res.status})`);
    } catch (err) {
      const msg =
        err instanceof TypeError || !(err instanceof Error)
          ? "Mất kết nối máy chủ — phiếu vẫn giữ trong hàng đợi."
          : err.message;
      await deskDb.HANGDOI_DONGBO.put({
        MaLo: lo.maLo,
        MaBan: lo.maBan,
        SoKH: lo.soKH,
        GuiLuc: lo.guiLuc,
        TrangThai: "Lỗi",
        SoPhieuList: soPhieuCuaLo(lo),
        Loi: msg,
      });
      throw new Error(msg);
    }

    await deskDb.transaction("rw", deskDb.PHIEUCHAM, deskDb.HANGDOI_DONGBO, async () => {
      for (const sp of data.nhan ?? []) await deskDb.PHIEUCHAM.update(sp, { DaDongBo: 1 });
      for (const sp of data.vangDaCapNhat ?? []) await deskDb.PHIEUCHAM.update(sp, { DaDongBo: 1 });
      for (const sp of data.xungDot ?? []) await deskDb.PHIEUCHAM.update(sp, { TrangThai: "Xung đột", DaDongBo: 1 });
      await deskDb.HANGDOI_DONGBO.put({
        MaLo: lo.maLo,
        MaBan: lo.maBan,
        SoKH: lo.soKH,
        GuiLuc: lo.guiLuc,
        TrangThai: "Đã gửi",
        SoPhieuList: soPhieuCuaLo(lo),
        KetQua: {
          nhan: data.nhan ?? [],
          xungDot: data.xungDot ?? [],
          tuChoi: data.tuChoi ?? [],
          vangDaCapNhat: data.vangDaCapNhat ?? [],
        },
      });
    });
    return data;
  } finally {
    dangGuiLo = false;
  }
}

/** Tự gửi các phiếu chờ của gói hiện tại (khi có mạng lại hoặc theo chu kỳ). Trả về kết quả, hoặc null nếu không có gì để gửi. */
export async function tuGuiPhieuCho(goi: GoiDanhMucRecord): Promise<KetQuaDongBo | null> {
  if (dangGuiLo) return null;
  const cho = (await deskDb.PHIEUCHAM.where("SoKH").equals(goi.soKH).toArray()).filter((p) => laChoGui(p, goi.soKH));
  const lo = await dongGoiLo(goi, cho);
  if (!lo) return null;
  return guiLo(lo);
}
