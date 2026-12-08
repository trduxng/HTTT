# Quy trình Vận hành và Hướng dẫn Sử dụng Phần mềm

**Hệ thống quản lý công tác kiểm tra, đánh giá điều lệnh đội ngũ học viên cấp Tiểu đoàn (Nhóm 24)**

---

## 1. Kiến trúc vận hành và Chế độ chạy

Hệ thống gồm **một ứng dụng thống nhất** với **hai chế độ**:

| Chế độ | Script khởi chạy | Đường dẫn mặc định | Đối tượng & Mục đích |
| :--- | :--- | :--- | :--- |
| **Máy chủ tiểu đoàn** | `start_all.bat` | `http://localhost:3000/` | Phòng Đào tạo, Ban Giám đốc, Chỉ huy đơn vị, Học viên: lập đợt, chốt danh sách, giám sát bàn, tính ĐTB, duyệt `MB03`, quản trị & tra cứu. |
| **Bàn chấm PWA (Offline)** | `start_ban_cham.bat` (hoặc mở `/ban-cham` trên tablet qua HTTPS LAN) | `http://localhost:4173/ban-cham` | Giám khảo, Tổ trưởng (Khoa QSC): tải gói danh mục, chấm 7 động tác, chụp ảnh phiếu giấy, xác nhận và đồng bộ lô khi có mạng. |

### Cấu hình phạm vi (`backend/.env`)
- `HTTT_PHAM_VI=thu-nghiem` *(mặc định)*: Bật đầy đủ luồng sân tập (`BC-0..BC-3`), `MC-T` Tổng quan, `MC-1` Đợt kiểm tra (rút gọn), `MC-2` Danh sách, `MC-3` Giám sát, `MC-4` Kết quả, `MC-5` Kết quả của tôi, `MC-0` Quản trị. Các API Giai đoạn 2 trả mã `404` và ẩn khỏi thực đơn.
- `HTTT_PHAM_VI=day-du`: Mở thêm toàn bộ phân hệ Giai đoạn 2: Phúc tra R1–R4 (`MC-6`), Luyện tập `MB06`/`MB07` (`MC-7`), Báo cáo `MB08`/`MB09` (`MC-8`), Bảng điều khiển DSS/ISR (`MC-9`).
- `PHIEN_PHUT=60`: Thời hạn phiên trượt (phút), tối đa 8 giờ/ca.

---

## 2. Cài đặt và Khởi chạy

### 2.1. Yêu cầu môi trường
- **Node.js 20 trở lên** (đã kiểm chứng trên Node `v24.19.0`). Không cần kết nối Internet sau khi đã có `node_modules` và `frontend/dist`.

### 2.2. Khởi chạy Máy chủ tiểu đoàn (Windows)
1. Bấm đúp tệp `start_all.bat` tại thư mục gốc dự án.
2. Ở lần chạy đầu tiên, script tự động:
   - Cài thư viện backend (`npm ci --ignore-scripts` dùng bản prebuilt của `better-sqlite3`).
   - Cài thư viện và đóng gói giao diện cục bộ (`frontend/dist/`).
   - Khởi tạo CSDL SQLite WAL (`backend/data/httt.db`, **41 bảng**, `PRAGMA user_version = 14`) và nạp dữ liệu giả lập (450 học viên, 6 đại đội `c1–c6`, 7 động tác, 28 lỗi, `BAN01–BAN04`, đợt `KH2601`, 473 tài khoản).
3. Mở trình duyệt tại `http://localhost:3000/`.

