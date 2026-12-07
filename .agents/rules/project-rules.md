# Quy tắc bắt buộc: dự án HTTT Điều lệnh cấp Tiểu đoàn (Nhóm 24)

Nguồn chuẩn: `docs/CONTEXT.md` và `docs/KE_HOACH.md`.

## 1. Ngoại tuyến và dữ liệu giả lập
- Chạy 100% ngoại tuyến trên mạng nội bộ. Cấm CDN (Google Fonts, unpkg, jsdelivr, cdnjs...), cấm gọi API đám mây. Mọi thư viện cài qua npm và đóng gói cục bộ.
- Chỉ dùng dữ liệu giả lập: 1 tiểu đoàn, 6 đại đội `c1`–`c6`, 450 học viên. Không dùng dữ liệu quân sự thật.

## 2. Khớp báo cáo v12
- Tên bảng, tên cột khớp `database/schema_v12_sqlite.sql` và `docs/CONTEXT.md`. Giữ đúng 41 bảng.
- Không sửa tay `schema_v12_sqlite.sql`; mọi thay đổi qua `database/migrations/NNN_*.sql`, người kia duyệt.
- AI chấm điểm: hướng phát triển, chưa tích hợp. Không cài OpenCV, MediaPipe, Whisper.

## 3. Sở hữu thư mục (chống xung đột)
- Lương: `backend/src/server_modules/`, `frontend/src/shared/`, `frontend/src/pages_server/` (trừ `danh-sach/`).
- Dũng: `backend/src/desk_modules/`, `frontend/src/pages_desk/`, `frontend/src/pages_server/danh-sach/`, `frontend/public/`, `contracts/`.
- Chung (PR riêng, người kia duyệt): `backend/src/core/`, `backend/src/app.ts`, `frontend/src/App.tsx`, `database/`, `backend/src/seed/`.

## 4. Bảo mật và kiểm soát
- Không sửa, xoá `KETQUA` đã duyệt; không sửa `PHIEUCHAM`, `CT_PHIEUCHAM` đã xác nhận (trigger). Sửa sau duyệt chỉ qua phúc tra, ghi `NHATKY_THAYDOI`.
- Mọi API danh sách đi qua `applyScope` (lọc `MaDVPhamVi` gồm đơn vị con, hoặc `MaHV` khi `ChiCuaMinh = 'C'`).
- Kiểm quyền ở máy chủ bằng `requireQuyen`; giao diện chỉ ẩn, không tự suy quyền.
- Repo công khai: không commit `.env`, khoá, tệp `.db`.

## 5. Code và kiểm thử
- Mỗi PR có test vitest cho luồng chính và luồng bị chặn; `npm run lint`, `npm test`, `npm run build` phải xanh.
- Ghi nhật ký AI vào `docs/ai_log/log_<ten>.md` (Phụ lục B).
