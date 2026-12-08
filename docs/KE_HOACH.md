# Kế hoạch khởi chạy, thiết kế giao diện và chia việc (Lương – Dũng)

Hệ thống quản lý kiểm tra điều lệnh đội ngũ cấp Tiểu đoàn, Nhóm 24.
Viết dưới góc nhìn lập trình viên fullstack, bám báo cáo v11 (Phần 5, Bảng 36–38), `chiaphan.md` và giao diện nhánh `integrated-node-react` sau PR 5.

---

## 1. Chốt bối cảnh trước khi code

| Mục | Giá trị chốt |
|---|---|
| Quy mô | 1 tiểu đoàn, 450 học viên, 6 đại đội `c1`–`c6`, 04 bàn chấm, mỗi học viên chấm 7 động tác (thang 0–10 theo `DONGTAC.DiemToiDa`) |
| Công nghệ | Node.js (Express + better-sqlite3, TypeScript), SQLite 3 WAL trên máy chủ; React + Vite đóng gói cục bộ, không CDN. Bàn chấm là **PWA** (Service Worker + IndexedDB qua Dexie.js) đúng như báo cáo Phần 5 (xem mục 10) |
| Kiến trúc | **Một ứng dụng, hai chế độ**: Bàn chấm (`start_ban_cham.bat`, chạy ngoại tuyến trên máy tính bảng) và Máy chủ tiểu đoàn (`start_all.bat`) |
| Phân quyền | 3 nhóm: **Học viên**, **Khoa Quân sự chung (QSC)**, **Phòng Đào tạo (ĐT)**. Chỉ huy tiểu đoàn, đại đội và Ban Giám đốc dùng nhóm Phòng ĐT nhưng bị giới hạn theo `MaDVPhamVi` |
| Phạm vi chương trình (PR 4) | **Làm đầy đủ**: chế độ bàn chấm. **Máy chủ chỉ làm**: lưu trữ, tính điểm, tra cứu, sao lưu (kèm kế hoạch MB01 rút gọn, danh sách MB02, giám sát đồng bộ). **Chỉ thiết kế**: lịch, chỉ tiêu, phúc tra, luyện tập, báo cáo MB08–MB09, DSS/ISR, ẩn bằng `HTTT_PHAM_VI=thu-nghiem` |
| Bố cục giao diện | Giữ bố cục `integrated-node-react`: thanh bên tối bên trái, thanh trên có tên người dùng và phạm vi, nội dung dạng thẻ trắng |
| Repo | Repo mới của nhóm: **`trduxng/HTTT`** (tạo ngày 07/12/2026). Lúc kiểm tra repo **còn trống**: chưa có commit, chưa có nhánh nào, kể cả `main`. Repo đang để **công khai** (public). Mã Node/React cũ chỉ còn ở các bản vá trong `htttqs/tv2_code/` (`khung-tam-tham-khao.patch`, `tv2-node-react.patch`, `tv2-plan-dss-isr.patch`) và ở nhánh `integrated-node-react` của repo cũ. **Việc đầu tiên** là dựng khung Node/React từ đầu trên `main` (mục 6.0) |

### Ý tưởng khởi chạy trong một câu

> Học viên chỉ đi qua sân tập một lần: giám khảo nhập điểm thẳng vào máy tính bảng tại bàn chấm (kể cả khi mất mạng), tổ trưởng xác nhận kèm ảnh phiếu giấy có chữ ký, cuối buổi bàn chấm gửi lô về máy chủ, trợ lý Ban Quân huấn bấm một nút để tính điểm, xếp loại và in MB03. Không ai phải chép lại điểm.

Thước đo để biết dự án "chạy được": làm trọn một buổi demo gồm 1 đợt kiểm tra, 2 bàn chấm, 30 học viên, 1 bàn bị ngắt mạng giữa chừng, rồi ra được bảng MB03 đúng và học viên tự tra được điểm của mình.

---

## 2. Vấn đề của giao diện hiện tại (từ ảnh chụp PR 5)

Bố cục đã ổn, nhưng thực đơn và màn hình đang **xếp theo mô đun và thành viên** (M01, MH02, TH2, "MB06–07"), không xếp theo **việc người dùng phải làm tiếp theo**. Cụ thể:

1. **Màn hình lẫn vai trò.** Học viên mở "MH02 — Kết quả & Phúc tra" vẫn thấy nút *Tính ĐTB & Xếp loại*, ô *Lập phiếu trả lời (MB05)* và bảng quy tắc R1–R4. Đó là việc của trợ lý Ban Quân huấn.
2. **Một màn làm nhiều bước.** Trang phúc tra gộp nộp đơn (học viên), xét đơn (trợ lý), chấm lại (giám khảo) và lập MB05 trên một trang.
3. **Mục thực đơn không phải một bước nghiệp vụ.** "Đăng nhập & Tài khoản" là một mục thực đơn; "TH2 — Toàn vẹn & Nhật ký" là tên kịch bản kiểm thử, không phải việc của người dùng.
4. **Mục không thuộc chế độ đang chạy.** Máy chủ vẫn có mục "MH01 — Chấm điểm tại bàn", trong khi chấm điểm chỉ diễn ra ở chế độ Bàn chấm.
5. **Đánh số lệch báo cáo.** Trang kết quả ghi "MH02", còn Bảng 36 gọi là MH04; MH02 trong Bảng 38 là xử lý phúc tra.
6. **Lỗi 403 sau đăng nhập.** Tài khoản `troly_qh` vào thẳng một trang không có quyền (ảnh `loi_403_dashboard.jpg`). Trang mặc định phải lấy theo vai trò.
7. **Bàn chấm thiếu bước xác nhận và ảnh phiếu ngay trên luồng chấm.** Ô điểm cho gõ tự do, chưa có nút chụp ảnh phiếu, tổng điểm chưa chặn khi thiếu động tác.

Nguyên tắc sửa: **mỗi màn hình gắn với đúng một bước trong QT01–QT05 và đúng một nhóm quyền**. Không có bước nào thì không có màn. Những việc hỗ trợ (danh mục, tài khoản, nhật ký, sao lưu) gom vào **một** màn Quản trị.

---

## 3. Bản đồ quy trình → màn hình

Ký hiệu: `BC-x` là màn chế độ Bàn chấm, `MC-x` là màn chế độ Máy chủ. Cột "Mã báo cáo" để đối chiếu với Bảng 36–38.

### 3.1. Màn hình làm trong chương trình thử nghiệm (9 màn)

| Bước nghiệp vụ (QT01) | Màn | Ai dùng | Chế độ | Mã báo cáo | Người làm |
|---|---|---|---|---|---|
| (1)–(4) Lập đợt kiểm tra, gán bãi, bàn chấm, hạn phúc tra | **MC-1 Đợt kiểm tra** | Phòng ĐT | Máy chủ | MB01 rút gọn | Lương |
| (5)–(8) Đơn vị lập danh sách, trợ lý đối chiếu, chốt và xuất gói cho bàn chấm | **MC-2 Danh sách dự kiểm tra** | Chỉ huy c1–c6 (lập, theo đơn vị), trợ lý (đối chiếu, chốt) | Máy chủ | MB02 | Dũng |
| (9) Nhận phân công, nạp gói danh mục, đăng nhập ngoại tuyến | **BC-0 Mở bàn** | Giám khảo, tổ trưởng | Bàn chấm | – | Dũng |
| (10)–(13) Hô khẩu lệnh, chấm 7 động tác, ghi lỗi, chụp ảnh phiếu, ghi vắng | **BC-1 Chấm điểm** | Giám khảo | Bàn chấm | MH01 | Dũng |
| (14)–(16) Tổ trưởng rà phiếu thiếu điểm, vượt thang, ký xác nhận | **BC-2 Xác nhận phiếu** | Tổ trưởng | Bàn chấm | MH01 (phần xác nhận) | Dũng |
| (16) Chuyển phiếu về Ban Quân huấn = gửi lô đồng bộ | **BC-3 Đồng bộ** | Tổ trưởng | Bàn chấm | M08 | Dũng |
| Theo dõi các bàn trong ngày kiểm tra, xử lý phiếu xung đột | **MC-3 Giám sát bàn chấm** | Phòng ĐT | Máy chủ | ISR-S rút gọn | Lương |
| (17)–(21) Tổng hợp, tính ĐTB, xếp loại, duyệt, in MB03 | **MC-4 Kết quả đợt** | Phòng ĐT; chỉ huy đơn vị (xem đơn vị mình) | Máy chủ | MH04, MB03 | Lương |
| Học viên xem kết quả và ký nhận | **MC-5 Kết quả của tôi** | Học viên | Máy chủ | – | Lương |

Cộng thêm **MC-T Tổng quan** (trang vào đầu tiên của Phòng ĐT và Khoa QSC, chỉ tóm tắt và dẫn sang màn của bước đang làm, xem mục 5A) và **MC-0 Quản trị** (không phải bước nghiệp vụ, chỉ Phòng ĐT quản trị thấy): 3 thẻ *Danh mục*, *Tài khoản & nhật ký*, *Sao lưu & toàn vẹn*. Lương làm cả 3 thẻ (thuộc M01, M02, M08).

Đăng nhập **không phải** mục thực đơn: là màn riêng trước khi vào ứng dụng, đổi mật khẩu nằm trong menu tên người dùng ở góc phải.

### 3.2. Màn hình chỉ thiết kế (ẩn khi `HTTT_PHAM_VI=thu-nghiem`)

Giữ đúng một màn cho mỗi bước. Làm ở **giai đoạn 2** (mục 6.5), có mã thật nhưng ẩn, để khớp câu "mã nguồn có sẵn nhưng ẩn" trong báo cáo. MC-6, MC-8, MC-9 của Lương, MC-7 của Dũng:

| Quy trình | Màn | Ghi chú gộp/tách |
|---|---|---|
| QT02 bước 22–27, 33–35 | **MC-6 Xét đơn phúc tra** (MH02) | Chỉ trợ lý. Học viên **không** có trang phúc tra riêng: nút "Đề nghị phúc tra" nằm ngay trên dòng động tác ở MC-5, mở hộp thoại nộp đơn. |
| QT02 bước 28–32 | Chấm lại dùng lại **BC-1** với chế độ "Phúc tra" (chỉ hiện động tác trong đơn) | Không làm màn chấm lại thứ hai. |
| QT03 | **MC-7 Luyện tập** (2 thẻ: Đăng ký MB06, Nhận xét MB07), Dũng | Học viên xem phiếu nhận xét ở MC-5, thẻ "Luyện tập". |
| QT04, QT05 | **MC-8 Báo cáo** (chọn MB08 hoặc MB09, xem trước, in) | Một màn cho cả hai báo cáo, khác nhau ở bộ lọc. |
| Phần 6–7 | **MC-9 Bảng điều khiển** (MH03) | Gộp DSS và ISR-I, ISR-R vào một màn. ISR-S đã có ở MC-3. Bỏ 2 trang `DssPage`, `IsrPage` riêng. |

Tổng: **9 màn chạy thật + Tổng quan + Quản trị + 4 màn ẩn**. So với hiện tại, bỏ hẳn: trang "Đăng nhập & Tài khoản" trong thực đơn, "MH01 Chấm điểm tại bàn" trên máy chủ, trang TH2, trang ISR riêng, trang Báo cáo trùng với Kết quả.

---

## 4. Thực đơn theo vai trò

Thực đơn đặt tên theo **việc**, xếp theo **thứ tự quy trình**, không ghi mã mô đun. Mã MB chỉ xuất hiện ở tiêu đề phụ của màn để đối chiếu báo cáo.

**Chế độ Máy chủ**

| Nhóm quyền | Thực đơn (theo thứ tự) | Trang mặc định sau đăng nhập |
|---|---|---|
| Phòng ĐT, trợ lý Ban Quân huấn | Tổng quan · Đợt kiểm tra · Danh sách dự kiểm tra · Giám sát bàn chấm · Kết quả · *(Quản trị nếu là tài khoản quản trị)* | Tổng quan |
| Phòng ĐT, chỉ huy tiểu đoàn, đại đội (`MaDVPhamVi`) | Tổng quan · Danh sách dự kiểm tra · Kết quả (chỉ đơn vị mình, không có nút tính điểm, duyệt) | Tổng quan |
| Phòng ĐT, Ban Giám đốc | Tổng quan · Kết quả (chỉ xem, in) | Tổng quan |
| Khoa QSC | Tổng quan (thẻ Lịch chấm của tôi) | Tổng quan |
| Học viên | Không có thanh bên. Một trang duy nhất: Kết quả của tôi | Kết quả của tôi |

Chi tiết quyền, nút và trang Tổng quan ở mục 5A. Quy tắc: **mục nào không có quyền thì không hiện**, nút nào không có quyền thì không vẽ (không phải vẽ rồi khoá). Router phía máy chủ vẫn kiểm tra lại quyền và trả 403; phía web, URL không được phép thì chuyển về trang mặc định, không hiện trang 403.

**Chế độ Bàn chấm**: không có thanh bên. Thanh trên cố định gồm *Mã bàn · Tên giám khảo · đèn trạng thái mạng · số phiếu chờ gửi*. Dưới là 3 thẻ lớn: **Chấm điểm · Xác nhận (n) · Đồng bộ (n chờ)**. Thẻ Xác nhận và Đồng bộ chỉ hiện với tài khoản tổ trưởng.

---

## 5. Đặc tả từng màn

Mỗi màn ghi: mục đích một dòng, thành phần, ràng buộc, nút chính duy nhất. **Mỗi màn chỉ có một nút chính** (màu xanh đậm); mọi nút khác là nút phụ.

### BC-0 Mở bàn (Dũng)
- Mục đích: đưa máy tính bảng vào trạng thái sẵn sàng chấm, không cần mạng.
- Thành phần: chọn tệp gói danh mục (hoặc tải từ máy chủ nếu có mạng), hiển thị *đợt · bãi · mã bàn · số học viên trong gói*; ô đăng nhập giám khảo (tài khoản Khoa QSC có trong gói).
- Ràng buộc: gói có chữ ký băm, sai băm thì từ chối; giám khảo không thuộc bàn này thì không đăng nhập được.
- Nút chính: **Vào bàn chấm**.

### BC-1 Chấm điểm (Dũng), dùng trên máy tính bảng ngoài trời
- Mục đích: chấm một học viên, mỗi lần đúng một người.
- Bố cục 2 cột như ảnh PR 5 (đã được thích): trái là danh sách học viên của bàn, có ô tìm mã hoặc tên và bộ lọc *Chưa chấm*; phải là phiếu.
- Đầu phiếu: **ảnh thẻ + họ tên + mã HV + đơn vị** cỡ chữ lớn để giám khảo nhìn trước khi chấm (chống nhầm người, điểm hở H2). Nút phụ "Vắng có lý do" (ghi vào danh sách kiểm tra bù, bước 13).
- 7 dòng động tác: tên + khẩu lệnh; **nút chọn nhanh điểm** (10, 9, 8, 7, 6, 5, …) cao tối thiểu 48 px thay cho ô số gõ tay, kèm ô số cho điểm lẻ; ô chọn lỗi chính lọc theo động tác.
- Nút **Chụp ảnh phiếu giấy** (Camera Web API). Có ảnh thì hiện ảnh thu nhỏ và mã băm rút gọn.
- Ràng buộc: `0 ≤ Diem ≤ DiemToiDa` chặn ngay trên ô (không cho gõ 12); thiếu 1 trong 7 điểm thì nút lưu mờ và ghi rõ "còn thiếu: Động tác 5"; hiện ĐTB tạm tính, không hiện tổng cộng dồn gây hiểu nhầm.
- Nút chính: **Lưu phiếu** (lưu cục bộ, trạng thái *Chờ xác nhận*). Sau khi lưu tự chuyển sang học viên chưa chấm kế tiếp.
- Giao diện: nền sáng tương phản cao, chữ tối thiểu 16 px, không dùng chữ xám nhạt (đọc dưới nắng, YC12); dọc và ngang đều dùng được.
- Ghi chú nhỏ cuối phiếu: "AI chấm: hướng phát triển, chưa tích hợp".