### 2.3. Khởi chạy Bàn chấm PWA trên Laptop / Máy tính bảng
- **Trên laptop tại bàn chấm:** Bấm đúp `start_ban_cham.bat` để phục vụ bản build PWA tại `http://localhost:4173/ban-cham` (`localhost` là Secure Context, Service Worker và Camera hoạt động đầy đủ).
- **Trên máy tính bảng qua mạng LAN:** Service Worker và Camera Web API yêu cầu HTTPS khi truy cập bằng IP LAN. Chạy PowerShell:
  ```powershell
  .\scripts\tao_chung_chi_lan.ps1 -LanIp <IP_MAY_CHU_LAN>
  ```
  Sau đó đặt `HTTT_HTTPS=1` trong `backend/.env` rồi chạy `start_all.bat` (`https://<IP_MAY_CHU_LAN>:3000/ban-cham`). Nếu chưa cài chứng chỉ HTTPS, màn hình chấm điểm vẫn hỗ trợ nút chụp dự phòng qua `<input type="file" accept="image/*" capture="environment">`.

---

## 3. Tài khoản mẫu dùng thử (Dữ liệu giả lập)

| Nhóm vai trò (`MaVT`) | Hồ sơ (`HoSo`) | Tên đăng nhập | Mật khẩu | Phạm vi & Trang mặc định |
| :--- | :--- | :--- | :--- | :--- |
| Phòng Đào tạo (`VT03`) | `TroLy` | `troly_qh` | `TroLy@2026` | Lập đợt, chốt danh sách, giám sát, tính điểm, xét phúc tra → `/tong-quan` |
| Phòng Đào tạo (`VT03`) | `TruongPhong` | `truongphong_dt` | `TruongPhong@2026` | Duyệt, khoá kết quả; xử lý cảnh báo DSS; còn lại chỉ xem → `/tong-quan` |
| Phòng Đào tạo (`VT03`) | `QuanTri` | `quantri` | `QuanTri@2026` | Quản trị hệ thống; nghiệp vụ chỉ xem → `/tong-quan` |
| Phòng Đào tạo (`VT03`) | `BanGiamDoc` | `bgd` | `BanGiamDoc@2026` | Toàn tiểu đoàn, chỉ xem và in → `/tong-quan` |
| Phòng Đào tạo (`VT03`) | `ChiHuy` | `chihuy_d1`, `chihuy_c1`..`chihuy_c6` | `ChiHuy@2026` | Giới hạn đơn vị (`d1`, `c1..c6`) → `/tong-quan` |
| Khoa QSC (`VT02`) | `MacDinh` | `giamkhao01`..`giamkhao08` | `GiamKhao@2026` | Chấm điểm tại Bàn chấm → `/tong-quan` |
| Khoa QSC (`VT02`) | `ToTruong` | `totruong01`..`totruong04` | `ToTruong@2026` | Chấm, Xác nhận & Đồng bộ tại Bàn chấm → `/tong-quan` |
| Học viên (`VT01`) | `MacDinh` | `HV0001`..`HV0450` | `HocVien@2026` | Chỉ dữ liệu của mình → `/ket-qua-cua-toi` |

> **Phân quyền theo bộ phận (migration 019):** mỗi hồ sơ chỉ thao tác phần việc của mình; các màn khác hiện nhãn *Chỉ xem* và không có nút thao tác, máy chủ trả `403` nếu gọi API ngoài quyền. Trợ lý tính điểm nhưng không tự duyệt; Trưởng phòng ĐT duyệt.

> **Bảo mật đăng nhập:** Nhập sai mật khẩu **5 lần liên tiếp** tài khoản tự khóa **15 phút**. Quản trị viên mở khóa tại **Quản trị → Tài khoản & nhật ký**.

---

## 4. Quy trình Nghiệp vụ Chuẩn (Từ đầu đến cuối đợt kiểm tra)

```text
[1. Trợ lý: Lập đợt MC-1] -> [2. Chỉ huy & Trợ lý: Chốt danh sách & Xuất gói MC-2]
       │
       ▼
[3. Sân tập (Offline): Mở bàn BC-0 -> Chấm 7 ĐT + Chụp phiếu BC-1 -> Tổ trưởng xác nhận BC-2]
       │
       ▼
[4. Đồng bộ: Gửi lô BC-3] -> [5. Trợ lý: Xử lý xung đột MC-3 -> Tính ĐTB, Duyệt, In MB03 MC-4]
       │
       ▼
[6. Học viên: Xem kết quả MC-5]  ---> (Khi bật day-du) [7. Phúc tra MC-6 / Luyện tập MC-7 / Báo cáo & DSS MC-8,9]
```

