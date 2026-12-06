# NGỮ CẢNH HỆ THỐNG — CẤP TIỂU ĐOÀN (NHÓM 24 - BÁO CÁO V8)

## 1. Tech Stack & Quy mô
- **Quy mô:** 1 Tiểu đoàn (~450 học viên, 3 Đại đội: `c1`, `c2`, `c3`, chia thành các lớp), 4 bàn chấm tại sân tập (`BANCHAM`), 1 máy chủ nội bộ Tiểu đoàn (lưu trữ 1 TB).
- **Stack:** Python 3.10+ (FastAPI + Uvicorn) + SQLite 3 (`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;`) cho cả máy chủ và bàn chấm offline + HTML/CSS/JS thuần (tài nguyên offline trong `frontend/static/`).
- **Trạng thái AI:** Hai mô đun AI (Thị giác máy tính & Nhận dạng khẩu lệnh) ở trạng thái **Đang xây dựng** — chỉ thiết kế kiến trúc tách lớp đầu vào và nút/hook giao diện ghi chú `"Đang xây dựng"`.

## 2. Danh sách 41 bảng CSDL Trung tâm (Khớp 100% Báo cáo v8)

> **Lưu ý dấu vết giao dịch (Bảng 33):** Cả 16 bảng giao dịch từ bảng 10 (`KEHOACH`) đến bảng 25 (`CT_PHIEUNHANXET`) đều có 4 cột `NguoiTao`, `ThoiDiemTao`, `NguoiSua`, `ThoiDiemSua` (giá trị mặc định `NULL`, không bắt buộc khi insert nhanh nhưng luôn sẵn sàng ghi vết).

