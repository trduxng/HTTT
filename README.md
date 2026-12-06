# HTTT Quản lý công tác kiểm tra, đánh giá điều lệnh đội ngũ học viên — Cấp Tiểu đoàn (Nhóm 24 - Báo cáo v8)

Hệ thống vận hành **100% OFFLINE** trên mạng nội bộ Tiểu đoàn bằng **Python (FastAPI) + SQLite 3 (WAL mode)**, quy mô 1 Tiểu đoàn (~450 học viên, 3 Đại đội `c1`, `c2`, `c3`), 4 bàn chấm tại sân tập (`BANCHAM`).

> **Trạng thái AI:** Hai mô đun AI (Thị giác máy tính ≥ 92%, < 500 ms; Nhận dạng khẩu lệnh ≥ 90%) đang ở trạng thái **Đang xây dựng**, kiến trúc đã tách lớp để sẵn sàng tích hợp mà không đổi cấu trúc CSDL lõi 41 bảng.

## Khởi tạo & Chạy thử cục bộ

```powershell
# 1. Tạo CSDL trung tâm (41 bảng) + CSDL bàn chấm offline và nạp dữ liệu mẫu (450 học viên)
python database/seed_data.py

# 2. Chạy máy chủ FastAPI (http://127.0.0.1:8000)
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

Hoặc chạy 1-click qua `start_all.bat`.

## Phân chia nhánh Git (3 thành viên)
- `main`: Khung chuẩn, Rules, `docs/CONTEXT.md`, `database/schema_central.sql` (41 bảng + 7 Trigger), `database/schema_desk_offline.sql`, `database/seed_data.py`, `backend/core/`, `backend/main.py`.
- `feat/tv1-core-security` (**Đào Việt Toàn**): `m01_auth`, `m02_catalog`, `m08_admin`, `frontend/pages/tv1_auth_admin/`.
- `feat/tv2-plan-dss-isr` (**Dương Công Lương**): `m03_plan`, `m05_result_appeal`, `m07_dss_isr`, `frontend/pages/tv2_plan_dss_isr/`.
- `feat/tv3-desk-offline-training` (**Trần Tuấn Dũng**): `m04_scoring`, `m06_training`, `sync_desk`, `desk_offline/`, `frontend/pages/tv3_desk_training/`.