### Bước 1 — Lập đợt kiểm tra (`MC-1`, Trợ lý Ban Quân huấn)
1. Đăng nhập tài khoản `troly_qh` → vào **Đợt kiểm tra** (`/dot-kiem-tra`).
2. Nhập Số kế hoạch (vd: `KH2601`), Năm học, Đợt kiểm tra, Từ ngày – Đến ngày, Hạn nhận đơn phúc tra.
3. Gán **Bãi kiểm tra**, **Giám khảo** và **Tổ trưởng** cho 4 bàn chấm `BAN01–BAN04`.
4. Bấm **Lưu đợt kiểm tra** (hoặc **In MB01**).

### Bước 2 — Lập, đối chiếu danh sách & Xuất gói bàn chấm (`MC-2`, Chỉ huy đơn vị & Trợ lý)
1. **Chỉ huy đại đội** (`chihuy_c1`..`chihuy_c6`) vào **Danh sách dự kiểm tra** (`/danh-sach`): hệ thống nạp sẵn danh sách học viên thuộc đại đội; đánh dấu *Kiểm tra bù* kèm lý do cho học viên vắng có phép, rồi bấm gửi đối chiếu.
2. **Trợ lý Ban Quân huấn** (`troly_qh`) vào `/danh-sach`: kiểm tra trạng thái 6 đại đội `c1–c6`, đối chiếu quân số (có thể *Trả lại* kèm ghi chú hoặc *Chốt*).
3. Chọn bàn chấm (`BAN01`..`BAN04`) và bấm **Xuất gói danh mục cho bàn chấm** (hoặc tải tệp JSON dự phòng mang ra thao trường). *Gói không chứa ngày sinh học viên và có mã băm `maBam` chống sửa đổi.*

### Bước 3 — Chấm điểm ngoại tuyến tại sân tập (`BC-0` → `BC-2`, Khoa QSC)
1. Mở chế độ Bàn chấm tại `http://localhost:4173/ban-cham` (hoặc `/ban-cham` trên máy chủ khi còn mạng).
2. **`BC-0` Mở bàn:**
   - Nhập mã bàn (`BAN01`), đợt (`KH2601`) và bấm **Tải gói từ máy chủ** (hoặc chọn tệp JSON đã xuất ở Bước 2). Hệ thống kiểm tra chữ ký `maBam` và lưu vào IndexedDB. Từ lúc này máy tính bảng **không cần mạng**.
   - Giám khảo / Tổ trưởng đăng nhập ngoại tuyến bằng tên đăng nhập (`giamkhao01` / `totruong01`) và mật khẩu (kiểm tra bằng PBKDF2-SHA256 200.000 vòng cục bộ).
3. **`BC-1` Chấm điểm:**
   - Chọn học viên từ danh sách bên trái (lọc *Chưa chấm* hoặc tìm mã/tên). Kiểm tra đúng **Họ tên + Mã HV + Đơn vị** ở đầu phiếu.
   - Chấm đủ **7 động tác** bằng nút chọn nhanh điểm (chặn cứng `0 ≤ Điểm ≤ DiemToiDa`) và chọn lỗi kỹ thuật chính nếu có.
   - Bấm **Chụp ảnh phiếu giấy** (hoặc chọn ảnh từ máy ảnh): ảnh tự động nén (~1600px JPEG 0.8) và tính mã băm SHA-256 (`MaBamTep`).
   - Bấm **Lưu phiếu** (nếu thiếu điểm của bất kỳ động tác nào hoặc chưa có ảnh phiếu, nút lưu sẽ báo thiếu và không cho lưu). Học viên vắng dùng nút phụ **Vắng có lý do**.
