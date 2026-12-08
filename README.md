# HTTT Quản lý kiểm tra điều lệnh đội ngũ cấp Tiểu đoàn (Nhóm 24)

Một ứng dụng, hai chế độ, chạy 100% ngoại tuyến trên mạng nội bộ:

- **Máy chủ tiểu đoàn** (`start_all.bat`): lưu trữ, tính điểm, tra cứu, sao lưu. Node.js + Express + SQLite (WAL), giao diện React.
- **Bàn chấm** (`start_ban_cham.bat`): PWA chấm điểm ngoại tuyến trên máy tính bảng (`/ban-cham`, VitePWA + Dexie.js).

Dữ liệu mẫu giả lập: 1 tiểu đoàn, 6 đại đội `c1`–`c6`, 450 học viên, 4 bàn chấm `BAN01`–`BAN04`, đợt `KH2601`.

## Chạy nhanh (Windows)

Cài Node.js 20 trở lên, rồi bấm đúp `start_all.bat`. Lần đầu tệp này tự cài thư viện, đóng gói giao diện, tạo CSDL mẫu và mở http://localhost:3000.

## Chạy khi phát triển

```bash
cd backend && npm ci && npm run seed && npm run dev      # API ở http://localhost:3000
cd frontend && npm ci && npm run dev                      # giao diện ở http://localhost:5173 (chuyển /api sang 3000)
```

Kiểm tra: `npm run lint`, `npm test` trong `backend/` và `frontend/`, thêm `npm run build` trong `frontend/`.

`npm run seed` **xoá và tạo lại** `backend/data/httt.db`. Khoá bí mật được tự sinh vào `backend/.env` ở lần chạy đầu (xem `backend/.env.example`). Không commit `.env` hay tệp `.db`.

## Tài liệu

- [`docs/HUONG_DAN_SU_DUNG.md`](docs/HUONG_DAN_SU_DUNG.md): quy trình vận hành chuẩn (QT01–QT05) và hướng dẫn sử dụng chi tiết cho từng vai trò.
- [`docs/KE_HOACH.md`](docs/KE_HOACH.md): kế hoạch giao diện, chia việc Lương – Dũng, thứ tự PR.
- [`docs/CONTEXT.md`](docs/CONTEXT.md): công nghệ, CSDL, quy ước.
- [`.agents/rules/project-rules.md`](.agents/rules/project-rules.md): quy tắc bắt buộc.