### BC-2 Xác nhận phiếu (Dũng)
- Mục đích: tổ trưởng rà và ký số các phiếu trong buổi.
- Thành phần: bảng phiếu *Chờ xác nhận* với cột cảnh báo (thiếu điểm, vượt thang, chưa có ảnh); bấm một dòng mở xem phiếu + ảnh phiếu giấy cạnh nhau để so.
- Ràng buộc: phiếu có cảnh báo hoặc chưa có ảnh thì không chọn được. Xác nhận tính `MaKiemTra` (SHA-256 các trường điểm), ghi `MaCBXacNhan`, `ThoiDiemXacNhan`. Sau xác nhận phiếu bị khoá, muốn sửa phải "Trả lại giám khảo" trước khi xác nhận.
- Nút chính: **Xác nhận các phiếu đã chọn**.

### BC-3 Đồng bộ (Dũng)
- Mục đích: chuyển phiếu đã xác nhận về máy chủ (thay cho bước mang phiếu giấy về Ban Quân huấn).
- Thành phần: số phiếu chờ gửi, đã gửi, xung đột; lần đồng bộ cuối; đèn trạng thái mạng; nhật ký lô gần nhất.
- Ràng buộc: chỉ gửi phiếu *Đã xác nhận*; gửi lại một lô không sinh bản trùng (khoá lô + `MaBam`); mất mạng thì giữ hàng đợi, tự thử lại khi có mạng.
- Nút chính: **Gửi lô ngay**. Có thêm nút phụ "Xuất tệp lô ra USB" để dự phòng khi mạng nội bộ hỏng cả buổi.

### MC-1 Đợt kiểm tra (Lương)
- Mục đích: lập MB01 rút gọn cho một đợt.
- Thành phần: danh sách đợt (trái) và biểu mẫu đợt (phải): số KH, năm học, đợt, từ ngày đến ngày, hạn phúc tra; bảng **Bàn chấm** tham gia đợt (4 dòng, chọn bãi). Phân công giám khảo cho từng bàn làm thủ công như báo cáo (xem 6A.1).
- Phần chỉ thiết kế (lịch theo đơn vị, chỉ tiêu) không hiện ở chế độ thử nghiệm, kể cả dạng nút mờ.
- Nút chính: **Lưu đợt kiểm tra**. Nút phụ: In MB01.

### MC-2 Danh sách dự kiểm tra (Dũng)
- Mục đích: chốt ai được chấm và xuất gói cho bàn chấm.
- Chỉ huy đơn vị thấy đúng đơn vị mình: danh sách học viên lấy sẵn từ `HOCVIEN`, chỉ tick *Vắng* và ghi lý do, không gõ lại tên.
- Trợ lý thấy 6 thẻ `c1`–`c6` với trạng thái *Chưa gửi · Chờ đối chiếu · Sai lệch · Đã chốt*; đối chiếu tự động với quân số (`UNIQUE(SoKH, MaDV)`), sai thì bấm "Trả lại" kèm ghi chú.
- Nút chính (trợ lý, khi 6 đơn vị đã chốt): **Xuất gói danh mục cho bàn chấm**.

### MC-3 Giám sát bàn chấm (Lương)
- Giữ nguyên bố cục ảnh `giam_sat_ban_cham.png` (4 thẻ số + 2 bảng), thêm:
  - Tiến độ đợt: *đã chấm / tổng học viên* theo từng đại đội.
  - Trạng thái bàn có 4 giá trị *Trực tuyến · Ngoại tuyến · Mất kết nối · Hỏng* (xem mục 7).
  - Bảng **Phiếu xung đột** với nút xử lý: giữ phiếu xác nhận sớm hơn, phiếu còn lại chuyển trạng thái *Xung đột* chờ tổ trưởng quyết định.
- Bỏ chữ tên bảng trong tiêu đề (`BANCHAM`, `NHATKY_BAN`) và tên cột kỹ thuật (`MaBan`, `LanDongBoCuoi`): người dùng đọc "Bàn", "Lần đồng bộ cuối".
- Tự làm mới mỗi 30 giây, không có nút chính.

### MC-4 Kết quả đợt (Lương)
- Mục đích: tính điểm, duyệt, in MB03.
- Thanh trên: chọn đợt, chọn đơn vị, ô tìm. Dải trạng thái: *Phiếu đã đồng bộ x/450 · Chưa chấm y · Xung đột z*. Còn xung đột thì không cho tính.
- Bảng: Mã HV, họ tên, đơn vị, 7 cột điểm, ĐTB, xếp loại, trạng thái duyệt. Bấm dòng mở ngăn bên phải xem phiếu gốc + ảnh minh chứng (kiểm tra `MaBamTep` trước khi hiển thị, ghi `NHATKY_TRUYCAP`).
- Nút chính đổi theo trạng thái, **mỗi lúc chỉ một nút**: *Tính ĐTB & xếp loại* → *Duyệt kết quả* → *In MB03*. Sau duyệt, kết quả khoá; nút tính lại không còn.
- Chỉ huy đơn vị, Ban Giám đốc: cùng màn, không có nút chính, chỉ có In.

### MC-5 Kết quả của tôi (Lương)
- Một trang, không thanh bên. Thẻ trên: đợt, ĐTB, xếp loại, bàn chấm, ngày chấm. Bảng 7 động tác với điểm và lỗi chính.
- Khi bật `day-du`: mỗi dòng động tác có nút "Đề nghị phúc tra" (chỉ hiện khi còn trong hạn và chưa phúc tra động tác đó); thẻ "Luyện tập" hiện phiếu nhận xét MB07.
- Không có ô nhập mã học viên: mã lấy từ phiên đăng nhập.

### MC-0 Quản trị
- **Danh mục** (Lương): một bảng có bộ chọn loại danh mục (Học viên, Đơn vị, Cán bộ, Động tác, Lỗi, Xếp loại, Bàn chấm) thay cho 9 trang riêng. Ngày sinh hiện dạng che (`/**/2004`) trừ khi có quyền.
- **Tài khoản & nhật ký** (Lương): người dùng, gán nhóm quyền và `MaDVPhamVi`; nhật ký truy cập.
- **Sao lưu & toàn vẹn** (Lương): sao lưu, phục hồi SQLite; quét `MaKiemTra` của `PHIEUCHAM`, `KETQUA`; kiểm tra chuỗi băm `NHATKY_THAYDOI`; xoá ảnh minh chứng quá `HanLuuTru`.

### Thành phần dùng chung (Lương làm trong PR-00, Dũng chỉ dùng)
`AppShell` (thanh bên + thanh trên), `PageHeader` (tiêu đề + mô tả một dòng + nút chính), `DataTable`, `StatusBadge`, `ConfirmDialog`, `EmptyState`, `RoleGate` (ẩn phần tử theo quyền), `useScope()` (đọc `MaDVPhamVi`). Màu trạng thái thống nhất: xanh lá = đạt, đã xác nhận, trực tuyến; vàng = chờ; đỏ = lỗi, mất kết nối, không đạt; xám = ngoại tuyến hoặc chưa có.

---

## 5A. Đăng nhập, phân quyền và trang Tổng quan (làm trước, Lương phụ trách)

Phần này là cửa vào của mọi màn khác nên làm **đầu tiên**, ngay sau khi khởi tạo repo (6.0). Giữ bố cục `integrated-node-react`: trang đăng nhập đứng riêng, vào trong thì thanh bên tối + thanh trên + thẻ trắng. Không thêm màn nào ngoài 2 thứ: **trang Đăng nhập** và **trang Tổng quan**. Đổi mật khẩu là hộp thoại mở từ tên người dùng ở góc phải, không phải trang.

Trang Tổng quan **không phải màn thừa**: nó thay cho "trang mặc định" ở mục 4 và thay luôn màn "Đợt kiểm tra (chỉ xem)" của Khoa QSC. Mọi ô trên Tổng quan chỉ là con số tóm tắt kèm liên kết sang đúng màn của bước đó (MC-1 đến MC-4). Tổng quan không có biểu mẫu, không sửa được dữ liệu.

### 5A.1. Luồng đăng nhập (chế độ Máy chủ)

```text
[Trang đăng nhập] --POST /api/auth/login--> kiểm tra --> đúng --> đặt cookie phiên --> GET /api/auth/me --> chuyển tới trangMacDinh
                                                 \--> sai ---> tăng SoLanSai, ghi NHATKY_TRUYCAP, báo lỗi chung
```

| Bước | Quy tắc | Bảng v12 dùng |
|---|---|---|
| 1. Tìm tài khoản | Theo `TenDangNhap` (học viên dùng mã HV, cán bộ dùng tên đăng nhập được cấp). Không có tài khoản thì **vẫn chạy một lần PBKDF2 giả** để thời gian trả lời như nhau, không lộ tài khoản nào tồn tại | `NGUOIDUNG` |
| 2. Kiểm tra trạng thái | `TrangThai = 'Ngừng'` → từ chối. `TrangThai = 'Khoá'` (quản trị khoá tay) → từ chối. `KhoaDen > now` → từ chối và báo "Tài khoản tạm khoá đến hh:mm" | `NGUOIDUNG.TrangThai`, `KhoaDen` |
| 3. Băm mật khẩu | **PBKDF2-HMAC-SHA256**, 200.000 vòng (đúng số báo cáo đã ghi ở Phần 11), muối 16 byte ngẫu nhiên lưu ở `Muoi`, khoá 32 byte. Lưu `MatKhauBam` dạng `pbkdf2_sha256$200000$<base64>` để sau này tăng số vòng (khuyến nghị hiện hành của OWASP là 600.000) mà không phải đổi cột. So sánh bằng `crypto.timingSafeEqual` | `MatKhauBam`, `Muoi` |
| 4. Sai mật khẩu | `SoLanSai + 1`. Đủ **5 lần sai liên tiếp** → `KhoaDen = now + 15 phút`, đặt lại `SoLanSai = 0`. Thông báo luôn là "Sai tên đăng nhập hoặc mật khẩu", không nói sai phần nào | `SoLanSai`, `KhoaDen` |
| 5. Đúng mật khẩu | `SoLanSai = 0`, `KhoaDen = NULL`. Đọc vai trò còn hiệu lực: `NGUOIDUNG_VAITRO` có `TuNgay ≤ hôm nay` và (`DenNgay` rỗng hoặc `≥ hôm nay`). Không có vai trò nào còn hiệu lực → từ chối | `NGUOIDUNG_VAITRO` |
| 6. Tạo phiên | Token ký HMAC-SHA256 (khoá trong `.env`, không trong CSDL) chứa `MaND`, `MaVT`, `MaDVPhamVi`, `HoSo`, thời điểm tạo. Gửi bằng cookie `httpOnly`, `SameSite=Strict`, `Path=/api`. Không lưu token trong `localStorage` | – |
| 7. Ghi nhật ký | Mọi lần đăng nhập, đăng xuất, bị khoá, hết phiên đều ghi một dòng: `HanhDong` = `DANG_NHAP`, `DANG_XUAT`, `KHOA_TAM`, `HET_PHIEN`; `KetQua` = `Thành công`/`Thất bại`; `MayTram` = địa chỉ IP máy trạm | `NHATKY_TRUYCAP` |

**Hết hạn phiên**
- Thời hạn token mặc định **60 phút**, đổi được bằng cấu hình `PHIEN_PHUT` trong `.env` (phiên trượt: mỗi lần gọi API hợp lệ thì gia hạn). Dù thao tác liên tục, phiên tối đa **8 giờ** (một ca làm việc).
- Trước khi hết 2 phút hiện dải vàng ở đầu trang "Phiên sắp hết, bấm để tiếp tục". Mọi phản hồi **401** đều đưa về trang đăng nhập với dòng **"Phiên đã hết hạn"** và **giữ đường dẫn đang mở** để đăng nhập xong quay lại đúng chỗ (sửa lỗi bấm lưu xong mới biết hết phiên ở bản cũ).
- Mỗi lần gọi API, máy chủ đọc lại `NGUOIDUNG.TrangThai` và `KhoaDen`: quản trị khoá tài khoản thì phiên đang mở bị cắt ngay ở lần gọi kế tiếp.
- Đổi mật khẩu thành công thì mọi phiên cũ của tài khoản đó hết hiệu lực (so thời điểm tạo token với thời điểm đổi mật khẩu, lưu trong `NGUOIDUNG.ThoiDiemSua` nếu có hoặc cột mới ở migration 014).

**Chống giả mạo yêu cầu**: cookie `SameSite=Strict` + máy chủ kiểm tra tiêu đề `Origin` với các yêu cầu ghi. Mạng nội bộ chạy HTTP thì ghi chú rõ trong báo cáo; nếu có thời gian thì dùng chứng chỉ tự ký.

**Đăng nhập ở chế độ Bàn chấm (BC-0)**: không có máy chủ, nên dùng chính `MatKhauBam`, `Muoi` của giám khảo có trong gói danh mục và kiểm tra bằng WebCrypto (`PBKDF2`, cùng tham số). Đếm sai lưu trong IndexedDB, 5 lần sai khoá 15 phút trên máy đó. Nhật ký đăng nhập tại bàn được gửi về `NHATKY_TRUYCAP` cùng lô đồng bộ. Phần này của Dũng, dùng lại hàm băm chung trong `contracts/`.

**Trang đăng nhập (wireframe)**

```text
┌───────────────────────────────────────────────┐
│  HTTT Điều lệnh cấp Tiểu đoàn · Nhóm 24        │
│  Chế độ: Máy chủ tiểu đoàn   ● Ngoại tuyến OK  │
│                                               │
│  Tên đăng nhập  [__________________]          │
│  Mật khẩu       [__________________] (hiện)   │
│                                               │
│  [        Đăng nhập        ]                  │
│                                               │
│  (vùng lỗi: Sai tên đăng nhập hoặc mật khẩu)  │
│  Học viên đăng nhập bằng mã học viên.          │
└───────────────────────────────────────────────┘
```
Không có "Quên mật khẩu" tự phục vụ (hệ thống ngoại tuyến, không có email): dòng nhỏ "Quên mật khẩu: liên hệ quản trị Phòng Đào tạo".

### 5A.2. Ba nhóm quyền ánh xạ vào v12

`VAITRO` giữ đúng 3 dòng như v12 ghi chú:

| MaVT | TenVT | Ai được gán | Phạm vi (`NGUOIDUNG_VAITRO.MaDVPhamVi`) |
|---|---|---|---|
| VT01 | Học viên | 450 học viên | Đơn vị của học viên; quyền luôn kèm `ChiCuaMinh = 'C'` |
| VT02 | Khoa Quân sự chung | Giám khảo, tổ trưởng, cán bộ hướng dẫn, chủ nhiệm khoa | Rỗng |
| VT03 | Phòng Đào tạo | Trợ lý Ban Quân huấn, trưởng phòng, quản trị, Ban Giám đốc, chỉ huy tiểu đoàn và đại đội | Rỗng = toàn tiểu đoàn; mã `c1`–`c6` hoặc mã tiểu đoàn = chỉ đơn vị đó |

**Chỗ v12 chưa đủ**: `VAITRO_QUYEN` gắn quyền theo vai trò, nên mọi tài khoản VT03 có cùng quyền. Báo cáo lại yêu cầu chỉ huy đơn vị không được tính điểm, Ban Giám đốc chỉ xem, chỉ quản trị mới vào Quản trị. Đề xuất **không thêm vai trò** (giữ 3 nhóm như báo cáo) mà thêm **một cột** vào `NGUOIDUNG_VAITRO`:

```sql
-- database/migrations/014_hoso_nguoidung.sql (Lương viết, Dũng duyệt)
ALTER TABLE NGUOIDUNG_VAITRO ADD COLUMN HoSo TEXT NOT NULL DEFAULT 'MacDinh'
  CHECK (HoSo IN ('MacDinh', 'TroLy', 'QuanTri', 'BanGiamDoc', 'ChiHuy', 'ToTruong'));
ALTER TABLE NGUOIDUNG ADD COLUMN DoiMatKhauLuc TEXT;   -- để cắt phiên cũ sau khi đổi mật khẩu
```

> **Đã chốt (07/12/2026): phương án A**, giữ 3 vai trò, tách bằng cột `HoSo` + `MaDVPhamVi`. Đã loại: B (thêm vai trò con `VT03x`, phải sửa báo cáo) và C (dựa vào `CANBO.ChucVu`, dễ sai). Báo cáo cần bổ sung một dòng ở Bảng 30/từ điển dữ liệu cho cột `NGUOIDUNG_VAITRO.HoSo`.

