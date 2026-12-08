/**
 * Xử lý ảnh phiếu chấm giấy tại bàn chấm (mục 10.3 kế hoạch):
 * - Nén ảnh về cạnh dài tối đa ~1600px, JPEG chất lượng 0.8 (~200-350KB) trước khi lưu IndexedDB.
 * - Tính băm SHA-256 trên đúng mảng byte JPEG bằng Web Crypto.
 * - Gọi navigator.storage.persist() để trình duyệt không tự xoá dữ liệu IndexedDB.
 */
import { sha256Hex } from "./cryptoUtils";

const CANH_TOI_DA = 1600;
const CHAT_LUONG_JPEG = 0.8;

export type AnhDaNen = {
  tenTep: string;
  dataUrl: string;
  base64: string;
  maBamTep: string;
  kichThuoc: number;
};

export async function yeuCauLuuTruBenVung(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === "function") {
      return await navigator.storage.persist();
    }
  } catch {
    // Bỏ qua nếu trình duyệt không hỗ trợ
  }
  return false;
}

function docFileThanhDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Không đọc được tệp ảnh"));
    reader.readAsDataURL(blob);
  });
}

function taiAnh(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Không giải mã được định dạng ảnh"));
    img.src = src;
  });
}

function canvasThanhBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error("Không nén được ảnh JPEG"));
      },
      "image/jpeg",
      CHAT_LUONG_JPEG,
    );
  });
}

export async function nenAnhVaBam(file: File | Blob, tenGoc = "phieu-cham.jpg"): Promise<AnhDaNen> {
  const srcUrl = await docFileThanhDataUrl(file);
  const img = await taiAnh(srcUrl);

  let w = img.naturalWidth || img.width;
  let h = img.naturalHeight || img.height;
  if (w > CANH_TOI_DA || h > CANH_TOI_DA) {
    if (w >= h) {
      h = Math.round((h * CANH_TOI_DA) / w);
      w = CANH_TOI_DA;
    } else {
      w = Math.round((w * CANH_TOI_DA) / h);
      h = CANH_TOI_DA;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, w);
  canvas.height = Math.max(1, h);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ Canvas 2D");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const jpegBlob = await canvasThanhBlob(canvas);
  const buf = await jpegBlob.arrayBuffer();
  const maBamTep = await sha256Hex(buf);
  const dataUrl = await docFileThanhDataUrl(jpegBlob);
  const base64 = dataUrl.includes(",") ? dataUrl.split(",").pop()! : dataUrl;

  const baseName = tenGoc.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "_") || "phieu";
  return {
    tenTep: `${baseName}.jpg`,
    dataUrl,
    base64,
    maBamTep,
    kichThuoc: buf.byteLength,
  };
}
