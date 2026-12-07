/** Mọi lỗi API trả cùng dạng { maLoi, thongBao }. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public maLoi: string,
    public thongBao: string,
  ) {
    super(thongBao);
  }
}

export const hetPhien = () => new ApiError(401, "HET_PHIEN", "Phiên đã hết hạn");
export const chuaDangNhap = () => new ApiError(401, "HET_PHIEN", "Chưa đăng nhập");
export const khongCoQuyen = () => new ApiError(403, "KHONG_CO_QUYEN", "Bạn không có quyền thực hiện thao tác này");
export const khongTimThay = (vat = "dữ liệu") => new ApiError(404, "KHONG_TIM_THAY", `Không tìm thấy ${vat}`);
export const duLieuSai = (thongBao: string) => new ApiError(400, "DU_LIEU_SAI", thongBao);