Quyền thực tế của một người = **quyền của `MaVT` trong `VAITRO_QUYEN`** ∩ **giới hạn của `HoSo`** (bảng cứng trong `backend/src/core/hoso.ts`) ∩ **phạm vi `MaDVPhamVi`**. Vẫn đủ 41 bảng.

**Danh sách `QUYEN`** (mã = `DoiTuong.ThaoTac`, nạp sẵn trong seed):

| MaQuyen | DoiTuong | ThaoTac | VT01 | VT02 | VT03 | Giới hạn theo HoSo (VT03) |
|---|---|---|---|---|---|---|
| `TONGQUAN.XEM` | Tổng quan | Xem | – | ✓ | ✓ | |
| `KEHOACH.XEM` | Kế hoạch | Xem | – | ✓ | ✓ | |
| `KEHOACH.SUA` | Kế hoạch | Thêm, sửa | – | – | ✓ | chỉ `TroLy` |
| `DANHSACH.LAP` | DSDUKIEMTRA | Thêm, sửa | – | – | ✓ | `ChiHuy` (đơn vị mình), `TroLy` |
| `DANHSACH.CHOT` | DSDUKIEMTRA | Đối chiếu, chốt, xuất gói | – | – | ✓ | chỉ `TroLy` |
| `BANCHAM.GIAMSAT` | BANCHAM, NHATKY_BAN | Xem, xử lý xung đột | – | – | ✓ | chỉ `TroLy` |
| `PHIEUCHAM.CHAM` | PHIEUCHAM | Thêm (tại bàn) | – | ✓ | – | |
| `PHIEUCHAM.XACNHAN` | PHIEUCHAM | Xác nhận (tại bàn) | – | ✓ (chỉ `ToTruong`) | – | |
| `KETQUA.XEM` | KETQUA | Xem | ✓ `C` | – | ✓ | `ChiHuy` lọc theo đơn vị |
| `KETQUA.TINH` | KETQUA | Tính, duyệt | – | – | ✓ | chỉ `TroLy` |
| `KETQUA.IN` | KETQUA | In MB03 | – | – | ✓ | `TroLy`, `BanGiamDoc`, `ChiHuy` |
| `MINHCHUNG.XEM` | MINHCHUNG | Xem ảnh | – | – | ✓ | chỉ `TroLy`; mỗi lần xem ghi nhật ký |
| `DANHMUC.XEM` | Danh mục | Xem | – | ✓ | ✓ | |
| `DANHMUC.SUA` | Danh mục | Thêm, sửa | – | – | ✓ | chỉ `QuanTri` |
| `HETHONG.QUANTRI` | NGUOIDUNG, nhật ký, sao lưu | Mọi thao tác | – | – | ✓ | chỉ `QuanTri` |

Phần chỉ thiết kế (phúc tra, luyện tập, báo cáo, DSS) có sẵn mã quyền `PHUCTRA.*`, `LUYENTAP.*`, `BAOCAO.*`, `DSS.XEM` trong seed nhưng không gán khi `HTTT_PHAM_VI=thu-nghiem`.

**Kiểm tra quyền ở máy chủ** (`backend/src/core/auth.ts`):
- `requireAuth`: đọc cookie, kiểm chữ ký, hạn phiên, trạng thái tài khoản.
- `requireQuyen('KETQUA.TINH')`: kiểm quyền đã gộp ở trên, thiếu thì 403 và ghi `NHATKY_TRUYCAP` (`KetQua = 'Thất bại'`).
- `applyScope(sql)`: mọi truy vấn danh sách tự thêm điều kiện `MaDV = :MaDVPhamVi` khi có phạm vi, hoặc `MaHV = :MaHV` khi `ChiCuaMinh = 'C'`. Không route nào tự viết điều kiện lọc riêng.

**Kiểm tra quyền ở giao diện**: `GET /api/auth/me` trả về danh sách quyền đã gộp, `menu` và `trangMacDinh`. Web chỉ dựng thực đơn từ `menu` máy chủ trả về, `RoleGate quyen="KETQUA.TINH"` để ẩn nút. Web **không** tự suy quyền từ tên vai trò.

**Trang mặc định và URL không được phép** (nguyên nhân lỗi 403 của `troly_qh` ở bản cũ: sau đăng nhập web mở cứng một đường dẫn mà vai trò đó không có quyền):
- Máy chủ quyết định `trangMacDinh` cho từng hồ sơ (bảng 5A.3) và trả trong `me`. Web không mã hoá cứng trang nào sau đăng nhập.
- Người dùng mở một URL không thuộc `menu` của mình (gõ tay, liên kết cũ, đường dẫn giữ lại sau khi hết phiên) thì web **chuyển về `trangMacDinh`** kèm thông báo nhỏ "Bạn không có quyền mở trang này", **không hiện trang 403**.
- 403 chỉ còn ở tầng API (để chặn gọi thẳng), giao diện bắt 403 và cũng chuyển về `trangMacDinh`.

### 5A.3. Thực đơn và nút theo từng hồ sơ

| Hồ sơ | Thực đơn (thứ tự) | Nút chính được thấy | Trang mặc định |
|---|---|---|---|
| VT03 · `TroLy` (trợ lý, trưởng phòng) | Tổng quan · Đợt kiểm tra · Danh sách dự kiểm tra · Giám sát bàn chấm · Kết quả | Lưu đợt, Chốt/Trả lại danh sách, Xuất gói, Xử lý xung đột, Tính ĐTB, Duyệt, In MB03, Xem minh chứng | Tổng quan |
| VT03 · `QuanTri` | như `TroLy` + **Quản trị** | thêm: Tạo tài khoản, Mở khoá, Đặt lại mật khẩu, Sao lưu, Quét toàn vẹn, Sửa danh mục | Tổng quan |
| VT03 · `BanGiamDoc` | Tổng quan · Kết quả | In MB03 | Tổng quan |
| VT03 · `ChiHuy` (c1–c6, tiểu đoàn) | Tổng quan · Danh sách dự kiểm tra · Kết quả | Lưu danh sách, Gửi đối chiếu, In MB03 (đơn vị mình) | Tổng quan |
| VT02 (giám khảo, tổ trưởng) trên máy chủ | Tổng quan | Không có (chấm và xác nhận chỉ làm ở chế độ Bàn chấm) | Tổng quan |
| VT01 Học viên | Không có thanh bên | (khi bật `day-du`) Đề nghị phúc tra | Kết quả của tôi (MC-5) |

Mọi hồ sơ đều có ở góc phải: tên, hồ sơ, phạm vi ("Phạm vi: c3" hoặc "Toàn tiểu đoàn"), Đổi mật khẩu, Đăng xuất.

### 5A.4. Trang Tổng quan: wireframe theo hồ sơ

Một trang `/tong-quan`, một API, nội dung đổi theo hồ sơ. Bộ chọn đợt ở đầu trang (mặc định đợt đang mở). Ngày kiểm tra thì tự làm mới mỗi 30 giây, ngày khác thì không.

**a) Trợ lý, trưởng phòng, quản trị (`TroLy`, `QuanTri`)**

```text
┌ Thanh bên ┐┌──────────────────────────────────────────────────────────────────┐
│ Tổng quan ││ Tổng quan · Đợt KH2601 ▾                       Cập nhật 09:42      │
│ Đợt KT    ││ ┌──────────────────────────────────────────────────────────────┐ │
│ Danh sách ││ │ (1)Lập đợt ✓ ─ (2)Danh sách 5/6 ─ (3)Chấm ● ─ (4)Đồng bộ ─ (5)Kết quả│ │
│ Giám sát  ││ │ Việc tiếp theo: Chốt danh sách c4           [ Mở Danh sách ]  │ │
│ Kết quả   ││ └──────────────────────────────────────────────────────────────┘ │
│ Quản trị* ││ [Dự kiểm tra 438] [Đã chấm 212/438] [Bàn trực tuyến 3/4] [Xung đột 1]│
│           ││ ┌ Tiến độ chấm theo đại đội ───────┐┌ Việc chờ xử lý ─────────────┐ │
│           ││ │ c1 ██████████ 73/73              ││ • Danh sách c4 sai lệch  → │ │
│           ││ │ c2 ███████░░░ 51/72              ││ • BAN04 mất kết nối 12'  → │ │
│           ││ │ ...                              ││ • 1 phiếu xung đột       → │ │
│           ││ │ c6 ░░░░░░░░░░ 0/74               ││ • Kết quả chờ duyệt      → │ │
│           ││ └──────────────────────────────────┘└────────────────────────────┘ │
│           ││ ┌ Xếp loại theo đại đội (hiện khi đã tính điểm) ──────────────────┐ │
│           ││ │ cột chồng Giỏi/Khá/Đạt/Không đạt cho c1–c6                     │ │
│           ││ └────────────────────────────────────────────────────────────────┘ │
│           ││ ┌ Hệ thống (chỉ QuanTri) ─────────────────────────────────────────┐ │
│           ││ │ Sao lưu cuối 07/12 18:00 · Quét toàn vẹn: 0 lệch ·              │ │
│           ││ │ Đăng nhập thất bại 24h: 7 · Tài khoản đang khoá: 1     → Quản trị │ │
│           ││ └────────────────────────────────────────────────────────────────┘ │
└───────────┘└──────────────────────────────────────────────────────────────────┘
```

**b) Chỉ huy đơn vị (`ChiHuy`, ví dụ c3)**: cùng khung, bỏ ô bàn chấm, xung đột và khối Hệ thống. Thanh bước chỉ có 3 bước của đơn vị: *Lập danh sách → Chấm → Kết quả*. Ô: Quân số c3, Vắng có lý do, Đã chấm, Tỷ lệ đạt (khi có kết quả). Biểu đồ: xếp loại theo trung đội/lớp của c3. Việc chờ: "Danh sách bị trả lại: thiếu 2 học viên".

**c) Ban Giám đốc (`BanGiamDoc`)**: không có thanh bước và việc chờ. Ô: Dự kiểm tra, Đã chấm, Tỷ lệ đạt toàn tiểu đoàn, Số không đạt. Biểu đồ xếp loại theo đại đội. Nút phụ "In MB03".

**d) Khoa QSC (VT02)**: một thẻ "Lịch chấm của tôi": đợt, ngày, bãi, bàn được phân công, vai trò (giám khảo hay tổ trưởng), danh sách giám khảo cùng bàn; dòng hướng dẫn "Chấm và xác nhận trên máy tính bảng ở chế độ Bàn chấm". Đây là chỗ duy nhất Khoa QSC cần trên máy chủ, nên bỏ màn "Đợt kiểm tra (chỉ xem)" khỏi thực đơn của họ.

**Nguồn dữ liệu từng ô**

| Ô | Cách tính | Bảng |
|---|---|---|
| Thanh bước | Có `KEHOACH` → bước 1 xong; số đơn vị có `DSDUKIEMTRA` đã chốt / 6; có `PHIEUCHAM` → đang chấm; mọi bàn `LanDongBoCuoi` sau giờ kết thúc buổi và không còn phiếu chờ → đồng bộ xong; có `KETQUA` → bước 5, `TrangThaiDuyet` cho biết đã duyệt chưa | `KEHOACH`, `DSDUKIEMTRA`, `PHIEUCHAM`, `BANCHAM`, `KETQUA` |
| Dự kiểm tra | Đếm `CT_DSDUKIEMTRA` có mặt của đợt | `DSDUKIEMTRA`, `CT_DSDUKIEMTRA` |
| Đã chấm | Đếm `MaHV` khác nhau có `PHIEUCHAM` `Đã xác nhận`, `LanKT = 1` | `PHIEUCHAM` |
| Bàn trực tuyến | Đếm `BANCHAM.TrangThai = 'Trực tuyến'` / tổng bàn của đợt | `BANCHAM` |
| Xung đột | Phiếu ở trạng thái/bảng xung đột (mục 7, điểm 3) | `PHIEUCHAM` |
| Tiến độ theo đại đội | Đã chấm / dự kiểm tra, nhóm theo `HOCVIEN.MaDV` lên đại đội | `PHIEUCHAM`, `CT_DSDUKIEMTRA`, `HOCVIEN`, `DONVI` |
| Xếp loại theo đại đội | Đếm `KETQUA.MaXL` theo đại đội | `KETQUA`, `XEPLOAI`, `HOCVIEN`, `DONVI` |
| Việc chờ | Danh sách sai lệch chưa sửa; bàn `Mất kết nối`; phiếu xung đột; `KETQUA` chưa duyệt | như trên + `NHATKY_BAN` |
| Hệ thống | Lần sao lưu cuối (tệp sao lưu), lần quét `MaKiemTra` cuối, đếm `NHATKY_TRUYCAP` thất bại 24 giờ, đếm `NGUOIDUNG` có `KhoaDen > now` hoặc `TrangThai = 'Khoá'` | `NHATKY_TRUYCAP`, `NGUOIDUNG`, `NHATKY_THAYDOI` |
| Lịch chấm của tôi (VT02) | Bàn và vai trò được phân công trong đợt (lưu ở MC-1) | `KEHOACH`, `BANCHAM`, `CANBO` |

Mọi truy vấn đi qua `applyScope`, nên chỉ huy c3 không thể thấy số của c1 dù gọi thẳng API. Biểu đồ dùng Chart.js đóng gói qua npm, không CDN. Khi `HTTT_PHAM_VI=day-du` thì thêm 2 ô: "Đơn phúc tra chờ xét" và "Cảnh báo DSS mới", liên kết sang MC-6 và MC-9.

### 5A.5. API

| Phương thức | Đường dẫn | Quyền | Ghi chú |
|---|---|---|---|
| POST | `/api/auth/login` | công khai | `{tenDangNhap, matKhau}` → đặt cookie, trả `me`. Giới hạn 10 yêu cầu/phút mỗi IP |
| POST | `/api/auth/logout` | đã đăng nhập | Xoá cookie, ghi nhật ký |
| GET | `/api/auth/me` | đã đăng nhập | `{maND, hoTen, maVT, hoSo, maDVPhamVi, quyen[], menu[], trangMacDinh, hetHanLuc}` |
| POST | `/api/auth/doi-mat-khau` | đã đăng nhập | `{matKhauCu, matKhauMoi}`, mật khẩu mới ≥ 8 ký tự, khác mật khẩu cũ; cắt các phiên cũ |
| GET | `/api/tong-quan?soKH=` | `TONGQUAN.XEM` | Một lần gọi trả mọi ô đúng hồ sơ: `{buoc[], chiSo{}, tienDoDaiDoi[], xepLoaiDaiDoi[], viecCho[], heThong?, lichCham?}` |
| GET | `/api/quan-tri/nguoi-dung?q=&maVT=` | `HETHONG.QUANTRI` | Danh sách tài khoản |
| POST | `/api/quan-tri/nguoi-dung` | `HETHONG.QUANTRI` | Tạo tài khoản + gán vai trò, hồ sơ, phạm vi |
| PATCH | `/api/quan-tri/nguoi-dung/:maND` | `HETHONG.QUANTRI` | Đổi trạng thái, vai trò, hồ sơ, phạm vi, `DenNgay`; ghi `NHATKY_THAYDOI` |
| POST | `/api/quan-tri/nguoi-dung/:maND/mo-khoa` | `HETHONG.QUANTRI` | `SoLanSai = 0`, `KhoaDen = NULL` |
| POST | `/api/quan-tri/nguoi-dung/:maND/dat-lai-mat-khau` | `HETHONG.QUANTRI` | Sinh mật khẩu tạm, hiện một lần |
| GET | `/api/quan-tri/nhat-ky-truy-cap?tu=&den=&maND=&ketQua=` | `HETHONG.QUANTRI` | Phân trang |

Mọi lỗi trả cùng một dạng `{maLoi, thongBao}`: `401 HET_PHIEN` (web tự về trang đăng nhập, hiện "Phiên đã hết hạn"), `403 KHONG_CO_QUYEN`, `423 TAI_KHOAN_KHOA`.

### 5A.6. Ai làm, PR nào

