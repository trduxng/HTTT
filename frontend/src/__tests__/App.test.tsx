import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import App from "../App";
import DanhSach from "../pages_server/danh-sach";
import DotKiemTra from "../pages_server/dot-kiem-tra";
import { AuthProvider } from "../shared/auth";

describe("Chọn chế độ", () => {
  it("đường dẫn /ban-cham mở chế độ Bàn chấm", () => {
    render(
      <MemoryRouter initialEntries={["/ban-cham"]}>
        <App />
      </MemoryRouter>,
    );
    expect(screen.getByText("Chế độ Bàn chấm")).toBeTruthy();
  });

  it("MC-1 Đợt kiểm tra chỉ tải danh sách và chi tiết 1 lần khi mở trang (không lặp)", async () => {
    const fetchSpy = vi.fn(async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes("/api/auth/me")) {
        return new Response(
          JSON.stringify({
            maND: "ND0001",
            tenDangNhap: "troly",
            hoTen: "Nguyễn Văn Hùng",
            maVT: "VT03",
            tenVT: "Phòng Đào tạo",
            hoSo: "TroLy",
            maDVPhamVi: null,
            tenDVPhamVi: null,
            maHV: null,
            maCB: "CB001",
            quyen: ["KEHOACH.XEM", "KEHOACH.SUA"],
            menu: [],
            trangMacDinh: "/tong-quan",
            hetHanLuc: new Date(Date.now() + 3600_000).toISOString(),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (s.includes("/api/ke-hoach/KH2601")) {
        return new Response(
          JSON.stringify({
            soKH: "KH2601",
            ngayLap: "2026-11-20",
            namHoc: "2026-2027",
            dotKT: 1,
            tuNgay: "2026-12-07",
            denNgay: "2026-12-08",
            hanPhucTra: "2026-12-15",
            tenCBLap: "Nguyễn Văn Hùng",
            phanCongBan: [],
            phamVi: "thu-nghiem",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          danhSach: [
            {
              soKH: "KH2601",
              ngayLap: "2026-11-20",
              namHoc: "2026-2027",
              dotKT: 1,
              tuNgay: "2026-12-07",
              denNgay: "2026-12-08",
              hanPhucTra: "2026-12-15",
              tenCBLap: "Nguyễn Văn Hùng",
            },
          ],
          dsBai: [{ maBai: "BAI01", tenBai: "Bãi 1", diaDiem: "Sân A", soBanChuKhao: 2 }],
          dsGiamKhao: [],
          dsToTruong: [],
          phamVi: "thu-nghiem",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchSpy);

    try {
      render(
        <MemoryRouter>
          <AuthProvider>
            <DotKiemTra />
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => expect(screen.getByText("Thông tin đợt KH2601")).toBeTruthy());
      await new Promise((r) => setTimeout(r, 80));
      const listCalls = fetchSpy.mock.calls.filter(([u]) => String(u).endsWith("/api/ke-hoach"));
      const detailCalls = fetchSpy.mock.calls.filter(([u]) => String(u).includes("/api/ke-hoach/KH2601"));
      expect(listCalls).toHaveLength(1);
      expect(detailCalls).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("MC-2 Danh sách dự kiểm tra chỉ tải đợt, tổng hợp và chi tiết 1 lần (không lặp)", async () => {
    const fetchSpy = vi.fn(async (url: string | URL | Request) => {
      const s = String(url);
      if (s.includes("/api/auth/me")) {
        return new Response(
          JSON.stringify({
            maND: "ND0001",
            tenDangNhap: "troly",
            hoTen: "Nguyễn Văn Hùng",
            maVT: "VT03",
            tenVT: "Phòng Đào tạo",
            hoSo: "TroLy",
            maDVPhamVi: null,
            tenDVPhamVi: null,
            maHV: null,
            maCB: "CB001",
            quyen: ["DANHSACH.XEM", "DANHSACH.CHOT"],
            menu: [],
            trangMacDinh: "/tong-quan",
            hetHanLuc: new Date(Date.now() + 3600_000).toISOString(),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (s.includes("/api/danh-sach/dot")) {
        return new Response(
          JSON.stringify({
            dot: [{ soKH: "KH2602", namHoc: "2026-2027", dotKT: 2, tuNgay: "2026-12-21", denNgay: "2026-12-22" }],
            banCham: [{ maBan: "BAN01", maBai: "BAI01", tenBai: "Bãi 1", diaDiem: "Sân A", trangThai: "Trực tuyến" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (s.includes("/api/danh-sach/c1")) {
        return new Response(
          JSON.stringify({
            soKH: "KH2602",
            maDV: "c1",
            tenDV: "Đại đội 1",
            soDS: "DS2602-c1",
            trangThai: "Đã chốt",
            ghiChuTraLai: null,
            quanSoThucTe: 73,
            hocVien: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          soKH: "KH2602",
          keHoach: { soKH: "KH2602", namHoc: "2026-2027", dotKT: 2, tuNgay: "2026-12-21", denNgay: "2026-12-22" },
          daiDoi: [
            {
              maDV: "c1",
              tenDV: "Đại đội 1",
              soDS: "DS2602-c1",
              ngayLap: "2026-12-16",
              quanSoThucTe: 73,
              quanSoKhaiBao: 73,
              soDongChiTiet: 73,
              soDuKiemTra: 73,
              soKiemTraBu: 0,
              trangThai: "Đã chốt",
              ghiChuTraLai: null,
            },
          ],
          daChotTatCa: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });
    vi.stubGlobal("fetch", fetchSpy);

    try {
      render(
        <MemoryRouter>
          <AuthProvider>
            <DanhSach />
          </AuthProvider>
        </MemoryRouter>,
      );

      await waitFor(() => expect(screen.getByText(/Danh sách Đại đội 1/)).toBeTruthy());
      await new Promise((r) => setTimeout(r, 80));
      expect(fetchSpy.mock.calls.filter(([u]) => String(u).includes("/api/danh-sach/dot"))).toHaveLength(1);
      expect(fetchSpy.mock.calls.filter(([u]) => String(u).endsWith("/api/danh-sach?soKH=KH2602"))).toHaveLength(1);
      expect(fetchSpy.mock.calls.filter(([u]) => String(u).includes("/api/danh-sach/c1"))).toHaveLength(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
