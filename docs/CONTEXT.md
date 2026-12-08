# Ngữ cảnh hệ thống: HTTT Điều lệnh đội ngũ cấp Tiểu đoàn (Nhóm 24, báo cáo v12)

Tệp này là nguồn chuẩn cho tên bảng, tên cột và quyết định kỹ thuật. Kế hoạch đầy đủ: [`docs/KE_HOACH.md`](KE_HOACH.md).

## 1. Công nghệ và quy mô

- Quy mô: 1 tiểu đoàn `d1`, 6 đại đội `c1`–`c6` (mỗi đại đội 3 lớp `cX-1..3`), 450 học viên, 4 bàn chấm `BAN01`–`BAN04` trên 2 bãi, 7 động tác thang 0–10.
- Máy chủ: Node.js 20+, Express 5, better-sqlite3, TypeScript chạy bằng `tsx`, test bằng vitest + supertest. SQLite 3 `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`.
- Giao diện: React 19 + Vite + Tailwind 4 + Chart.js, đóng gói cục bộ, **không CDN**.
- Bàn chấm: PWA (Service Worker + IndexedDB qua Dexie), phần của Dũng.
- Hai chế độ một ứng dụng: Máy chủ (`start_all.bat`, cổng 3000) và Bàn chấm (`start_ban_cham.bat`, đường dẫn `/ban-cham`).
- Cờ `HTTT_PHAM_VI`: `thu-nghiem` (mặc định, ẩn phúc tra, luyện tập, báo cáo, DSS) hoặc `day-du`.

## 2. CSDL

- `database/schema_v12_sqlite.sql`: 41 bảng (25 nghiệp vụ + 8 kiểm soát + 8 ISR/DSS), 4 chỉ mục, 7 trigger. **Không sửa tay.**
- `database/migrations/NNN_*.sql`: chạy theo thứ tự sau schema v12, phiên bản lưu ở `PRAGMA user_version` (không thêm bảng theo dõi để giữ đúng 41 bảng).
  - `013_khoa_phieu_cham.sql` (Dũng, PR-01): sửa trigger khoá phiếu chấm, thêm `'Xung đột'` cho `PHIEUCHAM.TrangThai` và partial unique index `ux_phieucham_kh_hv_lan ON PHIEUCHAM(SoKH, MaHV, LanKT) WHERE TrangThai <> 'Xung đột'` (thay `idx_phieucham_sokh_mahv`, giữ đúng 41 bảng), chặn điểm vượt `DONGTAC.DiemToiDa`, thêm `'Ngoại tuyến'` cho `BANCHAM.TrangThai`.
  - `PHIEUCHAM.DaDongBo`: mặc định `0` ở CSDL bàn chấm (IndexedDB/Dexie) để phiếu mới vào hàng đợi đồng bộ; ở máy chủ giữ mặc định `1` vì phiếu chỉ tới máy chủ qua lô đồng bộ.
  - Thứ tự đồng bộ trên máy chủ (trong một giao dịch): ghi `PHIEUCHAM` với `TrangThai = 'Chưa xác nhận'`, ghi đủ `CT_PHIEUCHAM` và `MINHCHUNG`, sau đó mới `UPDATE` sang `'Đã xác nhận'`.
  - `014_hoso_nguoidung.sql` (Lương, PR-00): cột `NGUOIDUNG_VAITRO.HoSo`, `NGUOIDUNG.DoiMatKhauLuc`.
- Dữ liệu mẫu: `backend/src/seed/` (chạy `npm run seed` trong `backend/`). Đặt trong `backend/` để dùng chung `node_modules` và `core/`.
- Cán bộ Phòng Đào tạo và Khoa QSC không có đơn vị riêng trong `DONVI` (CHECK `CapDV` chỉ có Tiểu đoàn, Đại đội, Lớp), nên seed gắn `CANBO.MaDV = 'd1'`.

## 3. Bảo mật

- Mật khẩu: PBKDF2-HMAC-SHA256, 200.000 vòng, muối 16 byte (`Muoi`, hex), khoá 32 byte. `MatKhauBam = pbkdf2_sha256$200000$<base64>`.
- `HOCVIEN.NgaySinhMaHoa`: AES-256-GCM, Base64(nonce 12 ‖ bản mã ‖ tag 16). `MaGiaDanh`: HMAC-SHA256(MaHV) 16 ký tự hoa.
- `MaKiemTra` của `PHIEUCHAM`, `KETQUA`: SHA-256 có muối toàn vẹn (`backend/src/core/crypto.ts`).
- `NHATKY_THAYDOI.MaBamChuoi`: băm nối chuỗi với dòng trước (`core/audit.ts`).
- Khoá nằm trong `backend/.env` (tự sinh ở lần chạy đầu, **không commit**). Repo công khai: không commit `.env`, khoá, tệp `.db`.

## 4. Cây thư mục và sở hữu

```text
backend/src/app.ts             điểm nối 1: mount serverModules + deskModules
backend/src/core/              chung: config, db, crypto, audit, errors (+ auth, hoso ở PR-00)
backend/src/server_modules/    Lương: m01_auth, m02_catalog, m03_plan, m05_result_appeal, m07_dss_isr, m08_admin, tong_quan
backend/src/desk_modules/      Dũng: m04_scoring, sync, m06_training
backend/src/seed/              dữ liệu mẫu (Lương tạo, Dũng thêm phiếu chấm)
database/                      schema v12 + migrations
frontend/src/App.tsx           điểm nối 2: chọn chế độ Máy chủ / Bàn chấm
frontend/src/shared/           Lương: AppShell, DataTable, RoleGate, api, auth
frontend/src/pages_server/     Lương (trừ danh-sach/ của Dũng)
frontend/src/pages_desk/       Dũng
contracts/                     2 hợp đồng dữ liệu (Dũng giữ, Lương duyệt)
```

## 5. Quy ước

- Nhánh `luong/<số>-<việc>`, `dung/<số>-<việc>`, `fix/<việc>`; PR nhỏ, người kia duyệt, Squash and merge.
- Commit `<loại>(<phạm vi>): <mô tả tiếng Việt>`.
- Lỗi API luôn có dạng `{ maLoi, thongBao }`.
- Nhãn giao diện tiếng Việt, không hiện tên bảng hay tên cột kỹ thuật.