| PR | Nhánh | Người | Nội dung | Phụ thuộc | Ước lượng |
|---|---|---|---|---|---|
| 00 | `luong/00-dang-nhap-phan-quyen` | Lương | Migration 014; `core/auth.ts` (PBKDF2, phiên, `requireAuth`, `requireQuyen`, `applyScope`); `core/hoso.ts`; seed `VAITRO`, `QUYEN`, `VAITRO_QUYEN`, tài khoản mẫu cho cả 6 hồ sơ; trang Đăng nhập; `AppShell` dựng thực đơn từ `me.menu`; hộp thoại Đổi mật khẩu; dải cảnh báo hết phiên | 6.0 | 2 ngày |
| 00b | `luong/00b-tong-quan` | Lương | Trang Tổng quan 4 biến thể + `/api/tong-quan`, chạy được trên dữ liệu seed (seed có sẵn vài trăm phiếu chấm mẫu), chưa cần chờ luồng đồng bộ của Dũng | 00 | 1,5 ngày |

Dũng **duyệt** cả hai PR và chịu trách nhiệm phần đăng nhập ngoại tuyến tại bàn (BC-0, PR-04), dùng lại tham số PBKDF2 đã chốt ở PR-00.

Test bắt buộc của PR-00: sai 5 lần thì khoá 15 phút; tài khoản `Khoá` bị cắt phiên ở lần gọi kế tiếp; phiên quá `PHIEN_PHUT` (mặc định 60) phút không thao tác trả 401 và web hiện "Phiên đã hết hạn"; chỉ huy c3 gọi `/api/tong-quan` không thấy số của c1; học viên gọi `/api/ket-qua` chỉ thấy dòng của mình; Ban Giám đốc gọi API tính điểm nhận 403. Mỗi tài khoản mẫu đăng nhập xong vào đúng trang mặc định, **không tài khoản nào gặp 403 sau khi đăng nhập**.

---

## 6. Chia việc và quy trình GitHub

### 6.0. Khởi tạo repo trống (Lương làm trong ngày 1, trước mọi PR)

Repo `trduxng/HTTT` chưa có nhánh `main`, nên chưa mở PR được: commit đầu tiên phải đẩy thẳng lên `main`. Làm một lần, sau đó mới bật bảo vệ nhánh.

1. Commit khởi tạo (đẩy thẳng `main`, chỉ có khung, không có tính năng):
   - `backend/`: Express + better-sqlite3 + TypeScript + vitest, `src/app.ts` (chỉ mount 2 router `serverModules`, `deskModules`), `src/core/` (db, auth, audit, crypto, config, errors), `src/server_modules/`, `src/desk_modules/` để trống. Lấy từ `khung-tam-tham-khao.patch` rồi rà lại, không chép nguyên.
   - `database/schema_v12_sqlite.sql` (tệp schema v12 41 bảng nhóm đã chốt) và `database/seed_data.ts` (450 học viên, 6 đại đội `c1`–`c6`, 7 động tác, 4 bàn chấm).
   - `frontend/`: React + Vite + `vite-plugin-pwa` + Dexie + Chart.js + Tailwind cài cục bộ, `src/shared/`, `src/pages_server/`, `src/pages_desk/` để trống.
   - `contracts/` (2 tệp JSON schema ở mục 6.4), `docs/CONTEXT.md`, `.agents/rules/project-rules.md`, `docs/ai_log/`.
   - `start_all.bat`, `start_ban_cham.bat`, `.gitignore` (bỏ `node_modules/`, `*.db`, `*.db-wal`, `*.db-shm`, thư mục ảnh minh chứng, `.env`), `README.md`.
   - `.github/workflows/ci.yml`: `npm ci`, lint, test, build cho `backend/` và `frontend/`.
2. Bật bảo vệ nhánh `main` trong *Settings → Branches*: bắt buộc PR, 1 người duyệt, CI xanh, cấm force-push.
3. Thêm Dũng làm cộng tác viên có quyền ghi (nếu chưa có).
4. Cân nhắc chuyển repo sang **riêng tư**: repo sẽ chứa schema, khoá thử nghiệm, dữ liệu giả lập học viên. Nếu để công khai thì tuyệt đối không commit `.env`, khoá AES, khoá HMAC hay tệp `.db`.

Từ đây trở đi mọi thay đổi đi qua PR như mục 6.3.

### 6.1. Nguyên tắc phân công

Chi tiết từng PR của từng người (tệp, API, bảng, test, prompt, lịch, điểm bàn giao) ở **mục 6A**.

Chia theo **mô đun của báo cáo (Bảng 35)** để lúc bảo vệ ai cũng chỉ ra được phần mình trong báo cáo (ý này lấy từ kế hoạch của Dũng):

- **Lương** sở hữu **M01, M02, M03, M05, M07, M08 (quản trị)**: khung ứng dụng, đăng nhập, phân quyền, Tổng quan, MC-1, MC-3 Giám sát (ISR-S thuộc M07), MC-4, MC-5, Quản trị đủ 3 thẻ; giai đoạn 2: MC-6 phúc tra, MC-8 báo cáo, MC-9 DSS/ISR.
- **Dũng** sở hữu **M04, M06 và đồng bộ**: sửa schema phiếu chấm (migration 015), MC-2 Danh sách MB02 + xuất gói danh mục (nên một người giữ cả hai đầu của hợp đồng gói), PWA bàn chấm BC-0 đến BC-3, API nhận lô + tín hiệu 60 giây của bàn, minh chứng (TH3), `start_ban_cham.bat`, benchmark KB1–KB5; giai đoạn 2: MC-7 luyện tập.
- Ranh giới giữa hai người là **hai hợp đồng dữ liệu** (mục 6.4): *gói danh mục* (Lương xuất, Dũng đọc) và *lô đồng bộ* (Dũng gửi, máy chủ ghi, Lương đọc để tính điểm).

### 6.2. Sở hữu thư mục (để không đụng nhau)

```text
backend/src/
  app.ts                        # điểm nối 1: mount serverModules + deskModules
  core/                         # chung (Lương tạo ở 6.0): db, auth, hoso, audit, crypto, config
  server_modules/               # Lương: m01_auth, m02_catalog, m03_plan, m05_result_appeal, m07_dss_isr, m08_admin, tong_quan
  desk_modules/                 # Dũng: m04_scoring (MB02, gói, minh chứng), sync (lô, tín hiệu bàn), m06_training
database/
  schema_v12_sqlite.sql         # không sửa tay
  migrations/                   # 014, 017 (Lương); 015, 016 (Dũng); người kia duyệt
  seed_data.ts                  # Lương tạo, Dũng thêm phiếu chấm mẫu
frontend/src/
  App.tsx                       # điểm nối 2: chọn chế độ Máy chủ / Bàn chấm
  shared/                       # Lương: AppShell, DataTable, RoleGate, api, auth
  pages_server/                 # Lương: dang-nhap, tong-quan, dot-kiem-tra, giam-sat, ket-qua, ket-qua-cua-toi, quan-tri
  pages_server/danh-sach/       # Dũng: MC-2
  pages_desk/                   # Dũng: mo-ban, cham-diem, xac-nhan, dong-bo, Dexie db.ts
frontend/public/                # Dũng: manifest, service worker
contracts/                      # Dũng giữ: goi-danh-muc, lo-dong-bo; Lương duyệt
```

Chỉ có **2 điểm nối** (lấy từ kế hoạch của Dũng): `backend/src/app.ts` mount `serverModules` và `deskModules`; `frontend/src/App.tsx` chọn chế độ Máy chủ hoặc Bàn chấm. Ngoài 2 tệp này, mỗi người chỉ sửa trong thư mục của mình. Cần sửa `core/` hay `shared/` thì mở PR riêng, người kia duyệt.

### 6.3. Nhánh, commit, PR

**Nhánh**

| Loại | Mẫu tên | Ví dụ |
|---|---|---|
| Nhánh chính | `main` (bảo vệ: không push thẳng, cần 1 người duyệt, CI xanh) | |
| Nhánh làm việc của Lương | `luong/<số-PR>-<việc>` | `luong/02-dot-kiem-tra-mb01` |
| Nhánh làm việc của Dũng | `dung/<số-PR>-<việc>` | `dung/01-sua-schema-phieu-cham` |
| Sửa gấp sau khi gộp | `fix/<việc>` | `fix/403-sau-dang-nhap` |

Mỗi nhánh tách từ `main` mới nhất, sống tối đa 2–3 ngày, gộp xong thì xoá. Không có nhánh dài hạn riêng cho từng người: nhánh dài hạn là nguồn xung đột lớn nhất khi gộp cuối kỳ.

**Commit**: `<loại>(<phạm vi>): <mô tả tiếng Việt>`, ví dụ `feat(ban-cham): chặn điểm vượt DiemToiDa`, `fix(ket-qua): ẩn nút tính điểm với học viên`. Loại dùng `feat`, `fix`, `refactor`, `test`, `docs`, `chore`.

**PR**
- Tiêu đề giống commit chính. Mô tả có 4 mục: *Bước quy trình*, *Màn hình*, *Cách thử* (tài khoản, thao tác), *Ảnh chụp trước/sau*.
- Người kia duyệt chéo: Lương duyệt PR của Dũng và ngược lại. Duyệt trong ngày.
- Gộp bằng **Squash and merge**. Trước khi xin duyệt: `git fetch origin && git rebase origin/main` trên nhánh của mình rồi chạy lại test.
- CI tối thiểu: `npm run lint`, `npm test` (vitest) ở `backend/` và `frontend/`, `npm run build` ở `frontend/`.

```bash
# Lệnh mẫu cho một việc mới
git switch main && git pull
git switch -c dung/01-sua-schema-phieu-cham
# ... code, commit ...
git fetch origin && git rebase origin/main
git push -u origin dung/01-sua-schema-phieu-cham
# mở PR vào main, gắn người kia duyệt
```

### 6.4. Hai hợp đồng dữ liệu (chốt ở bước 6.0, sau đó không ai sửa một mình)

`contracts/goi-danh-muc.schema.json` (máy chủ → bàn chấm):
`{ phienBan, soKH, maBan, maBai, giamKhao[{maCB, hoTen, matKhauBam, muoi, laToTruong}], dongTac[{maDT, tenDT, khauLenh, diemToiDa, thuTu}], loi[{maLoi, maDT, tenLoi}], hocVien[{maHV, hoTenChe, maDV, anhThe?}], taoLuc, maBam }`

`contracts/lo-dong-bo.schema.json` (bàn chấm → máy chủ):
`{ maLo, maBan, soKH, guiLuc, phieu[{soPhieu, maHV, lanKT, maCB, maCBXacNhan, thoiDiemXacNhan, maKiemTra, chiTiet[{maDT, diem, maLoi}], minhChung{tenTep, maBamTep}}], maBam }`

Máy chủ trả về: `{ nhan: [...soPhieu], xungDot: [...soPhieu], tuChoi: [{soPhieu, lyDo}] }`.

### 6.5. Thứ tự PR và thứ tự gộp

**Giai đoạn 1: chương trình thử nghiệm chạy được (bắt buộc trước buổi bảo vệ)**

| # | Nhánh | Người | Nội dung | Phụ thuộc | Ước lượng |
|---|---|---|---|---|---|
| 00 | `luong/00-dang-nhap-phan-quyen` | Lương | Đăng nhập, phân quyền, `AppShell`, `RoleGate`, thực đơn và trang mặc định theo hồ sơ, cờ `HTTT_PHAM_VI`, thành phần dùng chung (mục 5A.6). **Đã xong, chờ đẩy** | 6.0 | 2 ngày |
| 01 | `dung/01-sua-schema-phieu-cham` | Dũng | Migration 015 sửa lỗ hổng schema v12 (mục 7) + test | 6.0 (làm song song với 00) | 1 ngày |
| 00b | `luong/00b-tong-quan` | Lương | Trang Tổng quan + `/api/tong-quan` (mục 5A.4). **Đã xong, chờ đẩy** | 00 | 1,5 ngày |
| 02 | `luong/02-dot-kiem-tra-mb01` | Lương | MC-1 | 00 | 1 ngày |
| 03 | `dung/03-danh-sach-mb02-goi` | Dũng | MC-2 + `GET /api/desk/package/:maBan` đúng hợp đồng gói | 01, 02 | 1,5 ngày |
| 04 | `dung/04-pwa-mo-ban-cham-diem` | Dũng | Khung PWA (manifest, service worker, Dexie 4 bảng + `GOI_DANHMUC`), BC-0, BC-1 | 03 (trước đó dùng gói mẫu) | 2 ngày |
| 05 | `dung/05-xac-nhan-dong-bo` | Dũng | BC-2, BC-3, `POST /api/sync/batch`, tín hiệu bàn 60 giây, `GET /api/minhchung/:maMC` kiểm băm (TH3) | 04 | 2 ngày |
| 06 | `luong/06-giam-sat-ban-cham` | Lương | MC-3 (đọc `BANCHAM`, `NHATKY_BAN`, phiếu xung đột) | 05 | 1 ngày |
| 07 | `luong/07-ket-qua-mb03` | Lương | MC-4, MC-5 | 01, 05 | 1,5 ngày |
| 08 | `luong/08-quan-tri` | Lương | MC-0 đủ 3 thẻ, quét toàn vẹn TH2, sao lưu | 00 | 1,5 ngày |
| 09a | `luong/09a-https-noi-bo` | Lương | HTTPS nội bộ (mục 10.3), `start_all.bat` tạo chứng chỉ | 00 | 0,5 ngày |
| 09b | `dung/09b-benchmark-ban-cham` | Dũng | `start_ban_cham.bat`, benchmark KB1–KB5, kịch bản demo mục 9 | 05, 07 | 0,5 ngày |

**Giai đoạn 2: phần "chỉ thiết kế" có mã nguồn ẩn (làm khi giai đoạn 1 đã demo trọn vẹn)**

| # | Nhánh | Người | Nội dung | Phụ thuộc | Ước lượng |
|---|---|---|---|---|---|
| 10 | `luong/10-phuc-tra` | Lương | API phúc tra R1–R4 + MC-6, nút đề nghị ở MC-5 | 07 | 1,5 ngày |
| 11 | `dung/11-luyen-tap` | Dũng | API MB06, MB07 + MC-7 | 05 | 1,5 ngày |
| 12 | `luong/12-bao-cao-dss-isr` | Lương | MC-8 (MB08, MB09), MC-9 (QD1–QD6, ISR-I, chọn mẫu đối chứng ISR-R) | 10, 11 | 2 ngày |

Thứ tự gộp vào `main`: **6.0 (đẩy thẳng) → 00 → 01 → 00b → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 09a → 09b**, rồi **10 → 11 → 12**. Hai người làm song song từ ngày 1: Lương đi 00 → 00b → 02 → 06 → 07 → 08, Dũng đi 01 → 03 → 04 → 05 → 09. Điểm hội tụ là PR 05: Lương chỉ tính điểm thật khi lô đồng bộ của Dũng đã vào `main`; trước đó dùng dữ liệu seed.

Giai đoạn 1 khoảng 8,5 ngày (Lương) và 7,5 ngày (Dũng). Giai đoạn 2 thêm khoảng 3,5 và 1,5 ngày.

---

## 6A. Phân việc chi tiết: Lương và Dũng

Mục này là bản giao việc dùng hằng ngày. Mỗi PR ghi đủ: mục tiêu, tệp, màn hình, API, bảng và trigger, điều kiện "xong", test bắt buộc và prompt dán vào Antigravity. Mục 6.5 chỉ còn là bảng tóm tắt.

### 6A.1. Hiện trạng ngày 08/12/2026

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Repo `trduxng/HTTT` | **Vẫn trống** (kiểm tra lúc 08/12: chưa có nhánh nào) | Chờ cấp quyền ghi cho người đẩy code |
| Bước 6.0 khởi tạo + PR-00 + PR-00b của Lương | **Đã làm xong và chạy test**, nằm trong `htttqs/luong_code/httt-luong-pr00.bundle` (3 nhánh nối tiếp) | 37 test backend (`khung`, `dang_nhap`, `tong_quan`) + test frontend; ảnh chụp 7 tài khoản mẫu trong `luong_code/anh_chup/` |
| Đã có sẵn cho Dũng dùng | `core/` (db, auth, hoso, audit, crypto, config, errors), seed 450 HV c1–c6, BAN01–04, KH2601 + KH2502, phiếu chấm mẫu, `contracts/` 2 JSON schema, migration 014, `desk_modules/index.ts` rỗng, `frontend/src/pages_desk/index.tsx` rỗng, `start_all.bat`, `start_ban_cham.bat` | Dũng **không** cần dựng lại khung |
| `POST /api/ket-qua/tinh` | Đang trả 501 "làm ở PR-07" | Lương làm ở PR-07 |

