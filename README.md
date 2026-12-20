# QLCV – Phần mềm Quản lý công việc nội bộ Phòng Địa chất và Khoáng sản

**Đơn vị:** Phòng Địa chất và Khoáng sản – Sở Công Thương tỉnh Thanh Hóa  
**Tài liệu yêu cầu chính thức:** [`docs/PRD_v2_QLCV_Phong_DCKS.md`](./docs/PRD_v2_QLCV_Phong_DCKS.md)  
**Hướng dẫn triển khai Go-Live (Supabase + Vercel):** [`docs/DEPLOY_SUPABASE_VERCEL.md`](./docs/DEPLOY_SUPABASE_VERCEL.md)  
**Bản Prototype UI/UX đã nghiệm thu:** https://tuanpt-hub.github.io/qlcv-phong-dcks-prototype/

## Kiến trúc Monorepo (100% TypeScript)
- **`packages/shared` (`@qlcv/shared`):** Enums, Zod schemas, hàm tính 7 trạng thái / 3 màu cập nhật nhanh, định tuyến duyệt 2 cấp và **chính sách phân quyền RBAC (`canDo`) dùng chung** giữa Backend & Frontend.
- **`apps/api` (`@qlcv/api`):** **NestJS + Prisma ORM + PostgreSQL 16 + Redis + ExcelJS** — Swagger/OpenAPI tại `/api/docs`, Server-Side RBAC Guard Middleware và bảng nhật ký bất biến `audit_logs`.
- **`apps/web` (`@qlcv/web`):** **Next.js 15 (App Router) + TypeScript + Tailwind CSS v4** — giao diện Light/Dark (Obsidian `#0B0E11` + Electric Lime `#A3E635`), font `Be Vietnam Pro`, 100% SVG icons, menu dọc thu gọn Icon-Rail, responsive Mobile/Tablet/PC.

## Tiến độ triển khai theo kế hoạch PRD v2.0

### Sprint 1 — Hoàn thành (`M01`, `M02`, `M03`)
- [x] **CSDL PostgreSQL 15 bảng** ([`apps/api/prisma/schema.prisma`](./apps/api/prisma/schema.prisma)) & dữ liệu khởi tạo theo **Quy chế làm việc tháng 12/2026** (12 cán bộ Phòng + Lãnh đạo Sở, 5 Tổ chính thức Phụ lục III + Tổ 6 chuyên đề Đ7.1, 6 quy trình TTHC, ngày nghỉ lễ).
- [x] **M01 – Auth, Server-Side RBAC & Audit:** Đăng nhập JWT 30 phút, chính sách mật khẩu mạnh `TK-03`, khóa 15 phút sau 5 lần sai, giới hạn đặt lại mật khẩu 1 lần/30 phút, chặn leo thang quyền toàn bộ 20 mã hành động, nhật ký bất biến `audit_logs`.
- [x] **M02 – Core Tasks & Luồng duyệt 2 cấp:** Sinh mã tuần tự `NV-xxxx` không tái sử dụng, checklist, báo cáo hoàn thành bằng số văn bản eOffice (không tải tệp), định tuyến thông minh (`WAIT_TT → WAIT_TP → COMPLETED`), trả lại giữ nguyên hạn, chấm chất lượng 1–5★, khóa sau đóng việc, ý kiến phối hợp 24h & chỉ đạo Lãnh đạo Sở.
- [x] **M03 – Bảng điều hành, Danh sách 7 trạng thái, Việc của tôi, Cập nhật nhanh 16h30 & Xuất Excel:** Bộ lọc 1-click đủ 7 trạng thái + thanh lọc chuyên viên thu gọn Icon-Rail, tách việc phối hợp đã xong, cập nhật nhanh 3 màu Xanh/Vàng/Đỏ, xuất tệp `.xlsx` giữ nguyên 7 màu dòng + AutoFilter + sheet tổng hợp.
- [x] **Kiểm thử tự động nghiệm thu:** 7/7 unit test `@qlcv/shared` + 7/7 E2E API test trên PostgreSQL thật (`TC-RBAC-01..05`, `TC-FLOW-01..02`, `TC-QU-01`, xuất Excel).

### Sprint 2 — Hoàn thành (`M04`, `M05`, `M06`)
- [x] **M04 – Nhập nhiệm vụ tự động từ eOffice (4 bước):** Upload `.xlsx`/`.csv` + tải tệp mẫu thử, lưu/áp mẫu đối chiếu cột (`eoffice_column_mappings`), phát hiện trùng số văn bản, tự điền hạn `+07 ngày lịch` cho dòng thiếu hạn (Điều 10.2), gợi ý Chủ trì theo địa bàn Phụ lục II & lịch sử, tạo hàng loạt cấp mã `NV-xxxx` nguồn `EOFFICE`.
- [x] **M05 – Lịch công tác tuần đủ 7 ngày (T2–CN):** Bảng Sáng/Chiều đủ 7 ngày (PC) & chọn từng ngày T2–CN (Mobile/Tablet), khai báo *"Không có lịch"*, cảnh báo nghỉ phép khi có việc sắp hạn, TP/UQ duyệt lịch tuần, tự gắn nhãn **`MỚI`** & báo Trưởng phòng khi sửa sau duyệt (Điều 13.1), chế độ in/PDF niêm yết.
- [x] **M06 – Ủy quyền điều hành có thời hạn (Điều 5.7):** Chỉ Trưởng phòng được thiết lập/hủy; khóa cứng chỉ ủy quyền cho Phó Trưởng phòng; phân quyền chi tiết 4 nhóm; gắn nhãn `on_behalf_of_tp`; chặn cứng ủy quyền tiếp và thu hồi hiệu lực ngay lập tức trên mọi API.
- [x] **Kiểm thử tự động:** 7/7 unit test `@qlcv/shared` + **10/10 E2E API test trên PostgreSQL 16** (Sprint 1 + Sprint 2).

