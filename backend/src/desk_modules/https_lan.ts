/**
 * Hỗ trợ cấu hình HTTPS nội bộ (LAN) cho máy chủ tiểu đoàn (mục 10.3 kế hoạch).
 * - Khi HTTT_HTTPS=1 và tồn tại cặp tệp chứng chỉ/khoá (mặc định backend/certs/server.crt & server.key),
 *   máy chủ sẽ khởi động bằng https.createServer để máy tính bảng cài được PWA và mở được camera.
 * - Mặc định (không bật HTTT_HTTPS=1): trả null để chạy HTTP localhost bình thường.
 */
import fs from "node:fs";
import path from "node:path";

import { BACKEND_DIR } from "../core/config.js";

export type TuyChonHttps = {
  cert: Buffer;
  key: Buffer;
  certPath: string;
  keyPath: string;
};

export function docCauHinhHttpsLan(): TuyChonHttps | null {
  if (process.env.HTTT_HTTPS !== "1") return null;

  const certPath = process.env.HTTT_TLS_CERT ?? path.join(BACKEND_DIR, "certs", "server.crt");
  const keyPath = process.env.HTTT_TLS_KEY ?? path.join(BACKEND_DIR, "certs", "server.key");

  if (!fs.existsSync(certPath) || !fs.existsSync(keyPath)) {
    console.warn(
      `[CẢNH BÁO] HTTT_HTTPS=1 nhưng chưa tìm thấy chứng chỉ tại ${certPath} và ${keyPath}. Chạy scripts/tao_chung_chi_lan.ps1 để tạo chứng chỉ; tạm thời chạy HTTP.`,
    );
    return null;
  }

  return {
    cert: fs.readFileSync(certPath),
    key: fs.readFileSync(keyPath),
    certPath,
    keyPath,
  };
}