**Đẩy code lên repo trống (việc đầu tiên khi có quyền, Lương làm, khoảng 15 phút).** Bundle tách từ commit Python cũ `5588e27` nên nhánh khởi tạo phải trở thành `main`:

```bash
git clone https://github.com/trduxng/HTTT.git && cd HTTT
git fetch ../luong_code/httt-luong-pr00.bundle \
  luong/00-khoi-tao-node-react:luong/00-khoi-tao-node-react \
  luong/00-dang-nhap-phan-quyen:luong/00-dang-nhap-phan-quyen \
  luong/00b-tong-quan:luong/00b-tong-quan
git push origin luong/00-khoi-tao-node-react:main          # bước 6.0: đẩy thẳng main
git push -u origin luong/00-dang-nhap-phan-quyen luong/00b-tong-quan
```
Sau đó: mở PR-00 (`luong/00-dang-nhap-phan-quyen → main`) và PR-00b (`luong/00b-tong-quan → luong/00-dang-nhap-phan-quyen`, gộp xong PR-00 thì đổi đích sang `main`); bật bảo vệ nhánh `main`; thêm Dũng làm cộng tác viên. Commit tiếp theo trên `main` (qua PR) thay `docs/KE_HOACH.md` trong repo bằng bản mới nhất của file này.

**Đánh số migration.** Bộ chạy migration (`core/db.ts`) chỉ chạy tệp có số **lớn hơn** `PRAGMA user_version`. Vì 014 đã vào trước, migration sửa phiếu chấm của Dũng phải mang số **015**, không phải 013 như bản trước. Quy ước: ai mở PR có migration thì lấy số kế tiếp chưa dùng trên `main`; nếu người kia gộp trước, đổi số khi rebase.

| Số | Người | PR | Nội dung |
|---|---|---|---|
| 014 | Lương | 00 | `HoSo`, `DoiMatKhauLuc` (đã có) |
| 015 | Dũng | 01 | Khoá phiếu chấm, `Xung đột`, `DiemToiDa`, `BANCHAM` 4 trạng thái (mục 7) |
| 016 | Dũng | 03 | `DSDUKIEMTRA.TrangThai`, `GhiChuTraLai` (v12 không có cột trạng thái danh sách) |
| 017 | Lương | 07 | Siết trigger `KETQUA` (phải có `DONPHUCTRA.TrangThai = 'Đã xử lý'`), chặn UPDATE `NHATKY_TRUYCAP` |

**Hai quyết định nhỏ để giữ 41 bảng:**
- *Phân công giám khảo cho bàn* (bước 9) không có bảng trong v12. Giữ đúng báo cáo: việc phân công do Chủ nhiệm Khoa làm thủ công; gói của mỗi bàn chứa **toàn bộ** tài khoản Khoa QSC đang hoạt động (khoảng 10–20 người), ai thực sự chấm ghi ở `PHIEUCHAM.MaCB`, `MaBan`. MC-1 chỉ chọn bàn và bãi cho đợt. "Lịch chấm của tôi" ở Tổng quan lấy từ phiếu đã chấm (đúng như code PR-00b đang làm).
- *Khoá ký lô của từng bàn* không có cột trong `BANCHAM`. Không lưu: máy chủ tính `khoaBan = HMAC(HTTT_KHOA_PHIEN, MaBan + "|" + SoKH)` bằng `kyHmac` trong `core/crypto.ts`, đưa vào gói, bàn dùng để ký lô.

### 6A.2. Lịch làm việc

Giả định bắt đầu khi repo có quyền ghi (08/12). Ô in đậm là điểm bàn giao (6A.3).

| Ngày | Lương | Dũng |
|---|---|---|
| T3 08/12 | Đẩy bundle, mở PR-00, PR-00b, bật bảo vệ nhánh | Clone, chạy `start_all.bat`, đọc `core/`; **duyệt PR-00, PR-00b** (H1) |
| T4 09/12 | PR-02 Đợt kiểm tra (MC-1) | PR-01 migration 015 + test |
| T5 10/12 | PR-08 Quản trị (phần danh mục, tài khoản) | PR-03 Danh sách MB02 (MC-2), migration 016 |
| T6 11/12 | PR-08 (sao lưu, quét toàn vẹn TH2); duyệt PR-01 | PR-03 xuất gói `GET /api/desk/package/:maBan`; **H2: gói chạy được** |
| T7 12/12 | PR-06 Giám sát (MC-3) trên dữ liệu seed | PR-04 khung PWA, Dexie, BC-0 Mở bàn |
| T2 14/12 | PR-07 tính ĐTB, xếp loại, duyệt (MC-4) | PR-04 BC-1 Chấm điểm, chụp và nén ảnh |
| T3 15/12 | PR-07 in MB03, xem phiếu gốc; migration 017 | PR-05 BC-2 Xác nhận, `POST /api/sync/batch` |
| T4 16/12 | PR-09a HTTPS nội bộ; duyệt PR-04 | PR-05 BC-3, tín hiệu bàn, minh chứng TH3; **H3, H4** |
| T5 17/12 | Chạy lại MC-3, MC-4 trên lô thật; **H5** | PR-09b benchmark KB1–KB5, `start_ban_cham.bat` |
| T6 18/12 | Diễn tập mục 9 cùng Dũng, chụp ảnh TH1–TH4, quay video | Diễn tập mục 9, chụp ảnh BC-0 đến BC-3 trên máy tính bảng |
| Từ 21/12 | Giai đoạn 2: PR-10 phúc tra, PR-12 báo cáo DSS/ISR | Giai đoạn 2: PR-11 luyện tập; hỗ trợ PR-12 phần ISR-R |

Khối lượng còn lại giai đoạn 1: Lương khoảng 5,5 ngày, Dũng khoảng 7,5 ngày. Dũng nằm trên đường găng (PR-03 → 04 → 05), nên Lương nhận thêm phần HTTPS (PR-09a) và mọi việc chờ Dũng thì làm trước trên dữ liệu seed.

### 6A.3. Điểm bàn giao giữa hai người

| Mã | Từ → đến | Bàn giao cái gì | Bên nhận cần trước ngày | Nếu trễ thì |
|---|---|---|---|---|
| H1 | Lương → Dũng | `main` có khung, `core/`, seed, `contracts/`, quyền trong `QUYEN` (PR-00 gộp) | 09/12 | Dũng làm PR-01 trên nhánh tách từ bundle, rebase sau |
| H2 | Dũng → Lương | Migration 015 gộp: trạng thái `Xung đột`, UNIQUE `(SoKH, MaHV, LanKT)` | 11/12 | Lương sửa truy vấn đếm xung đột ở `tong_quan/service.ts` (hiện đếm `GROUP BY … HAVING COUNT(*) > 1`, sau 015 phải đếm `TrangThai = 'Xung đột'`) khi 015 vào |
| H3 | Dũng → Lương | API `POST /api/sync/xung-dot/:soPhieu/giai-quyet` và tác vụ đánh dấu bàn `Mất kết nối` (quá 3 chu kỳ 60 giây) | 16/12 | MC-3 hiển thị xung đột ở chế độ chỉ xem |
| H4 | Dũng → Lương | `GET /api/minhchung/:maMC` (kiểm `MaBamTep`, ghi `NHATKY_TRUYCAP`) và hàm `xoaMinhChungHetHan()` xuất từ `desk_modules/m04_scoring/minhchung.ts` | 16/12 | MC-4 ẩn khung ảnh; thẻ Sao lưu ẩn nút dọn ảnh |
| H5 | Dũng → Lương | Lô đồng bộ thật từ 2 máy tính bảng (PR-05 gộp) | 17/12 | Lương kiểm MC-4 trên phiếu mẫu của seed |
| H6 | Lương → Dũng | MC-1 lưu bàn tham gia đợt + `BANCHAM.MaBai` (PR-02 gộp) | 10/12 | Dũng xuất gói với BAN01–04 của seed |
| H7 | Cả hai | Hợp đồng `contracts/*.schema.json`: Dũng sửa, Lương duyệt; có thay đổi thì sửa cả test hợp đồng ở hai phía trong cùng PR | luôn | Không gộp PR làm lệch hợp đồng |

**Quy tắc hằng ngày:** PR mở trước 17h thì người kia duyệt trong tối cùng ngày. Không sửa tệp ngoài thư mục của mình (mục 6.2) trừ 2 điểm nối. Cuối mỗi PR ghi 1–3 dòng vào `docs/ai_log/log_<ten>.md` (prompt đã dùng, lỗi AI làm sai, đã sửa gì) để đưa vào Phụ lục B.

### 6A.4. Phần việc của Lương

Sở hữu: `backend/src/core/`, `backend/src/server_modules/`, `frontend/src/shared/`, `frontend/src/pages_server/` (trừ `danh-sach/`), `database/seed/`, migration 014, 017.

**PR-00, PR-00b (đã xong, chờ đẩy).** Đăng nhập, phân quyền, `AppShell`, đổi mật khẩu, Tổng quan 4 biến thể, Kết quả của tôi. Chi tiết ở mục 5A.

#### PR-02 `luong/02-dot-kiem-tra-mb01` — MC-1 Đợt kiểm tra (1 ngày)
- **Tệp:** `server_modules/m03_plan/{router,service}.ts`, `__tests__/m03_plan.test.ts`, `pages_server/dot-kiem-tra/index.tsx`, một dòng `use()` trong `server_modules/index.ts`.
- **API:**
  - `GET /api/dot-kiem-tra` (`KEHOACH.XEM`): danh sách đợt.
  - `GET /api/dot-kiem-tra/:soKH`: đợt + bàn tham gia.
  - `POST /api/dot-kiem-tra` (`KEHOACH.SUA`): `{soKH, namHoc, dotKT, tuNgay, denNgay, hanPhucTra, dsBan[{maBan, maBai}]}`.
  - `PATCH /api/dot-kiem-tra/:soKH` (`KEHOACH.SUA`): chặn khi đợt đã có phiếu chấm.
  - `GET /api/dot-kiem-tra/:soKH/in`: trang in MB01 (HTML khổ A4, 3 phần đầu, thân, cuối).
- **Bảng:** `KEHOACH` (C, R, U), `BANCHAM` (R, U `MaBai`), `BAIKIEMTRA` (R), `NHATKY_THAYDOI` (ghi qua `ghiThayDoi` mỗi lần sửa).
- **Ràng buộc dùng sẵn của v12:** `UNIQUE(NamHoc, DotKT)`, `CHECK(TuNgay ≤ DenNgay ≤ HanPhucTra)`; bắt lỗi SQLite và trả `409 TRUNG_DOT`, `400 DU_LIEU_SAI` bằng tiếng Việt.
- **Xong khi:** trợ lý tạo, sửa, in được đợt; Khoa QSC và chỉ huy không thấy mục thực đơn này; phần lịch, chỉ tiêu không hiện ở `thu-nghiem`.
- **Test:** trùng năm học + đợt → 409; hạn phúc tra trước ngày kết thúc → 400; chỉ huy `POST` → 403; sửa đợt đã có phiếu → 409; sửa đợt ghi một dòng `NHATKY_THAYDOI` có `MaBamChuoi` hợp lệ.
- **Prompt:**
  > "Đọc `docs/KE_HOACH.md` mục 5 (MC-1) và 6A.4 PR-02. Trên nhánh `luong/02-dot-kiem-tra-mb01`, viết `backend/src/server_modules/m03_plan` đúng các API đã liệt kê, dùng `requireAuth`, `requireQuyen`, `ghiThayDoi` có sẵn trong `core/`, không sửa `core/`. Viết test vitest + supertest đủ 5 trường hợp trong mục Test. Giao diện `frontend/src/pages_server/dot-kiem-tra`: danh sách đợt bên trái, biểu mẫu bên phải, một nút chính 'Lưu đợt kiểm tra', nút phụ 'In MB01'. Không CDN, nhãn tiếng Việt, không hiện tên cột."

#### PR-08 `luong/08-quan-tri` — MC-0 Quản trị (1,5 ngày)
- **Tệp:** `server_modules/m02_catalog/`, `server_modules/m08_admin/`, `pages_server/quan-tri/{danh-muc,tai-khoan,sao-luu}/`.
- **API:**
  - Danh mục: `GET /api/danh-muc/:loai`, `POST /api/danh-muc/:loai`, `PATCH /api/danh-muc/:loai/:ma` với `loai ∈ hoc-vien, don-vi, can-bo, dong-tac, loi, xep-loai, ban-cham`. Xem: `DANHMUC.XEM`; sửa: `DANHMUC.SUA`.
  - Tài khoản và nhật ký: các API `/api/quan-tri/nguoi-dung…`, `/api/quan-tri/nhat-ky-truy-cap` ở mục 5A.5.
  - Toàn vẹn: `POST /api/quan-tri/quet-toan-ven` trả danh sách phiếu, kết quả có `MaKiemTra` lệch (TH2); `GET /api/quan-tri/nhat-ky-thay-doi` kèm kết quả `kiemChuoiThayDoi()`.
  - Sao lưu: `POST /api/quan-tri/sao-luu` (dùng `db.backup()` của better-sqlite3 ra `backend/data/sao-luu/httt-YYYYMMDD-HHmm.db`), `GET /api/quan-tri/sao-luu`. Phục hồi **không** làm qua web: script `npm run phuc-hoi -- <tệp>` chạy khi máy chủ dừng.
  - Dọn ảnh hết hạn: `POST /api/quan-tri/minh-chung/don-dep` gọi `xoaMinhChungHetHan()` của Dũng (H4).
- **Bảng:** K01–K05 (`DM_NGANH`, `DM_CAPBAC`, `DONVI`, `HOCVIEN`, `CANBO`, `BAIKIEMTRA`, `DONGTAC`, `LOIDONGTAC`, `XEPLOAI`, `BANCHAM`), `NGUOIDUNG`, `NGUOIDUNG_VAITRO`, `NHATKY_TRUYCAP`, `NHATKY_THAYDOI`; đọc `PHIEUCHAM`, `CT_PHIEUCHAM`, `KETQUA` để quét.
- **Quy tắc dữ liệu:** `HOCVIEN.NgaySinhMaHoa` ghi bằng `maHoaAes`, chỉ `QuanTri` thấy ngày sinh đầy đủ, còn lại hiện `/**/2004`; `MaGiaDanh` sinh bằng `maGiaDanh()`; không cho xoá danh mục đã được tham chiếu, chỉ chuyển "Ngừng dùng".
- **Xong khi:** 3 thẻ hoạt động; chỉ `QuanTri` thấy; mỗi thay đổi danh mục, tài khoản ghi `NHATKY_THAYDOI`.
- **Test:** TH2 (trong test tạm `DROP TRIGGER`, sửa `CT_PHIEUCHAM.Diem` bằng SQL thô, chạy quét → đúng 1 phiếu lệch); sửa một dòng `NHATKY_THAYDOI` bằng SQL thô → `kiemChuoiThayDoi` báo dòng lỗi; `troly_qh` gọi API quản trị → 403; sao lưu tạo tệp mở được và có đủ 41 bảng; học viên mới có `NgaySinhMaHoa` khác chuỗi gốc.
- **Prompt:**
  > "Đọc `docs/KE_HOACH.md` mục 5 (MC-0), 5A.5 và 6A.4 PR-08. Viết `server_modules/m02_catalog` và `m08_admin` đúng API đã liệt kê, dùng `maHoaAes`, `maGiaDanh`, `ghiThayDoi`, `kiemChuoiThayDoi`, `maKiemTraPhieu`, `maKiemTraKetQua` trong `core/`. Giao diện `pages_server/quan-tri` một trang 3 thẻ, danh mục là một bảng có bộ chọn loại. Viết đủ 5 test trong mục Test, trong đó TH2 phải tạm xoá trigger trong test để mô phỏng sửa ngầm."