4. **`BC-2` Xác nhận phiếu (chỉ tài khoản Tổ trưởng):**
   - Chuyển sang thẻ **Xác nhận**, kiểm tra các phiếu *Chờ xác nhận*, đối chiếu ảnh phiếu giấy cạnh bảng điểm.
   - Chọn các phiếu hợp lệ và bấm **Xác nhận các phiếu đã chọn** → hệ thống tính `MaKiemTra`, khóa phiếu và đưa vào hàng đợi `HANGDOI_DONGBO`.

### Bước 4 — Đồng bộ theo lô về máy chủ (`BC-3`, Tổ trưởng)
1. Khi có kết nối mạng nội bộ (đèn trạng thái chuyển xanh *Trực tuyến*), vào thẻ **Đồng bộ**.
2. Bấm **Gửi lô ngay** (gửi toàn bộ phiếu *Đã xác nhận* + ảnh minh chứng trong 1 transaction về `/api/sync/batch`).
3. *Dự phòng mất mạng toàn buổi:* Bấm **Xuất tệp lô ra USB**, mang sang máy chủ tiểu đoàn để nạp.

### Bước 5 — Giám sát bàn, Xử lý xung đột, Tính điểm & In `MB03` (`MC-3`, `MC-4`, Trợ lý)
1. Vào **Giám sát bàn chấm** (`/giam-sat`): theo dõi các bàn được phân công cho đợt (*Trực tuyến*, *Mất kết nối* sau 3 phút không có tín hiệu; *Ngoại tuyến*/*Hỏng* do quản trị đặt ở Danh mục → Bàn chấm và được giữ nguyên) và tiến độ từng đại đội `c1–c6`. Nếu hai bàn chấm trùng một học viên trong cùng đợt/lần, hệ thống giữ phiếu xác nhận sớm hơn và đưa phiếu sau vào bảng **Phiếu xung đột** để trợ lý xử lý trước khi tính điểm.
2. Vào **Kết quả đợt** (`/ket-qua`):
   - Kiểm tra dải trạng thái (không còn phiếu xung đột).
   - Bấm nút chính theo đúng thứ tự: **Tính ĐTB & xếp loại** (trợ lý) → **Duyệt kết quả** (Trưởng phòng ĐT `truongphong_dt`) (khóa `KETQUA`, kích hoạt Trigger chặn sửa `TH1`) → **In MB03**.
   - Bấm vào từng dòng học viên để xem chi tiết 7 động tác và ảnh minh chứng (hệ thống tự kiểm lại SHA-256 tệp ảnh trên đĩa trước khi hiển thị — nếu ảnh bị tráo sẽ báo lỗi `409`, `TH3`; mọi lượt xem ảnh đều ghi vào `NHATKY_TRUYCAP`).

### Bước 6 — Học viên tra cứu kết quả (`MC-5`)
- Đăng nhập bằng mã học viên (`HV0001` / `HocVien@2026`). Giao diện tối giản không thanh bên, tự mở trang **Kết quả của tôi** (`/ket-qua-cua-toi`) hiển thị ĐTB, xếp loại và chi tiết 7 động tác.

### Bước 7 — Quản trị, Sao lưu & Kiểm tra toàn vẹn (`MC-0`, Quản trị viên)
Đăng nhập `quantri` → **Quản trị** (`/quan-tri`) gồm 3 thẻ:
1. **Danh mục:** Xem/thêm/sửa Học viên (ngày sinh được mã hóa AES-256-GCM trong DB và che theo quyền khi hiển thị), Đơn vị, Cán bộ, Động tác, Lỗi, Xếp loại, Bàn chấm.
2. **Tài khoản & nhật ký:** Tạo tài khoản, gán `HoSo` và `MaDVPhamVi`, **Mở khóa** tài khoản bị khóa tạm, **Đặt lại mật khẩu** (cắt toàn bộ phiên cũ), tra cứu `NHATKY_TRUYCAP`.
3. **Sao lưu & toàn vẹn:**
   - **Sao lưu SQLite:** Tạo bản sao dự phòng an toàn của CSDL WAL.
   - **Quét toàn vẹn (`TH2`):** Đối chiếu lại `MaKiemTra` của toàn bộ `PHIEUCHAM` và `KETQUA`, kiểm tra chuỗi băm `MaBamChuoi` của `NHATKY_THAYDOI` để phát hiện mọi thao tác sửa ngầm trực tiếp vào tệp `.db`.
   - **Dọn minh chứng hết hạn:** Xóa tệp ảnh quá `HanLuuTru` (hạn phúc tra + 90 ngày) theo chính sách bảo vệ dữ liệu cá nhân.

---

## 5. Quy trình Mở rộng Giai đoạn 2 (`HTTT_PHAM_VI=day-du`)

Đặt `HTTT_PHAM_VI=day-du` trong `backend/.env` và khởi động lại máy chủ để bật 4 phân hệ bổ sung:
1. **Phúc tra (`MC-6` & `MC-5`):** Học viên bấm *Đề nghị phúc tra* ngay trên dòng động tác ở `MC-5`; hệ thống kiểm tra quy tắc **R1–R4** (hạn nộp, đúng động tác đã thi, chưa phúc tra). Trợ lý phân công giám khảo khác người chấm lần đầu tại `/phuc-tra`; giám khảo phúc tra dùng chế độ *Chấm lại phúc tra (Lần 2)* ở `BC-1` hoặc trên `MC-6`; nếu kết luận *Điều chỉnh*, `KETQUA` được cập nhật hợp lệ kèm `SoPTL` và ghi `NHATKY_THAYDOI`.
2. **Luyện tập (`MC-7`):** Chỉ huy/Cán bộ QSC vào `/luyen-tap` để đăng ký danh sách `MB06` (có gợi ý học viên ưu tiên theo công thức `QD3`) và ghi phiếu nhận xét lỗi động tác `MB07`. Học viên xem lại nhận xét của mình tại tab *Luyện tập* trong `MC-5`.
3. **Báo cáo (`MC-8`):** Vào `/bao-cao` xem và in `MB08` (Báo cáo kết quả kiểm tra) và `MB09` (Báo cáo tình hình luyện tập & tần suất lỗi).
4. **Bảng điều khiển DSS/ISR (`MC-9`):** Vào `/bang-dieu-khien` xem biểu đồ Kế hoạch – Thực tế `c1–c6`, xử lý cảnh báo `QD1–QD6` (ghi quyết định xử lý) và lấy mẫu chấm đối chứng ngẫu nhiên 5% / lệch > 2σ (`ISR-R`).

---

## 6. Kiểm thử nhanh & Khắc phục sự cố

- **Chạy kiểm thử tự động & đo tải (`KB1–KB5`, `TH1–TH4`):**
  ```powershell
  cd backend; npm run lint; npm test
  npx tsx src/desk_modules/test_benchmark.ts
  cd ..\frontend; npm run lint; npm test; npm run build
  ```
- **Chụp ảnh không mở camera trên tablet qua IP LAN:** Chưa dùng HTTPS. Chạy `scripts\tao_chung_chi_lan.ps1` và bật `HTTT_HTTPS=1`, hoặc dùng nút chọn ảnh/chụp ảnh trực tiếp từ file input dự phòng trên `BC-1`.
- **Phiên hết hạn giữa chừng:** Hệ thống báo trước 2 phút bằng thanh vàng ở đầu trang; khi hết phiên tự chuyển về `/dang-nhap` và giữ nguyên đường dẫn cũ để quay lại sau khi đăng nhập.
- **Tạo lại dữ liệu sạch khi demo:** Xóa `backend/data/httt.db*` hoặc chạy `cd backend; npm run seed`.
