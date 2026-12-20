# Hướng dẫn Đóng gói & Triển khai Go-Live (Supabase + Vercel)

**Hệ thống:** Phần mềm Quản lý công việc nội bộ (QLCV) – Phòng Địa chất và Khoáng sản  
**Kiến trúc Cloud:** **Supabase PostgreSQL 16** (Vùng Singapore `ap-southeast-1`) + **Vercel** (Vùng Singapore `sin1`, gồm 2 Project từ cùng kho GitHub `tuanpt-hub/qlcv-phong-dcks`: `qlcv-api` và `qlcv-web`).

> **Lưu ý an toàn thông tin (PRD Mục 8.2):** Hệ thống **không lưu tệp đính kèm văn bản/hồ sơ mật** (chỉ lưu số, ký hiệu eOffice và tiến độ). Vui lòng chọn vùng **Singapore (`ap-southeast-1` / `sin1`)** trên cả Supabase và Vercel để độ trễ từ Thanh Hóa thấp nhất (`~35–50ms`), và sau khi chạy thử xong thì tắt `SHOW_DEMO_ACCOUNTS=false` + yêu cầu 12 cán bộ đổi mật khẩu chuẩn `TK-03`.

---

## Bước 1: Khởi tạo Cơ sở dữ liệu trên Supabase (3 phút)

1. Đăng nhập [https://supabase.com/dashboard](https://supabase.com/dashboard) → **New Project**:
   - **Project Name:** `qlcv-phong-dcks`
   - **Region:** `Southeast Asia (Singapore)` (`ap-southeast-1`)
   - Lưu lại mật khẩu Database thật mạnh.
2. Vào **Project Settings → Database → Connect (ORMs → Prisma)** để lấy **02 chuỗi kết nối**:
   - **`DATABASE_URL`** *(Transaction Pooler — cổng `6543`, bắt buộc có `?pgbouncer=true&connection_limit=1` ở cuối để tối ưu cho Vercel Serverless)*:
     ```text
     postgresql://postgres.<PROJECT_REF>:<DB_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1
     ```
   - **`DIRECT_URL`** *(Session / Direct — cổng `5432`, dùng cho lệnh Prisma đẩy bảng)*:
     ```text
     postgresql://postgres.<PROJECT_REF>:<DB_PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
     ```
3. Đẩy đủ **15 bảng CSDL** và nạp danh sách **13 cán bộ theo Quy chế 12/2026** lên Supabase bằng 1 lệnh duy nhất:
   ```bash
   export DATABASE_URL="postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1"
   export DIRECT_URL="postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
   bash scripts/setup-supabase.sh
   ```

---

## Bước 2: Triển khai Backend API (`qlcv-api`) lên Vercel

1. Vào [https://vercel.com/new](https://vercel.com/new) → Import repository **`tuanpt-hub/qlcv-phong-dcks`**.
2. Cấu hình Project:
   - **Project Name:** `qlcv-phong-dcks-api`
   - **Root Directory:** chọn **`apps/api`** *(Vercel tự đọc `apps/api/vercel.json`, vùng Singapore `sin1`, tự cài `rhel-openssl-3.0.x` cho Prisma và kích hoạt Cron nhắc việc 16h30 hằng ngày)*.
   - **Framework Preset:** `Other`
3. Khai báo **Environment Variables**:

| Biến môi trường | Giá trị gợi ý |
| :--- | :--- |
| `DATABASE_URL` | Chuỗi **Transaction Pooler (`:6543?pgbouncer=true&connection_limit=1`)** từ Supabase |
| `DIRECT_URL` | Chuỗi **Session/Direct (`:5432`)** từ Supabase |
| `JWT_SECRET` | Chuỗi ngẫu nhiên bảo mật ≥ 32 ký tự (ví dụ chạy `openssl rand -hex 32`) |
| `JWT_EXPIRES_IN` | `30m` |
| `CORS_ORIGIN` | `https://qlcv-phong-dcks.vercel.app` *(cập nhật tên miền thật sau Bước 3)* |
| `ALLOW_VERCEL_PREVIEWS` | `true` |
| `SHOW_DEMO_ACCOUNTS` | `true` *(đổi thành `false` sau khi golive chính thức)* |
| `CRON_SECRET` | Chuỗi ngẫu nhiên bảo mật ≥ 24 ký tự (bảo vệ Vercel Cron 16h30) |
| `TZ` | `Asia/Ho_Chi_Minh` |

4. Bấm **Deploy**. Sau khi triển khai xong, kiểm tra:
   - `https://<ten-api>.vercel.app/api/health` → trả về `{"status":"ok",...}`
   - `https://<ten-api>.vercel.app/api/docs` → mở Swagger API đầy đủ 10 module.

---

## Bước 3: Triển khai Frontend Web (`qlcv-web`) lên Vercel

1. Tiếp tục vào [https://vercel.com/new](https://vercel.com/new) → Import lại cùng repository **`tuanpt-hub/qlcv-phong-dcks`**.
2. Cấu hình Project:
   - **Project Name:** `qlcv-phong-dcks`
   - **Root Directory:** chọn **`apps/web`** *(Vercel tự nhận Next.js 15 + `apps/web/vercel.json` vùng Singapore `sin1`)*.
3. Khai báo **Environment Variables**:

| Biến môi trường | Giá trị |
| :--- | :--- |
| `NEXT_PUBLIC_API_URL` | `https://<ten-api-o-buoc-2>.vercel.app/api` |

4. Bấm **Deploy**.
5. Quay lại Project `qlcv-phong-dcks-api` → cập nhật chính xác `CORS_ORIGIN` bằng tên miền Frontend vừa tạo (ví dụ `https://qlcv-phong-dcks.vercel.app`) và **Redeploy** 1 lần.

---

## Bước 4: Checklist Nghiệm thu Go-Live
- [ ] Mở trang chủ Frontend → Đăng nhập tài khoản Quyền Trưởng phòng (`nvthanh` / `Dcks@2026`).
- [ ] Kiểm tra đổi Sáng/Tối, lọc 7 trạng thái 1-click, xuất Excel `.xlsx`, xuất Word `.docx`, nhập thử tệp mẫu eOffice 4 bước, tạo thử ủy quyền cho Phó TP, kiểm tra CSDL Mỏ & Chuông thông báo.
- [ ] Yêu cầu 12 công chức/viên chức đổi mật khẩu đạt chuẩn `TK-03` (`POST /api/auth/change-password`).
- [ ] Đổi `SHOW_DEMO_ACCOUNTS=false` trên `qlcv-phong-dcks-api` và gắn tên miền riêng (nếu có).
