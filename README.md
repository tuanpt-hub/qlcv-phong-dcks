# QLCV – Phần mềm Quản lý công việc nội bộ Phòng Địa chất và Khoáng sản

**Đơn vị:** Phòng Địa chất và Khoáng sản – Sở Công Thương tỉnh Thanh Hóa  
**Tài liệu yêu cầu chính thức:** [`docs/PRD_v2_QLCV_Phong_DCKS.md`](./docs/PRD_v2_QLCV_Phong_DCKS.md)  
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

### Các Sprint tiếp theo
- [ ] **Sprint 2 (`M04`, `M05`, `M06`):** Nhập nhiệm vụ eOffice 4 bước, Lịch công tác tuần đủ 7 ngày (hạn 16h30 Thứ Sáu), Quản lý Ủy quyền điều hành (Điều 5.7).
- [ ] **Sprint 3 (`M07`, `M08`):** Động cơ quy trình TTHC & Tạm dừng đồng hồ tự lùi hạn ngày làm việc, Quản lý Tổ công tác (8 chế độ xem + CRUD Tổ).
- [ ] **Sprint 4 (`M09`, `M10`):** CSDL Mỏ khoáng sản dùng chung, Báo cáo đánh giá cuối năm (chỉ 3 chức danh chính thức), Cron nhắc việc tự động (App / Email / Zalo ZBS).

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