### A. 25 bảng nghiệp vụ
1. `DM_NGANH(MaNganh, TenNganh, MaLinhVuc)`
2. `DM_CAPBAC(MaCapBac, TenCapBac, NhomCapBac)`
3. `DONVI(MaDV, TenDV, CapDV, MaDVCapTren)` — `CapDV ∈ {'Tiểu đoàn', 'Đại đội', 'Lớp'}`
4. `HOCVIEN(MaHV, HoDem, Ten, NgaySinhMaHoa, MaGiaDanh, GioiTinh, MaCapBac, MaNganh, MaDV, KhoaHoc)`
5. `CANBO(MaCB, HoDem, Ten, MaCapBac, ChucVu, MaDV)`
6. `BAIKIEMTRA(MaBai, TenBai, DiaDiem, SoBanChuKhao)`
7. `DONGTAC(MaDT, TenDT, KhauLenh, YeuCauKyThuat, DiemToiDa, ThuTu)` — `1 ≤ ThuTu ≤ 7`
8. `LOIDONGTAC(MaLoi, MaDT, TenLoi, MoTa)`
9. `XEPLOAI(MaXL, TenXL, DiemTu, DiemDen)` — `Giỏi`, `Khá`, `Đạt`, `Không đạt`
10. `KEHOACH(SoKH, NgayLap, NamHoc, DotKT, TuNgay, DenNgay, HanPhucTra, MaCBLap, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
11. `LICHKIEMTRA(SoKH, MaDV, NgayKT, Buoi, MaBai, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
12. `DSDUKIEMTRA(SoDS, SoKH, MaDV, NgayLap, QuanSo, NguoiLap, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
13. `CT_DSDUKIEMTRA(SoDS, MaHV, TrangThai, LyDoVang, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
14. `PHIEUCHAM(SoPhieu, SoKH, MaHV, LanKT, MaCB, MaBai, NgayCham, TrangThai, MaCBXacNhan, MaBan, DaDongBo, ThoiDiemXacNhan, MaKiemTra, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
15. `CT_PHIEUCHAM(SoPhieu, MaDT, Diem, MaLoi, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
16. `MINHCHUNG(MaMC, SoPhieu, DuongDan, ThoiDiemGhi, MaBamTep, MaKhoa, HanLuuTru, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)` *(ảnh chụp phiếu chấm giấy có chữ ký)*
17. `KETQUA(SoKH, MaHV, DiemTB, MaXL, PhaiKTLai, NgayDuyet, TrangThaiDuyet, MaCBDuyet, MaKiemTra, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
18. `DONPHUCTRA(SoDon, SoKH, MaHV, NgayNop, XacNhanDonVi, TrangThai, LyDoKhongXet, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
19. `CT_DONPHUCTRA(SoDon, MaDT, LyDoDeNghi, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
20. `PHIEUTRALOI(SoPTL, SoDon, NgayLap, MaCBPhucTra, KetLuan, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
21. `CT_PHIEUTRALOI(SoPTL, MaDT, DiemCu, DiemMoi, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
22. `PHIEUDANGKY(SoPDK, MaDV, NgayLap, NgayTap, Buoi, MaBai, MaCBHuongDan, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
23. `CT_PHIEUDANGKY(SoPDK, MaHV, GhiChu, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
24. `PHIEUNHANXET(SoPNX, SoPDK, MaHV, MaCB, NgayLap, KetQuaSauBuoi, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`
25. `CT_PHIEUNHANXET(SoPNX, MaLoi, MucDo, HuongKhacPhuc, MoTaThem, NguoiTao, ThoiDiemTao, NguoiSua, ThoiDiemSua)`

### B. 8 bảng kiểm soát
26. `NGUOIDUNG(MaND, TenDangNhap, MatKhauBam, Muoi, MaCB, MaHV, TrangThai, SoLanSai, KhoaDen)`
27. `VAITRO(MaVT, TenVT)`
28. `QUYEN(MaQuyen, DoiTuong, ThaoTac)`
29. `VAITRO_QUYEN(MaVT, MaQuyen, ChiCuaMinh)`
30. `NGUOIDUNG_VAITRO(MaND, MaVT, MaDVPhamVi, TuNgay, DenNgay)`
31. `NHATKY_TRUYCAP(MaNK, MaND, ThoiDiem, MayTram, HanhDong, KetQua)`
32. `NHATKY_THAYDOI(MaTD, TenBang, KhoaBanGhi, TenTruong, GiaTriCu, GiaTriMoi, MaND, ThoiDiem, CanCu, MaBamChuoi)`
33. `BANCHAM(MaBan, MaBai, TrangThai, LanDongBoCuoi)`

### C. 8 bảng ISR & Hỗ trợ ra quyết định
34. `PHANTICH_TONGHOP(MaPT, Ky, MaDV, MaDT, SoLuot, TyLeDat, SoLoi, ThoiDiemTinh)`
35. `NHATKY_BAN(MaBan, ThoiDiem, TrangThai, SoLuotChoDongBo)`
36. `DOICHUNG(MaDC, SoPhieu, MaCBDoiChung, LyDoChon, NgayDoiChung)`
37. `CT_DOICHUNG(MaDC, MaDT, DiemLan1, DiemGK)`
38. `CHITIEU_HUANLUYEN(SoKH, MaDV, TyLeDatKH, TyLeKhaGioiKH)`
39. `KEHOACH_LUYENTAP(MaKHLT, MaDV, Thang, SoBuoiKH, SoLuotKH)`
40. `QUYTAC_CANHBAO(MaQT, TenQT, ChiSo, Nguong, MucDo, NguoiNhan)`
41. `CANHBAO(MaCanhBao, MaQT, DoiTuong, GiaTri, ThoiDiem, TrangThai, MaCBXuLy, QuyetDinh)`

*(Bàn chấm offline `database/schema_desk_offline.sql` có bản sao danh mục, các bảng chấm điểm `PHIEUCHAM`, `CT_PHIEUCHAM`, `MINHCHUNG` và bảng cục bộ `HANGDOI_DONGBO(MaHD, TenBang, KhoaBanGhi, MaBam, TrangThai, SoLanThu, ThoiDiemTao, ThoiDiemDongBo, GhiChuLoi)`).*

## 3. Hợp đồng giao tiếp dùng chung (`backend/core/` - TV1 cung cấp)
- `get_db()` (`backend/core/db.py`): mở kết nối SQLite WAL (`row_factory = sqlite3.Row`, `foreign_keys = ON`, `busy_timeout = 5000`).
- `get_current_user()` (`backend/core/auth_dep.py`): trả về `CurrentUser(MaND, TenDangNhap, MaVT, TenVT, MaCB, MaHV, MaDVPhamVi, ChiCuaMinh, permissions)`.
- `require_permission(doi_tuong, thao_tac)` & `get_scope_unit_ids(db, user)` (`backend/core/auth_dep.py`): kiểm tra quyền RBAC và mở rộng danh sách `MaDV` con thuộc `MaDVPhamVi`.
- `log_access(...)` & `log_change(...)` (`backend/core/audit.py`): ghi nhật ký truy cập và nhật ký thay đổi có băm nối chuỗi `MaBamChuoi`.
- `hash_sha256(...)`, `hash_file_sha256(...)`, `encrypt_aes(...)`, `decrypt_aes(...)`, `make_pseudonym(ma_hv)`, `compute_ketqua_integrity(...)`, `compute_phieucham_integrity(...)` (`backend/core/crypto.py`).

## 4. Quy ước API Prefix theo mô đun
- `/api/m01` — `m01_auth` (TV1 - Toàn)
- `/api/m02` — `m02_catalog` (TV1 - Toàn)
- `/api/m08` — `m08_admin` (TV1 - Toàn)
- `/api/m03` — `m03_plan` (TV2 - Lương)
- `/api/m05` — `m05_result_appeal` (TV2 - Lương)
- `/api/m07` — `m07_dss_isr` (TV2 - Lương)
- `/api/m04` — `m04_scoring` (TV3 - Dũng)
- `/api/m06` — `m06_training` (TV3 - Dũng)
- `/api/sync` — `sync_desk` (TV3 - Dũng)