#### PR-06 `luong/06-giam-sat-ban-cham` — MC-3 Giám sát (1 ngày)
- **Tệp:** `server_modules/m07_dss_isr/giam_sat.ts` + router, `pages_server/giam-sat/`.
- **API:** `GET /api/giam-sat?soKH=` (`BANCHAM.GIAMSAT`) trả `{ban[{maBan, maBai, trangThai, lanDongBoCuoi, soChoDongBo}], nhatKy[], tienDoDaiDoi[], xungDot[]}`. Nút "Giữ phiếu này" gọi API của Dũng `POST /api/sync/xung-dot/:soPhieu/giai-quyet` (H3).
- **Bảng:** đọc `BANCHAM`, `NHATKY_BAN`, `PHIEUCHAM`, `CT_DSDUKIEMTRA`, `HOCVIEN`, `DONVI`. **Không ghi** trạng thái bàn (việc của tác vụ đồng bộ của Dũng).
- **Xong khi:** bố cục giống ảnh `giam_sat_ban_cham.png`, thêm tiến độ theo đại đội, 4 màu trạng thái (Trực tuyến xanh, Ngoại tuyến xám, Mất kết nối đỏ, Hỏng đỏ đậm), tự làm mới 30 giây, nhãn không còn tên bảng, tên cột.
- **Test:** chỉ `TroLy`, `QuanTri` gọi được; tiến độ c1 đúng bằng số phiếu đã xác nhận / số dự kiểm tra trên seed; bàn có `TrangThai = 'Ngoại tuyến'` trả đúng giá trị (cần migration 015).
- **Prompt:**
  > "Đọc `docs/KE_HOACH.md` mục 5 (MC-3) và 6A.4 PR-06, xem ảnh `giam_sat_ban_cham.png`. Viết `GET /api/giam-sat` trong `server_modules/m07_dss_isr`, chỉ đọc, mọi truy vấn qua `applyScope`. Giao diện giữ bố cục 4 thẻ số + 2 bảng, thêm khối tiến độ 6 đại đội và bảng phiếu xung đột có nút 'Giữ phiếu này' gọi `POST /api/sync/xung-dot/:soPhieu/giai-quyet`."

#### PR-07 `luong/07-ket-qua-mb03` — MC-4 Kết quả đợt (1,5 ngày)
- **Tệp:** `server_modules/m05_result_appeal/{router,service,in_mb03}.ts`, `database/migrations/017_siet_ketqua.sql`, `pages_server/ket-qua/`.
- **API:**
  - `POST /api/ket-qua/tinh` (`KETQUA.TINH`, thay 501): `{soKH}`. Lấy phiếu `Đã xác nhận`, `LanKT` lớn nhất của mỗi học viên; ĐTB = trung bình 7 điểm, làm tròn 2 chữ số; `MaXL` theo `XEPLOAI` (`DiemTu ≤ ĐTB < DiemDen`); `PhaiKTLai = 1` nếu Không đạt; `MaKiemTra = maKiemTraKetQua(...)`; ghi `KETQUA` trạng thái `Chờ duyệt` trong một giao dịch. Từ chối `409` nếu còn phiếu `Xung đột`, còn bàn chưa gửi lô cuối, hoặc đợt đã duyệt.
  - `POST /api/ket-qua/duyet` (`KETQUA.TINH`): chuyển `Đã duyệt`, ghi `NgayDuyet`, `MaCBDuyet`.
  - `GET /api/ket-qua?soKH=&maDV=&q=` (đã có, thêm lọc và 7 cột điểm).
  - `GET /api/ket-qua/:soKH/:maHV/phieu`: phiếu gốc 7 điểm + `maMC` để gọi API ảnh của Dũng (`MINHCHUNG.XEM`).
  - `GET /api/ket-qua/:soKH/in?maDV=` (`KETQUA.IN`): MB03 A4.
- **Bảng:** `KETQUA` (C, U), `PHIEUCHAM`, `CT_PHIEUCHAM`, `XEPLOAI`, `HOCVIEN`, `DONVI` (R). Trigger liên quan: `trg_block_update_ketqua_daduyet`, `trg_block_delete_ketqua_daduyet` (siết thêm ở 017).
- **Xong khi:** nút chính đổi theo trạng thái *Tính → Duyệt → In*; sau duyệt không còn nút tính; chỉ huy, Ban Giám đốc chỉ thấy In; ngăn bên phải hiện ảnh phiếu khi H4 đã có.
- **Test:** ĐTB biên 8,50 → Giỏi, 4,99 → Không đạt; còn xung đột → 409; tính lại sau duyệt → 409; TH1: `UPDATE KETQUA` đã duyệt bằng SQL thô bị trigger chặn; sau 017, có phiếu trả lời `Điều chỉnh` nhưng đơn chưa `Đã xử lý` vẫn bị chặn; chỉ huy c3 không thấy dòng c1; Ban Giám đốc gọi tính → 403.
- **Prompt:**
  > "Đọc `docs/KE_HOACH.md` mục 5 (MC-4), mục 7 (ghi chú trigger KETQUA) và 6A.4 PR-07. Thay 501 ở `POST /api/ket-qua/tinh` bằng cách tính đã mô tả, thêm các API duyệt, xem phiếu, in MB03, viết migration `017_siet_ketqua.sql`. Giao diện `pages_server/ket-qua`: bảng 7 cột điểm, ĐTB, xếp loại, trạng thái; mỗi lúc một nút chính. Viết đủ 7 test trong mục Test."

#### PR-09a `luong/09a-https-noi-bo` — HTTPS trong mạng nội bộ (0,5 ngày)
- **Tệp:** `core/config.ts` (biến `HTTPS_CERT`, `HTTPS_KEY`), `backend/src/index.ts`, `start_all.bat`, `docs/CAI_DAT_MAY_TINH_BANG.md`.
- **Xong khi:** `start_all.bat` tạo chứng chỉ tự ký bằng `mkcert` (tệp `mkcert.exe` để sẵn trong `tools/`, không tải mạng) nếu chưa có, máy chủ chạy `https://<IP>:3443`; tài liệu 1 trang hướng dẫn cài chứng chỉ gốc lên Android và iPad.
- **Test:** khởi động có và không có chứng chỉ; cookie phiên thêm cờ `Secure` khi chạy HTTPS.

#### Giai đoạn 2 của Lương (từ 21/12)
- **PR-10 `luong/10-phuc-tra`** (1,5 ngày): `server_modules/m05_result_appeal/phuc_tra.ts`; API `POST /api/phuc-tra/don` (học viên, `ChiCuaMinh`), `GET /api/phuc-tra/don`, `POST /api/phuc-tra/don/:soDon/xet` (áp R1–R4: quá `HanPhucTra`, chưa xác nhận đơn vị, không có kết quả, động tác đã phúc tra), `POST /api/phuc-tra/don/:soDon/phieu-tra-loi` (MB05, cập nhật `KETQUA` qua `ghiThayDoi`); bảng `DONPHUCTRA`, `CT_DONPHUCTRA`, `PHIEUTRALOI`, `CT_PHIEUTRALOI`, `KETQUA`. Chấm lại dùng BC-1 ở chế độ phúc tra (Dũng thêm cờ ở PR-11). Test: 4 quy tắc R1–R4, giám khảo phúc tra trùng người chấm lần 1 → 409, kết quả cập nhật làm `MaKiemTra` mới khớp.
- **PR-12 `luong/12-bao-cao-dss-isr`** (2 ngày): MC-8 (MB08 từ `KETQUA`, `DONPHUCTRA`; MB09 từ `PHIEUDANGKY`, `PHIEUNHANXET`), MC-9 (QD1–QD6 so `CHITIEU_HUANLUYEN`, `KEHOACH_LUYENTAP` với thực tế, sinh `CANHBAO` theo `QUYTAC_CANHBAO`; ISR-I tính `PHANTICH_TONGHOP`; ISR-R chọn 5% phiếu + phiếu lệch > 2 độ lệch chuẩn vào `DOICHUNG`). Tất cả ẩn khi `thu-nghiem`, máy chủ trả 404.

### 6A.5. Phần việc của Dũng

Sở hữu: `backend/src/desk_modules/`, `frontend/src/pages_desk/`, `frontend/src/pages_server/danh-sach/`, `frontend/public/` (manifest, service worker), `contracts/`, migration 015, 016, `start_ban_cham.bat`, `backend/scripts/benchmark/`.

Dùng lại từ `core/` (không sửa): `getDb`, `requireAuth`, `requireQuyen`, `applyScope`, `ghiTruyCap`, `ghiThayDoi`, `sha256`, `kyHmac`, `maKiemTraPhieu`, `kiemMatKhau`, `ApiError`, `duLieuSai`, `khongCoQuyen`, `nowIso`. Cần thêm gì vào `core/` thì mở PR riêng nhỏ, Lương duyệt.

#### PR-01 `dung/01-sua-schema-phieu-cham` — migration 015 (1 ngày)
- **Tệp:** `database/migrations/015_khoa_phieu_cham.sql`, `backend/src/__tests__/schema_015.test.ts`.
- **Nội dung:** đúng 6 điểm ở mục 7. Vì cần thêm `'Xung đột'` vào CHECK của `PHIEUCHAM.TrangThai` và `'Ngoại tuyến'` vào `BANCHAM.TrangThai`, hai bảng này phải **dựng lại** (SQLite không sửa được CHECK): đầu tệp ghi `PRAGMA foreign_keys = OFF;` (bộ chạy migration nhận diện dòng này), tạo `PHIEUCHAM_moi`, chép dữ liệu, xoá bảng cũ, đổi tên, tạo lại chỉ mục và **mọi** trigger của bảng (trigger cũ mất khi xoá bảng). UNIQUE dùng chỉ mục một phần: `CREATE UNIQUE INDEX ux_phieucham_kh_hv_lan ON PHIEUCHAM(SoKH, MaHV, LanKT) WHERE TrangThai <> 'Xung đột'`. Trigger phiếu đã xác nhận (mục 7) bổ sung: cho phép chuyển `'Xung đột' → 'Chưa xác nhận'` khi tổ trưởng chọn giữ phiếu.
- **Xong khi:** chạy `npm run seed` từ đầu và chạy migration trên CSDL seed cũ đều qua; số dòng `PHIEUCHAM`, `CT_PHIEUCHAM`, `MINHCHUNG` giữ nguyên; `PRAGMA foreign_key_check` rỗng; test cũ của Lương vẫn xanh.
- **Test:** 6 nhóm test ở mục 7 (đã chạy thử SQL trên v12) + giữ nguyên dữ liệu sau khi dựng lại bảng + `PRAGMA integrity_check = ok`.
- **Prompt:**
  > "Đọc `docs/KE_HOACH.md` mục 7 và 6A.5 PR-01, đọc `database/schema_v12_sqlite.sql` và `backend/src/core/db.ts` (migration chạy theo `user_version`). Viết `database/migrations/015_khoa_phieu_cham.sql`: dựng lại `PHIEUCHAM`, `BANCHAM` để thêm giá trị CHECK, tạo lại toàn bộ chỉ mục và trigger, thêm 3 trigger `CT_PHIEUCHAM`, trigger giới hạn `DiemToiDa`, chỉ mục UNIQUE một phần. Viết test vitest cho từng điểm ở mục 7 và test giữ nguyên số dòng sau migration. Không sửa `core/` và schema v12."

#### PR-03 `dung/03-danh-sach-mb02-goi` — MC-2 Danh sách + gói danh mục (1,5 ngày)
- **Tệp:** `desk_modules/m04_scoring/{danh_sach,goi}.ts` + router, `database/migrations/016_trangthai_danhsach.sql`, `pages_server/danh-sach/`, `__tests__/danh_sach.test.ts`, `__tests__/goi.test.ts`.
- **Migration 016:** `ALTER TABLE DSDUKIEMTRA ADD COLUMN TrangThai TEXT NOT NULL DEFAULT 'Nháp' CHECK (TrangThai IN ('Nháp','Chờ đối chiếu','Trả lại','Đã chốt'))` và `GhiChuTraLai TEXT`.
- **API:**
  - `GET /api/danh-sach?soKH=` (`DANHSACH.LAP`): trợ lý thấy 6 đại đội và trạng thái; chỉ huy chỉ thấy đơn vị mình (`applyScope`).
  - `POST /api/danh-sach` `{soKH, maDV}`: tạo từ `HOCVIEN` của đơn vị, mọi người `Dự kiểm tra`, `QuanSo` = số học viên.
  - `PATCH /api/danh-sach/:soDS/hoc-vien/:maHV` `{trangThai, lyDoVang}` (chỉ khi `Nháp` hoặc `Trả lại`).
  - `POST /api/danh-sach/:soDS/gui` (chỉ huy) → `Chờ đối chiếu`.
  - `POST /api/danh-sach/:soDS/tra-lai` `{ghiChu}`, `POST /api/danh-sach/:soDS/chot` (`DANHSACH.CHOT`). Chốt tự đối chiếu: học viên thuộc đúng đơn vị, không trùng đơn vị khác trong cùng đợt, `QuanSo` khớp.
  - `GET /api/desk/package/:maBan?soKH=` (`DANHSACH.CHOT`): chỉ khi 6 đơn vị đã chốt; trả JSON đúng `contracts/goi-danh-muc.schema.json`: học viên dự kiểm tra (họ tên che một phần, không ngày sinh), 7 động tác, lỗi, giám khảo Khoa QSC (`MatKhauBam`, `Muoi`, `laToTruong` từ `HoSo = 'ToTruong'`), `khoaBan`, `maBam = sha256` toàn gói. Ghi `NHATKY_TRUYCAP` "XUAT_GOI".
- **Bảng:** `DSDUKIEMTRA`, `CT_DSDUKIEMTRA` (C, R, U), `HOCVIEN`, `DONVI`, `DONGTAC`, `LOIDONGTAC`, `CANBO`, `NGUOIDUNG`, `NGUOIDUNG_VAITRO` (R).
- **Xong khi:** chỉ huy c3 lập, đánh dấu vắng, gửi; trợ lý trả lại hoặc chốt; khi đủ 6 đơn vị thì nút "Xuất gói danh mục cho bàn chấm" hiện và tải được tệp `.json`.
- **Test:** chỉ huy c3 sửa danh sách c1 → 403; vắng không có lý do → 400 (CHECK của v12); sửa danh sách đã chốt → 409; xuất gói khi mới 5/6 đơn vị chốt → 409; gói hợp lệ theo JSON schema (dùng `ajv`); gói không chứa `NgaySinhMaHoa`; `maBam` đổi khi đổi 1 học viên.
- **Prompt:**
  > "Đọc `docs/KE_HOACH.md` mục 5 (MC-2), 6.4, 6A.1 (khoá bàn, phân công) và 6A.5 PR-03. Viết migration 016, `desk_modules/m04_scoring` với các API danh sách và `GET /api/desk/package/:maBan`, đăng ký trong `desk_modules/index.ts`. Kiểm gói bằng `ajv` theo `contracts/goi-danh-muc.schema.json`. Giao diện `pages_server/danh-sach`: trợ lý thấy 6 thẻ c1–c6 có trạng thái, chỉ huy thấy danh sách đơn vị mình với ô 'Vắng' và lý do. Viết đủ 7 test."

