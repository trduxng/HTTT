-- 018: khoá ký riêng cho từng bàn chấm (HMAC-SHA256), dùng để ký lô đồng bộ và tín hiệu bàn.
-- Máy chủ sinh khoá khi xuất gói danh mục lần đầu cho bàn; bàn chấm nhận khoá qua gói (máy trợ lý tải về).
-- Nhờ đó /api/sync/batch và /api/desk/heartbeat chỉ nhận dữ liệu từ thiết bị đã được nạp gói hợp lệ,
-- thay vì nhận bất kỳ yêu cầu nào trong mạng nội bộ (mã băm SHA-256 ai cũng tự tính được).
ALTER TABLE BANCHAM ADD COLUMN KhoaKy TEXT;
