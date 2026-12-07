# NHẬT KÝ SỬ DỤNG AI — DƯƠNG CÔNG LƯƠNG (PHỤ LỤC B)

> Lưu ý: Chỉ dùng dữ liệu giả lập (1 Tiểu đoàn, 6 Đại đội c1–c6, 450 HV). Tuyệt đối không đưa dữ liệu thật vào công cụ AI.

| Ngày | Công cụ AI | Mục đích & Prompt chính (tóm tắt) | Kết quả AI tạo ra | Chỗ sai / chưa phù hợp phát hiện được | Cách kiểm chứng & sửa |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 2026-12-07 | Claude Code | Prompt 0 (mục 10.4): dựng khung Node/Express + better-sqlite3, React/Vite, schema v12, seed 450 HV c1–c6, BAN01–04, KH2601, .bat, CI | Khung `backend/`, `frontend/`, `contracts/`, `database/`, seed | Repo không trống như kế hoạch ghi: `main` đã có khung Python v8 (c1–c3). `DONVI.CapDV` không có cấp cho Phòng ĐT/Khoa QSC | Thay khung Python qua PR để Dũng duyệt; gắn cán bộ vào `d1`, ghi trong CONTEXT.md. Chạy `npm test` (41 bảng, 450 HV) |
| 2026-12-07 | Claude Code | Prompt 1A (mục 10.4), phần PR-00: migration 014, `core/auth.ts`, `core/hoso.ts`, `m01_auth`, trang Đăng nhập, AppShell, đổi mật khẩu, dải hết phiên | API `/api/auth/*`, `applyScope`, giao diện `shared/`, `pages_server/` | Sau đăng nhập web điều hướng 2 lần (trang đăng nhập và trang giữ lại) nên đôi khi rơi về Tổng quan thay vì trang đang giữ; giới hạn 10 lần/phút làm hỏng kịch bản chụp màn hình chạy liên tiếp | Gom điều hướng về một chỗ (`CongVao`), chạy lại Playwright 7 tài khoản; 33 test vitest (khoá 5 lần, cắt phiên khi khoá, hết phiên 60 phút, 8 giờ, phạm vi c3, học viên, BGD 403) |