#### PR-04 `dung/04-pwa-mo-ban-cham-diem` — PWA, BC-0, BC-1 (2 ngày)
- **Tệp:** `frontend/vite.config.ts` (chỉ khối `VitePWA`, báo Lương), `frontend/public/manifest.webmanifest`, `pages_desk/{db.ts, mo-ban/, cham-diem/, anh.ts, matkhau.ts}`, `pages_desk/__tests__/`.
- **IndexedDB (Dexie, tên `httt-ban-cham`):** `GOI_DANHMUC` (gói đang dùng), `PHIEUCHAM`, `CT_PHIEUCHAM`, `MINHCHUNG` (ảnh dạng Blob + `MaBamTep`), `HANGDOI_DONGBO`, `NHATKY_DANGNHAP`. Gọi `navigator.storage.persist()` khi mở bàn.
- **BC-0:** nạp gói (tải từ máy chủ khi có mạng hoặc chọn tệp), kiểm `maBam`; đăng nhập giám khảo bằng WebCrypto PBKDF2 200.000 vòng so với `matKhauBam` trong gói; sai 5 lần khoá 15 phút trên máy.
- **BC-1:** như đặc tả mục 5: danh sách học viên + tìm; nút điểm lớn ≥ 48 px; chặn `0 ≤ điểm ≤ diemToiDa` ngay ô nhập; thiếu điểm thì nút lưu mờ và ghi rõ động tác thiếu; chụp ảnh qua `getUserMedia`, dự phòng `<input type="file" capture="environment">`; nén về cạnh dài 1600 px, JPEG 0,8; băm SHA-256 bằng `crypto.subtle.digest`; lưu phiếu `Chưa xác nhận`, `SoPhieu = MaBan-yyyymmdd-NNNN`, `DaDongBo = 0`; nút phụ "Vắng có lý do".
- **Xong khi:** tắt mạng, tải lại trang vẫn mở được (service worker), đăng nhập được, chấm được 3 học viên, dữ liệu còn sau khi tắt mở trình duyệt; chạy được trên máy tính bảng khổ 820 × 1180 ở cả hai chiều xoay.
- **Test:** đăng nhập đúng/sai với gói mẫu (WebCrypto trong jsdom có sẵn từ Node 20); nhập 11 với `diemToiDa = 10` bị chặn; thiếu 1 điểm không lưu được; ảnh sau nén < 500 KB và băm khớp khi băm lại; số phiếu không trùng giữa 2 bàn.
- **Prompt:**
  > "Đọc `docs/KE_HOACH.md` mục 5 (BC-0, BC-1), 5A.1 (đăng nhập tại bàn), 10.3 và 6A.5 PR-04, xem ảnh `ban_cham_may_tinh_bang.png` để giữ bố cục 2 cột. Trong `frontend/src/pages_desk` dựng PWA ngoại tuyến bằng `vite-plugin-pwa` + Dexie với các bảng đã liệt kê; BC-0 nạp gói theo `contracts/goi-danh-muc.schema.json`, đăng nhập bằng WebCrypto PBKDF2 200.000 vòng; BC-1 chấm 7 động tác với nút điểm lớn, chặn vượt `diemToiDa`, chụp và nén ảnh rồi băm SHA-256. Không CDN, chữ tối thiểu 16 px, tương phản cao. Viết đủ 5 test."

#### PR-05 `dung/05-xac-nhan-dong-bo` — BC-2, BC-3, API đồng bộ (2 ngày)
- **Tệp:** `pages_desk/{xac-nhan,dong-bo}/`, `desk_modules/sync/{router,service,tin_hieu}.ts`, `desk_modules/m04_scoring/minhchung.ts`, `__tests__/sync.test.ts`, `__tests__/minhchung.test.ts`.
- **BC-2:** bảng phiếu `Chờ xác nhận` có cột cảnh báo; chỉ tài khoản `laToTruong` và khác người chấm mới xác nhận; xác nhận tính `MaKiemTra` theo đúng công thức `maKiemTraPhieu` (chép công thức sang phía trình duyệt, có test so khớp hai phía), đưa vào `HANGDOI_DONGBO`.
- **BC-3:** nút "Gửi lô ngay", tự gửi lại mỗi 60 giây khi có mạng (thử lại lùi dần), "Xuất tệp lô ra USB"; hiển thị phản hồi `nhan`, `xungDot`, `tuChoi`.
- **API:**
  - `POST /api/sync/batch` (xác thực bằng chữ ký `X-Ban-Chu-Ky = HMAC(khoaBan, thân lô)`, không dùng cookie): kiểm lô theo `contracts/lo-dong-bo.schema.json`; ảnh gửi dạng multipart, ghi vào `backend/data/minh-chung/<SoKH>/<SoPhieu>.jpg.enc` (mã hoá AES bằng khoá trong `.env`), so `sha256` với `maBamTep`; ghi trong **một giao dịch** theo thứ tự ở cuối mục 7; phiếu trùng `(SoKH, MaHV, LanKT)` thì giữ phiếu xác nhận sớm hơn, phiếu kia vào `Xung đột`; phiếu đã có `KETQUA` đã duyệt thì từ chối; gửi lại cùng `maLo` không sinh bản trùng; cập nhật `BANCHAM.LanDongBoCuoi`; trả `{nhan, xungDot, tuChoi}`.
  - `POST /api/sync/tin-hieu` (cùng chữ ký): `{maBan, soChoDongBo}` mỗi 60 giây → ghi `NHATKY_BAN`, đặt `BANCHAM.TrangThai = 'Trực tuyến'`. Tác vụ nền mỗi 60 giây: bàn đang `Trực tuyến` quá 3 chu kỳ không có tín hiệu → `Mất kết nối`. Bàn chủ động báo "bắt đầu chấm không mạng" → `Ngoại tuyến`.
  - `POST /api/sync/xung-dot/:soPhieu/giai-quyet` (`BANCHAM.GIAMSAT`): giữ một phiếu, phiếu kia giữ `Xung đột` kèm ghi `NHATKY_THAYDOI` (H3).
  - `GET /api/minhchung/:maMC` (`MINHCHUNG.XEM`): giải mã, băm lại, lệch `MaBamTep` → `409 TRAO_ANH` (TH3); mỗi lần xem ghi `NHATKY_TRUYCAP` (H4).
  - Hàm `xoaMinhChungHetHan()` xoá tệp ảnh quá `HanLuuTru`, giữ dòng `MINHCHUNG` (H4).
- **Bảng:** `PHIEUCHAM`, `CT_PHIEUCHAM`, `MINHCHUNG` (C), `BANCHAM` (U), `NHATKY_BAN` (C), `NHATKY_TRUYCAP`, `NHATKY_THAYDOI` (C). Trigger chạm tới: toàn bộ trigger của migration 015.
- **Xong khi:** 2 máy tính bảng chấm cùng lúc, một máy rút mạng giữa chừng, cắm lại thì lô tự gửi; máy chủ đủ phiếu, không trùng; MC-3 của Lương thấy trạng thái bàn đổi đúng.
- **Test:** chữ ký sai → 401; lô gửi 2 lần → lần 2 không thêm dòng; 2 bàn cùng học viên → 1 `Xung đột`; ảnh bị sửa 1 byte trên đĩa → `GET /api/minhchung` trả 409 (TH3); lô có phiếu thiếu 1 động tác → `tuChoi`; quá 180 giây không có tín hiệu → `Mất kết nối`; 4 luồng × 30 phiếu song song không lỗi khoá CSDL (KB4).
- **Prompt:**
  > "Đọc `docs/KE_HOACH.md` mục 5 (BC-2, BC-3), mục 7 (thứ tự ghi trong giao dịch), 6.4, 6A.3 (H3, H4) và 6A.5 PR-05. Viết `desk_modules/sync` và `m04_scoring/minhchung.ts` đúng các API đã liệt kê, xác thực lô bằng HMAC `khoaBan`, ghi một giao dịch better-sqlite3, ảnh mã hoá AES và kiểm SHA-256. Giao diện `pages_desk/xac-nhan` và `pages_desk/dong-bo`. Viết đủ 7 test, trong đó TH3 sửa 1 byte tệp ảnh rồi gọi API."

#### PR-09b `dung/09b-benchmark-ban-cham` — benchmark và chạy bàn chấm (0,5 ngày)
- **Tệp:** `backend/scripts/benchmark/kb1_kb5.ts`, `start_ban_cham.bat` (phục vụ bản build PWA ở `http://localhost:3001` cho laptop), `docs/ket_qua_benchmark.md`.
- **Xong khi:** chạy lại được 5 kịch bản KB1–KB5 của Bảng 45 trên 500 phiếu, in bảng thời gian; số liệu ghi vào `docs/ket_qua_benchmark.md` để cập nhật báo cáo nếu lệch.

#### Giai đoạn 2 của Dũng (từ 21/12)
- **PR-11 `dung/11-luyen-tap`** (1,5 ngày): `desk_modules/m06_training/`; API `PHIEUDANGKY` (MB06, chỉ huy lập theo đơn vị, ưu tiên học viên Không đạt), `PHIEUNHANXET` (MB07, cán bộ hướng dẫn lập); màn MC-7 trong `pages_server/luyen-tap/` (2 thẻ); cờ chế độ "Phúc tra" cho BC-1 (chỉ hiện động tác trong đơn, giám khảo khác lần 1). Ẩn khi `thu-nghiem`. Test: đăng ký ngoài đơn vị → 403; phiếu nhận xét thiếu mức độ → 400; học viên chỉ xem phiếu của mình.
- Hỗ trợ PR-12: hàm chọn mẫu ISR-R (5% ngẫu nhiên + lệch > 2 độ lệch chuẩn) vì dữ liệu nằm trong phiếu chấm.

### 6A.6. Định nghĩa "xong" chung cho mọi PR

Ngoài mục 8: CI xanh (`lint`, `test`, `build`); có ảnh chụp màn hình trong mô tả PR; không còn `console.log` thừa; người kia đã duyệt; `docs/ai_log/log_<ten>.md` có dòng mới; nếu PR đổi hợp đồng, API hay quyền thì cập nhật luôn mục tương ứng trong `docs/KE_HOACH.md`.

---

## 7. Việc sửa schema giao cho Dũng (PR-01)

Lý do giao Dũng: cả các điểm dưới đều nằm trên đường đi của phiếu chấm (bàn chấm → đồng bộ → khoá), Dũng là người viết và test luồng đó.

Đã đối chiếu với tệp **schema v12** (41 bảng). Viết thành một tệp migration `database/migrations/015_khoa_phieu_cham.sql` chạy sau `database/schema_v12_sqlite.sql`, không sửa tay vào tệp v12.

| # | Hiện trạng trong v12 | Cách sửa | Test bắt buộc |
|---|---|---|---|
| 1 | `trg_block_update_phieucham_xacnhan` chỉ chặn khi `OLD.TrangThai = 'Đã xác nhận' AND NEW.DaDongBo = OLD.DaDongBo`. Một câu UPDATE đổi điểm, `MaHV`, `MaCB`… **kèm** đổi `DaDongBo` sẽ lọt qua; `DaDongBo` còn đổi được cả chiều 1 → 0 | Xoá trigger cũ, tạo trigger mới (SQL bên dưới): phiếu đã xác nhận chỉ cho đúng một thay đổi là `DaDongBo` từ 0 lên 1 (và cột kiểm toán `NguoiSua`, `ThoiDiemSua`) | Sửa `MaHV` kèm `DaDongBo = 1` bị chặn; đổi `DaDongBo` 1 → 0 bị chặn; chỉ đổi `DaDongBo` 0 → 1 thì qua |
| 2 | `CT_PHIEUCHAM` **không có trigger nào**: điểm từng động tác của phiếu đã xác nhận vẫn UPDATE, INSERT, DELETE tự do (khoá ở bảng cha vô tác dụng) | Thêm 3 trigger `BEFORE UPDATE`, `BEFORE INSERT`, `BEFORE DELETE` trên `CT_PHIEUCHAM`, chặn khi phiếu cha `TrangThai = 'Đã xác nhận'` | Sửa, thêm, xoá điểm một động tác của phiếu đã xác nhận đều bị chặn |
| 3 | `PHIEUCHAM` chỉ có chỉ mục thường `idx_phieucham_sokh_mahv(SoKH, MaHV)`, **không có** `UNIQUE(SoKH, MaHV, LanKT)`; `TrangThai` chỉ cho `'Chưa xác nhận', 'Đã xác nhận'`, nên không ghi được trạng thái *Xung đột* mà luồng đồng bộ cần | Tạo `CREATE UNIQUE INDEX ux_phieucham_kh_hv_lan ON PHIEUCHAM(SoKH, MaHV, LanKT)` (xoá chỉ mục cũ vì bị bao). Phiếu đến sau bị trùng **không** ghi vào `PHIEUCHAM` mà vào bảng đệm `PHIEUCHAM_XUNGDOT` (hoặc thêm `'Xung đột'` vào CHECK, nhưng khi đó phải đổi UNIQUE thành chỉ mục một phần `WHERE TrangThai <> 'Xung đột'`). Nhóm chọn một trong hai và ghi vào `CONTEXT.md`; đề xuất dùng chỉ mục một phần để giữ đúng 41 bảng | Hai bàn gửi cùng học viên, cùng lần: phiếu thứ hai vào danh sách xung đột, máy chủ không báo lỗi 500 |
| 4 | `CT_PHIEUCHAM.Diem` chỉ có `CHECK (Diem >= 0)`, không chặn trên theo `DONGTAC.DiemToiDa` | Trigger `BEFORE INSERT` và `BEFORE UPDATE OF Diem` kiểm tra `NEW.Diem <= (SELECT DiemToiDa FROM DONGTAC WHERE MaDT = NEW.MaDT)` (SQLite không cho CHECK tham chiếu bảng khác). Giao diện BC-1 cũng chặn, nhưng CSDL là chốt cuối | Ghi điểm 11 với `DiemToiDa = 10` bị chặn |
| 5 | `BANCHAM.TrangThai` chỉ có `'Trực tuyến', 'Mất kết nối', 'Hỏng'`, thiếu *Ngoại tuyến* | SQLite không sửa được CHECK tại chỗ: tạo `BANCHAM_moi` với CHECK `('Trực tuyến', 'Ngoại tuyến', 'Mất kết nối', 'Hỏng')`, chép dữ liệu, đổi tên (bật `PRAGMA foreign_keys=OFF` trong lúc đổi vì `PHIEUCHAM.MaBan` tham chiếu). *Ngoại tuyến* là bàn đang chấm bình thường không mạng (dự kiến, màu xám); *Mất kết nối* là bàn đáng lẽ trực tuyến mà quá 3 chu kỳ 60 giây không có tín hiệu (bất thường, màu đỏ, sinh cảnh báo) | MC-3 hiện đúng màu cho cả 4 trạng thái |
| 6 | (Phát hiện thêm) `PHIEUCHAM.DaDongBo` mặc định là `1`. Ở CSDL bàn chấm, phiếu mới tạo sẽ bị coi là "đã đồng bộ" nếu code quên gán | Ở schema bàn chấm đặt mặc định `0`; ở máy chủ giữ `1` vì phiếu chỉ tới máy chủ qua lô đồng bộ. Ghi rõ trong `CONTEXT.md` | Phiếu mới ở bàn chấm hiện trong hàng đợi BC-3 |

SQL cho điểm 1 và 2:

```sql
DROP TRIGGER IF EXISTS trg_block_update_phieucham_xacnhan;
CREATE TRIGGER trg_block_update_phieucham_xacnhan
BEFORE UPDATE ON PHIEUCHAM
WHEN OLD.TrangThai = 'Đã xác nhận'
 AND NOT (
      OLD.DaDongBo = 0 AND NEW.DaDongBo = 1            -- chỉ cho đánh dấu đã đồng bộ
  AND NEW.SoPhieu IS OLD.SoPhieu   AND NEW.SoKH IS OLD.SoKH
  AND NEW.MaHV IS OLD.MaHV         AND NEW.LanKT IS OLD.LanKT
  AND NEW.MaCB IS OLD.MaCB         AND NEW.MaBai IS OLD.MaBai
  AND NEW.NgayCham IS OLD.NgayCham AND NEW.TrangThai IS OLD.TrangThai
  AND NEW.MaCBXacNhan IS OLD.MaCBXacNhan AND NEW.MaBan IS OLD.MaBan
  AND NEW.ThoiDiemXacNhan IS OLD.ThoiDiemXacNhan
  AND NEW.MaKiemTra IS OLD.MaKiemTra
  AND NEW.NguonCham IS OLD.NguonCham AND NEW.MaPB IS OLD.MaPB
  AND NEW.NguoiTao IS OLD.NguoiTao   AND NEW.ThoiDiemTao IS OLD.ThoiDiemTao
 )
BEGIN
    SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được sửa phiếu chấm đã được tổ trưởng xác nhận!');
END;

CREATE TRIGGER trg_block_upd_ct_phieucham_xacnhan
BEFORE UPDATE ON CT_PHIEUCHAM
WHEN EXISTS (SELECT 1 FROM PHIEUCHAM WHERE SoPhieu = OLD.SoPhieu AND TrangThai = 'Đã xác nhận')
BEGIN SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được sửa điểm của phiếu đã xác nhận!'); END;

CREATE TRIGGER trg_block_ins_ct_phieucham_xacnhan
BEFORE INSERT ON CT_PHIEUCHAM
WHEN EXISTS (SELECT 1 FROM PHIEUCHAM WHERE SoPhieu = NEW.SoPhieu AND TrangThai = 'Đã xác nhận')
BEGIN SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được thêm điểm vào phiếu đã xác nhận!'); END;

CREATE TRIGGER trg_block_del_ct_phieucham_xacnhan
BEFORE DELETE ON CT_PHIEUCHAM
WHEN EXISTS (SELECT 1 FROM PHIEUCHAM WHERE SoPhieu = OLD.SoPhieu AND TrangThai = 'Đã xác nhận')
BEGIN SELECT RAISE(ABORT, 'LỖI KIỂM SOÁT: Không được xoá điểm của phiếu đã xác nhận!'); END;
```