### Sprint 3 — Hoàn thành (`M07`, `M08`)
- [x] **M07 – Động cơ Quy trình TTHC & Tạm dừng đồng hồ:** Bộ tính ngày làm việc (`working-days.ts` trừ T7, CN & bảng `holidays`), tính hạn từng bước TTHC tự động, cảnh báo kiểm tra thành phần 02 ngày lịch (Điều 10.1), bảng Kanban TTHC chuyển bước, tạm dừng đồng hồ (bắt buộc số VB + lý do) và tiếp tục tự động cộng lùi hạn đúng ngày làm việc (`TC-CLOCK-01`).
- [x] **M08 – Quản lý Tổ công tác (Phụ lục III & Điều 7):** Tạo Tổ mới (TP), chỉnh sửa thông tin/thành viên/tiến độ/mốc (TP & đúng Tổ trưởng; khóa cứng chỉ TP được đổi Tổ trưởng), giao việc khóa phạm vi thành viên Tổ và đủ **8 chế độ xem** (*Theo tuần, Gantt & Mốc, Chờ TT duyệt, Danh sách, Kanban, Dòng hoạt động, Lịch tuần Tổ, Thành viên*).
- [x] **Kiểm thử tự động:** **8/8** unit test `@qlcv/shared` + **12/12** E2E API test trên PostgreSQL 16 (Sprint 1 + 2 + 3).

### Sprint 4 — Hoàn thành (`M09`, `M10`) — Đủ 10/10 Module PRD v2.0
- [x] **M09 – CSDL Mỏ khoáng sản dùng chung & Báo cáo đánh giá cuối năm:**
  - CSDL mỏ gắn địa bàn Phụ lục II, ghi vết lịch sử thay đổi `cũ → mới` & tự báo Trưởng phòng (Điều 14.2), cảnh báo giấy phép hết hạn ≤ 6 tháng + tạo nhanh nhiệm vụ rà soát `NV-xxxx`, hoàn tác/xóa mềm khóa cứng chỉ Trưởng phòng, xuất Excel `.xlsx`.
  - Báo cáo kỳ & đánh giá cuối năm phân quyền theo phạm vi vai trò, **chỉ hiển thị đúng 03 chức danh chính thức** (*Trưởng phòng, Phó trưởng phòng, Chuyên viên*, không hiện *Tổ trưởng*), xuất trực tiếp **Excel (`.xlsx`)** và **Word (`.docx`)**.
- [x] **M10 – Trung tâm Thông báo & Bộ lập lịch nhắc việc tự động:** Chuông thông báo trực tiếp trên Header, quét tự động đủ các quy tắc nhắc hạn/quá hạn/quá 24h duyệt (Đ10.3)/cập nhật 16h30 (Đ12.1)/TTHC 02 ngày (Đ10.1)/tạm dừng > 30 ngày/GP mỏ ≤ 6 tháng; tôn trọng giờ im lặng `21h00–06h30` và sẵn sàng hàng đợi Email SMTP & Zalo OA ZBS (không đưa nội dung hồ sơ mật vào tin Zalo).
- [x] **Kiểm thử tự động toàn diện:** **8/8** unit test `@qlcv/shared` + **15/15** E2E API test trên PostgreSQL 16 (Sprint 1 + 2 + 3 + 4).

## Hướng dẫn chạy cục bộ (Local Development)

```bash
# 1. Tạo tệp biến môi trường & khởi động PostgreSQL 16 + Redis 7
cp .env.example .env
cp .env apps/api/.env
docker compose up -d

# 2. Cài đặt thư viện, đồng bộ CSDL & nạp dữ liệu Quy chế 12/2026
pnpm install
pnpm build:shared
pnpm db:generate
pnpm db:push
pnpm db:seed

# 3. Chạy kiểm thử tự động (Shared + E2E PostgreSQL)
pnpm test:shared
pnpm test:api

# 4. Chạy song song Backend API (:4000) và Frontend Web (:3000)
pnpm dev:api
pnpm dev:web
```

- **Frontend:** `http://localhost:3000` (tài khoản mẫu mật khẩu chung `Dcks@2026`, ví dụ `nvthanh`, `ndchung`, `vdhung`, `dxanh`, `lanhdaoso`).
- **API Swagger Docs:** `http://localhost:4000/api/docs`
