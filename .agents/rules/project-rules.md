# QUY TẮC BẮT BUỘC — DỰ ÁN HTTT ĐIỀU LỆNH CẤP TIỂU ĐOÀN (NHÓM 24)

## 1. Luật Offline-First & Dữ liệu giả lập (TUYỆT ĐỐI)
- Hệ thống thi vấn đáp 100% OFFLINE bằng SQLite 3 (WAL mode).
- CẤM dùng link CDN ngoài Internet (`Google Fonts`, `unpkg`, `jsdelivr`, `cdnjs`...), CẤM gọi API đám mây. Mọi JS/CSS phải để trong `frontend/static/`.
- Chỉ sinh và dùng dữ liệu giả lập (1 Tiểu đoàn, 3 Đại đội `c1`–`c3`, ~450 học viên). Tuyệt đối không dùng dữ liệu quân sự thật.

## 2. Nhất quán 100% với Báo cáo v8 (41 bảng, KHÔNG AI chấm thật)
- Mọi tên bảng, tên cột trong SQL, API JSON và giao diện phải khớp **CHÍNH XÁC** với `docs/CONTEXT.md` (ví dụ: `HOCVIEN`, `PHIEUCHAM`, `KETQUA`, `BANCHAM`, `NHATKY_BAN`, `NHATKY_THAYDOI`, `MaDVPhamVi`, `TrangThaiDuyet`).
- KHÔNG tạo bảng `PHIENBAN_MOHINH` hay `TRAMBIEN`; KHÔNG dùng các cột AI cũ (`NguonCham`, `DoTinCay`, `MaPB`, `DiemAI`, `DaXoaVideo`, `ThoiLuong`).
- Bảng `MINHCHUNG` lưu **ảnh chụp phiếu chấm giấy có chữ ký** kèm `MaBamTep` (SHA-256), không xử lý video.
- Hai mô đun AI (Thị giác máy tính ≥ 92%, < 500 ms; Nhận dạng khẩu lệnh ≥ 90%) đang ở trạng thái **Đang xây dựng**: chỉ để sẵn nút/hook giao diện ghi chú `"Đang xây dựng"`, KHÔNG cài OpenCV/MediaPipe/Whisper.

## 3. Phân quyền sở hữu file trên Git (Chống Conflict)
- Chỉ được tạo/sửa file trong thư mục mô đun được giao cho nhánh hiện tại:
  - **TV1 – Đào Việt Toàn (`feat/tv1-core-security`)**: `database/`, `backend/core/`, `backend/modules/m01_auth/`, `backend/modules/m02_catalog/`, `backend/modules/m08_admin/`, `frontend/pages/tv1_auth_admin/`.
  - **TV2 – Dương Công Lương (`feat/tv2-plan-dss-isr`)**: `backend/modules/m03_plan/`, `backend/modules/m05_result_appeal/`, `backend/modules/m07_dss_isr/`, `frontend/pages/tv2_plan_dss_isr/`.
  - **TV3 – Trần Tuấn Dũng (`feat/tv3-desk-offline-training`)**: `backend/modules/m04_scoring/`, `backend/modules/m06_training/`, `backend/modules/sync_desk/`, `desk_offline/`, `frontend/pages/tv3_desk_training/`.
- CẤM TV2 và TV3 sửa `database/schema_central.sql`, `backend/core/`, hoặc thư mục của thành viên khác.
- Mỗi mô đun khai báo `APIRouter` riêng; chỉ ghép vào `backend/main.py` ở bước merge.

## 4. Quy tắc Bảo mật & Kiểm soát bắt buộc
- Cấm `UPDATE`/`DELETE` trực tiếp lên `KETQUA` khi `TrangThaiDuyet = 'Đã duyệt'` hoặc `PHIEUCHAM`/`CT_PHIEUCHAM` khi `TrangThai = 'Đã xác nhận'` (bảo vệ bằng 7 Trigger SQLite). Mọi sửa điểm sau duyệt phải đi qua `PHIEUTRALOI` (`KetLuan = 'Điều chỉnh'`) và ghi `NHATKY_THAYDOI` kèm `MaBamChuoi`.
- Mọi API đọc danh sách/kết quả phải lọc theo `MaDVPhamVi` (gồm các đơn vị con) hoặc `MaHV` (`ChiCuaMinh = 'C'`) từ `CurrentUser`.
- `HOCVIEN.NgaySinhMaHoa` mã hóa AES-256-GCM; mật khẩu băm PBKDF2-SHA256 (200.000 vòng) kèm `Muoi`; thống kê dùng `MaGiaDanh` (HMAC-SHA256).

## 5. Quy chuẩn Code & Kiểm thử
- Backend dùng Python 3.10+, FastAPI, SQLite 3 (WAL mode), trả JSON thống nhất.
- Mỗi mô đun xong phải có script test/`pytest` chạy được cục bộ và ghi nhật ký AI vào `docs/ai_log/log_<ten>.md`.