Lưu ý thứ tự khi đồng bộ trên máy chủ: ghi `PHIEUCHAM` với `TrangThai = 'Chưa xác nhận'`, ghi đủ 7 dòng `CT_PHIEUCHAM` và `MINHCHUNG`, rồi mới UPDATE sang `'Đã xác nhận'`, tất cả trong một giao dịch. Nếu ghi thẳng phiếu ở trạng thái *Đã xác nhận* thì trigger INSERT ở điểm 2 sẽ chặn chi tiết điểm.

Ngoài phạm vi PR-01 nhưng nên ghi lại để Lương xử lý ở PR-07 (hoặc PR-10 phúc tra): trigger `trg_block_update_ketqua_daduyet` trong v12 chỉ kiểm tra có phiếu trả lời *Điều chỉnh*, chưa kiểm tra `DONPHUCTRA.TrangThai = 'Đã xử lý'` như bản ở `main`; và `NHATKY_TRUYCAP` mới chặn DELETE, chưa chặn UPDATE.

Kèm theo: cập nhật `docs/CONTEXT.md` và ghi lại vào `docs/ai_log/log_dung.md` để đưa vào Phụ lục B.

---

## 8. Định nghĩa "xong" cho mỗi PR

- Màn hình đúng bước trong bảng mục 3 và chỉ hiện với đúng nhóm quyền trong mục 4.
- Có một nút chính; không có nút nào người dùng bấm mà nhận về 403.
- Không dùng CDN, không gọi mạng ngoài (chạy được khi rút dây mạng).
- Tên bảng, cột khớp `docs/CONTEXT.md`; nhãn trên giao diện là tiếng Việt cho người dùng, không hiện tên cột kỹ thuật.
- Test API cho luồng chính và luồng bị chặn; ảnh chụp màn hình trên khổ máy tính bảng (820 × 1180) với màn BC-x, khổ 1366 × 800 với màn MC-x.

## 9. Kịch bản demo cuối (cả hai cùng chạy)

1. Trợ lý đăng nhập, lập đợt KH2601, gán 2 bàn (MC-1).
2. Chỉ huy c1, c2 đánh dấu vắng; trợ lý chốt, xuất gói (MC-2).
3. Hai máy tính bảng nạp gói, giám khảo đăng nhập ngoại tuyến (BC-0).
4. Chấm 15 học viên mỗi bàn, chụp ảnh phiếu; thử gõ điểm 11 để thấy bị chặn (BC-1).
5. Rút mạng bàn 2; MC-3 chuyển bàn 2 sang *Mất kết nối*; bàn 2 vẫn chấm tiếp.
6. Tổ trưởng xác nhận (BC-2), gửi lô (BC-3); cắm lại mạng bàn 2, lô tự gửi.
7. Trợ lý tính điểm, duyệt, in MB03 (MC-4); thử sửa điểm trực tiếp trong SQLite để thấy trigger chặn.
8. Học viên đăng nhập, xem kết quả của mình (MC-5).
9. Chụp ảnh cho báo cáo (theo kế hoạch của Dũng): TH1 trigger chặn sửa, TH2 quét lệch `MaKiemTra`, TH3 tráo ảnh lệch `MaBamTep`, TH4 lọc theo đơn vị, bảng `HOCVIEN` trong DB Browser thấy `NgaySinhMaHoa`, `MaGiaDanh`. Quay một video trọn luồng làm bản dự phòng khi vấn đáp.

---

## 10. So sánh với kế hoạch của Dũng và phương án kết hợp

Đối chiếu với 3 tệp Dũng gửi: `khung.md` (cây thư mục), `prompt.md` (kịch bản 3 chặng + prompt Antigravity), `bao-cao.md` (báo cáo bản v12 dạng Markdown).

### 10.1. So sánh từng điểm

| Tiêu chí | Kế hoạch của Dũng | Kế hoạch này (bản trước) | Chọn |
|---|---|---|---|
| Công nghệ bàn chấm | PWA + Service Worker + Dexie/IndexedDB, chụp ảnh và băm bằng Web Crypto | Cũng là IndexedDB, nhưng chưa nói rõ PWA, Service Worker | **Theo Dũng.** Báo cáo v11 và bản v12 (Phần 5, Phần 10 KB5) đều ghi PWA + IndexedDB (Dexie.js), nên chương trình phải khớp. Bổ sung 2 điều Dũng chưa tính, xem 10.3 |
| Cây thư mục | `backend/`, `frontend/`, `database/`; 2 cụm `server_modules` / `desk_modules`, `pages_server` / `pages_desk` | `server/`, `web/`, chia theo từng mô đun và màn | **Theo Dũng**, giữ TypeScript (mã M03, M05, M07 Lương đã viết bằng TS có test). Mục 6.0, 6.2 đã sửa theo |
| Điểm nối khi ghép | Đúng 2 điểm: `app` mount 2 router, `App` chọn chế độ | Một dòng route mỗi người trong 2 tệp | **Theo Dũng**, gọn hơn |
| Chia mô đun | Lương: M01, M02, M03, M05, M07, M08; Dũng: M04 (gồm MB02 và gói), M06, đồng bộ | Lương giữ MB02; Dũng giữ Giám sát và Sao lưu | **Theo Dũng**: khớp Bảng 35 của báo cáo, và một người giữ cả hai đầu hợp đồng gói. Giám sát (ISR-S thuộc M07) chuyển sang Lương. Sửa schema phiếu chấm vẫn để Dũng |
| Nhánh Git | 2 nhánh dài `feat/luong-server`, `feat/dung-desk-pwa`, gộp một lần ở Chặng 2 | Nhánh ngắn theo PR, gộp liên tục | **Theo bản này.** Gộp một lần cuối kỳ là chỗ dễ vỡ nhất (xung đột `core/`, `seed`, `package.json` dồn lại). Nhánh ngắn 1–2 ngày, người kia duyệt, CI chạy mỗi PR |
| Phúc tra, luyện tập, DSS/ISR | Làm đủ API và giao diện, ẩn sau `day-du` | Chỉ làm vỏ màn | **Kết hợp.** Báo cáo ghi "mã nguồn có sẵn nhưng ẩn", nên phải có mã thật, không chỉ vỏ. Nhưng đẩy sang **giai đoạn 2**, chỉ làm khi luồng sân tập đã demo trọn. Giữ nguyên tắc một màn cho mỗi bước (mục 3.2) |
| Luyện tập (M06) | Đặt trong `pages_desk` (chế độ Bàn chấm) | Màn MC-7 trên máy chủ | **Theo bản này.** QT03 do cán bộ hướng dẫn và tiểu đoàn làm, không qua bàn chấm. API vẫn ở `desk_modules` của Dũng |
| Giao diện | MH04 gộp Kết quả + Danh mục + An toàn; MH02, MH03 riêng | Mỗi màn một bước (9 màn), Tổng quan, Quản trị gom riêng | **Theo bản này.** MH04 kiểu gộp chính là lỗi "một màn làm nhiều việc" ở mục 2 |
| Đăng nhập, phân quyền | Khoá 15 phút sau 5 lần sai; 3 vai trò, lọc `MaDVPhamVi` | Như trên + `HoSo`, phiên 60 phút, trang mặc định theo hồ sơ, chuyển hướng thay 403 | **Theo bản này** (phương án A đã chốt) |
| Số vòng PBKDF2 | 200.000 | 600.000 | **200.000**, vì báo cáo Phần 11 đã ghi 200.000. Mục 5A đã sửa theo |
| Sửa lỗ hổng schema v12 | Không có | Mục 7, đã chạy thử | **Theo bản này** |
| Prompt Antigravity | Có, dán thẳng | Không có | **Giữ cách làm của Dũng**, viết lại theo phương án kết hợp ở 10.4 |
| Chụp ảnh cho báo cáo, video dự phòng | Có (TH1–TH4, `HOCVIEN` mã hoá, video trọn luồng) | Chưa có | **Theo Dũng**, thêm vào mục 9 |
| Mã mẫu | `KH202601`, bàn `B01–B04` | Ảnh PR 5 dùng `KH2601`, `BAN01` | Chốt **`KH2601`, `BAN01–BAN04`** cho khớp ảnh đã chụp trong báo cáo |

### 10.2. Phương án kết hợp (tóm tắt)

1. **Nền**: cây thư mục, 2 điểm nối, chia mô đun theo Bảng 35, PWA + Dexie cho bàn chấm, prompt Antigravity: lấy của Dũng.
2. **Giao diện và phân quyền**: 9 màn theo bước, Tổng quan, Quản trị, `HoSo`, trang mặc định: lấy của bản này.
3. **Quy trình Git**: nhánh ngắn `luong/…`, `dung/…`, PR nhỏ, duyệt chéo, gộp liên tục: lấy của bản này.
4. **Phạm vi**: giai đoạn 1 làm đủ luồng sân tập + máy chủ rút gọn; giai đoạn 2 làm mã thật cho phúc tra, luyện tập, DSS/ISR, ẩn sau `day-du` để khớp câu chữ trong báo cáo.
5. **Schema**: giữ v12, sửa bằng migration 015 (Dũng) và 014 (Lương).

### 10.3. Hai điều kế hoạch PWA cần thêm để chạy được trên máy tính bảng

- **Ngữ cảnh an toàn (secure context).** Service Worker và `getUserMedia` (camera) chỉ chạy trên `https://` hoặc `http://localhost`. Máy tính bảng mở `http://192.168.x.x:3000` sẽ **không** cài được PWA và **không** mở được camera. Cách xử lý (PR-09 của Dũng):
  - Máy chủ tiểu đoàn chạy HTTPS bằng chứng chỉ tự ký (tạo bằng `mkcert`), cài chứng chỉ gốc lên 4 máy tính bảng một lần.
  - Dự phòng camera: dùng `<input type="file" accept="image/*" capture="environment">`, chạy được cả khi không có HTTPS.
  - Laptop dùng làm bàn chấm thì chạy `start_ban_cham.bat`: phục vụ bản build PWA ở `http://localhost`, vẫn là ngữ cảnh an toàn.
- **Dung lượng ảnh trong IndexedDB.** 450 ảnh phiếu mỗi đợt, nếu để ảnh gốc 3–4 MB thì gần 2 GB trên 4 máy. BC-1 nén ảnh về khoảng 1600 px, JPEG chất lượng 0,8 (khoảng 300 KB) trước khi băm SHA-256 và lưu; gọi `navigator.storage.persist()` để trình duyệt không tự xoá dữ liệu.

### 10.4. Prompt Antigravity (viết lại theo phương án kết hợp)

Các prompt dưới đây là bản tổng; bản chi tiết theo từng PR nằm trong mục 6A.4 (Lương) và 6A.5 (Dũng), dùng bản đó khi làm từng PR. Prompt 0 và 1A đã dùng xong (code PR-00, 00b có trong `htttqs/luong_code/`).

Commit file kế hoạch này vào repo tại `docs/KE_HOACH.md` ở bước 6.0, để prompt chỉ cần trỏ tới mục, không chép lại.

**Prompt 0 (Lương, bước 6.0, nhánh `main`)**
> "Đọc `docs/KE_HOACH.md` mục 1, 6.0, 6.2, 6.4 và `database/schema_v12_sqlite.sql`. Dựng khung dự án đúng cây thư mục mục 6.2: `backend/` (Express, better-sqlite3, TypeScript, vitest, dotenv, `HTTT_PHAM_VI`), `backend/src/core/` (db WAL + foreign_keys, crypto với PBKDF2-SHA256 200.000 vòng, AES-256-GCM, HMAC, SHA-256; audit với `MaBamChuoi`), `database/seed_data.ts` (1 tiểu đoàn, 6 đại đội c1–c6, 450 học viên, 7 động tác, 28 lỗi, BAN01–BAN04, đợt KH2601, tài khoản mẫu cho 6 hồ sơ ở mục 5A.3), `frontend/` (React, Vite, vite-plugin-pwa, Dexie, Chart.js, Tailwind cài cục bộ), `contracts/` 2 JSON schema mục 6.4, CI mục 6.0. Không viết mô đun nghiệp vụ. Cấm CDN. Chạy seed và khởi động server để kiểm tra."

**Prompt 1A (Lương, PR-00, 00b)**
> "Đọc `docs/KE_HOACH.md` mục 4 và toàn bộ mục 5A. Làm migration 014, `core/auth.ts`, `core/hoso.ts`, `server_modules/m01_auth`, `server_modules/tong_quan` và các API ở 5A.5; trang Đăng nhập, `AppShell`, `RoleGate`, trang Tổng quan 4 biến thể trong `frontend/src/shared` và `pages_server`. Web dựng thực đơn từ `me.menu`, URL không được phép thì chuyển về `trangMacDinh`. Viết đủ test ở 5A.6. Chỉ sửa thư mục của Lương."

**Prompt 1B (Lương, PR-02, 06, 07, 08)**
> "Đọc `docs/KE_HOACH.md` mục 3.1 và đặc tả MC-1, MC-3, MC-4, MC-5, MC-0 ở mục 5. Mỗi màn một nút chính, nhãn tiếng Việt không hiện tên cột. API trong `server_modules` (m03_plan, m05_result_appeal, m07_dss_isr phần giám sát, m08_admin), giao diện trong `pages_server`. Mọi truy vấn qua `applyScope`. Test TH1 (trigger chặn sửa sau duyệt), TH2 (quét `MaKiemTra`), TH4 (lọc `MaDVPhamVi`)."

**Prompt 2A (Dũng, PR-01, 03, 05)**
> "Đọc `docs/KE_HOACH.md` mục 6.4, mục 7 và đặc tả MC-2, BC-2, BC-3. Làm migration 015 đúng SQL mục 7 kèm test; `desk_modules/m04_scoring` (MB02, `GET /api/desk/package/:maBan` đúng `contracts/goi-danh-muc`), `desk_modules/sync` (`POST /api/sync/batch` ghi cả lô trong một giao dịch theo thứ tự ở cuối mục 7, xung đột (SoKH, MaHV, LanKT) theo mục 7 điểm 3, tín hiệu bàn 60 giây cập nhật `BANCHAM`/`NHATKY_BAN`), `GET /api/minhchung/:maMC` kiểm lại `MaBamTep`, lệch trả 409 (TH3). Màn MC-2 trong `pages_server/danh-sach`. Chỉ sửa thư mục của Dũng."

**Prompt 2B (Dũng, PR-04, 05, 09)**
> "Đọc `docs/KE_HOACH.md` đặc tả BC-0 đến BC-3 ở mục 5, mục 5A.1 phần bàn chấm và mục 10.3. Trong `frontend/src/pages_desk` và `frontend/public`: manifest + service worker, Dexie với `PHIEUCHAM`, `CT_PHIEUCHAM`, `MINHCHUNG`, `HANGDOI_DONGBO`, `GOI_DANHMUC`; đăng nhập giám khảo ngoại tuyến bằng Web Crypto PBKDF2 200.000 vòng; BC-1 nút điểm lớn, chặn 0 ≤ điểm ≤ DiemToiDa, nén ảnh rồi băm SHA-256; BC-2 tổ trưởng khác người chấm, đủ 7 điểm, có ảnh; BC-3 gửi lô, tự thử lại khi có mạng; ghi chú 'AI chấm: hướng phát triển, chưa tích hợp'. Thêm HTTPS tự ký và `start_ban_cham.bat` theo 10.3, script benchmark KB1–KB5."

### 10.5. Kết luận

Lấy **nền kỹ thuật của Dũng** (PWA + Dexie đúng như báo cáo, cây thư mục 2 cụm, 2 điểm nối, chia mô đun theo Bảng 35, prompt dán sẵn) và **cách làm giao diện, phân quyền, Git của bản này** (mỗi màn một bước, Tổng quan theo hồ sơ, PR nhỏ gộp liên tục, sửa schema v12). Phúc tra, luyện tập, DSS/ISR vẫn viết mã thật cho khớp báo cáo, nhưng để giai đoạn 2. Hai việc phải thêm cho PWA: HTTPS nội bộ (hoặc localhost) để camera và Service Worker chạy, và nén ảnh trước khi lưu IndexedDB.
