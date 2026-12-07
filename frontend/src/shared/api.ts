/**
 * Gọi API máy chủ. Cookie phiên httpOnly nên web không giữ token.
 * - 401/423: báo AuthProvider để về trang đăng nhập (giữ đường dẫn đang mở).
 * - 403: báo AuthProvider để chuyển về trang mặc định, không hiện trang 403.
 * - Mỗi phản hồi có X-Het-Han-Luc: cập nhật hạn phiên để hiện dải cảnh báo.
 */
export class LoiApi extends Error {
  constructor(
    public status: number,
    public maLoi: string,
    public thongBao: string,
  ) {
    super(thongBao);
  }
}

type Nghe = {
  hetPhien?: (thongBao: string) => void;
  khongCoQuyen?: () => void;
  hanPhien?: (het: number) => void;
};
const nghe: Nghe = {};
export function dangKyNghe(n: Nghe): void {
  Object.assign(nghe, n);
}

export async function api<T>(duongDan: string, opts: { method?: string; body?: unknown; boQuaChuyenHuong?: boolean } = {}): Promise<T> {
  const res = await fetch(`/api${duongDan}`, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    credentials: "same-origin",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const het = res.headers.get("X-Het-Han-Luc");
  if (het) nghe.hanPhien?.(new Date(het).getTime());
  const data = (await res.json().catch(() => ({}))) as { maLoi?: string; thongBao?: string };
  if (!res.ok) {
    const loi = new LoiApi(res.status, data.maLoi ?? "LOI", data.thongBao ?? `Lỗi ${res.status}`);
    if (!opts.boQuaChuyenHuong) {
      if (res.status === 401 || res.status === 423) nghe.hetPhien?.(loi.thongBao);
      else if (res.status === 403) nghe.khongCoQuyen?.();
    }
    throw loi;
  }
  return data as T;
}
