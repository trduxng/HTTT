import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import App from "../App";
import Bc1ChamDiem from "../pages_desk/Bc1ChamDiem";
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

  it("BC-1 Bàn chấm giữ nguyên các động tác đã chấm dở khi thiếu điểm, sync nền hoặc chuyển học viên", async () => {
    localStorage.clear();
    const goi = {
      phienBan: "1.0" as const,
      soKH: "KH2601",
      maBan: "BAN01",
      maBai: "BAI01",
      giamKhao: [{ maCB: "CB101", hoTen: "GK 1", matKhauBam: "x", muoi: "y", laToTruong: false }],
      dongTac: Array.from({ length: 7 }, (_, i) => ({
        maDT: `DT0${i + 1}`,
        tenDT: `Động tác ${i + 1}`,
        khauLenh: `KL ${i + 1}`,
        diemToiDa: 10,
        thuTu: i + 1,
      })),
      loi: [],
      hocVien: [
        { maHV: "HV0001", hoTenChe: "Nguyễn Văn A", maDV: "c1-1" },
        { maHV: "HV0002", hoTenChe: "Trần Văn B", maDV: "c1-1" },
      ],
      taoLuc: "2026-12-09T00:00:00Z",
      khoaKy: "0".repeat(64),
      maBam: "a".repeat(64),
      napLuc: "2026-12-09T00:00:00Z",
    };
    const gk = goi.giamKhao[0]!;
    const onCapNhat = async () => undefined;

    const { rerender } = render(
      <Bc1ChamDiem goi={goi} giamKhao={gk} phieuList={[]} onCapNhat={onCapNhat} />,
    );

    // Nút điểm sắp xếp tăng dần từ 0 -> 10
    const nut0 = screen.getAllByRole("button", { name: "0" })[0]!;
    const nut10 = screen.getAllByRole("button", { name: "10" })[0]!;
    expect(nut0.compareDocumentPosition(nut10) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // Chấm 6/7 động tác cho HV0001
    for (let i = 1; i <= 6; i++) {
      const inp = screen.getByLabelText(`Điểm lẻ Động tác ${i}`) as HTMLInputElement;
      fireEvent.change(inp, { target: { value: "8" } });
    }

    // Bấm Lưu phiếu khi còn thiếu ĐT7 -> báo lỗi thiếu nhưng không mất điểm 6 động tác đã chấm
    fireEvent.click(screen.getByRole("button", { name: "Lưu phiếu" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Động tác 7"));
    expect((screen.getByLabelText("Điểm lẻ Động tác 1") as HTMLInputElement).value).toBe("8");

    // Mô phỏng đồng bộ nền 30s tạo mảng phieuList tham chiếu mới
    rerender(<Bc1ChamDiem goi={goi} giamKhao={gk} phieuList={[]} onCapNhat={onCapNhat} />);
    expect((screen.getByLabelText("Điểm lẻ Động tác 6") as HTMLInputElement).value).toBe("8");

    // Chuyển sang HV0002 rồi quay lại HV0001 -> 6 động tác đã chấm vẫn nguyên vẹn
    fireEvent.click(screen.getByRole("button", { name: /HV0002/ }));
    await waitFor(() => expect((screen.getByLabelText("Điểm lẻ Động tác 1") as HTMLInputElement).value).toBe(""));
    fireEvent.click(screen.getByRole("button", { name: /HV0001/ }));
    await waitFor(() => expect((screen.getByLabelText("Điểm lẻ Động tác 1") as HTMLInputElement).value).toBe("8"));
    expect((screen.getByLabelText("Điểm lẻ Động tác 6") as HTMLInputElement).value).toBe("8");
    expect((screen.getByLabelText("Điểm lẻ Động tác 7") as HTMLInputElement).value).toBe("");

    // Nhập nốt ĐT7 -> không còn báo thiếu, sẵn sàng lưu
    fireEvent.change(screen.getByLabelText("Điểm lẻ Động tác 7"), { target: { value: "9" } });
    expect(screen.getByText(/Đã nhập đủ 7 động tác/)).toBeTruthy();
    expect(screen.queryByText(/Còn thiếu:/)).toBeNull();
  });
});
