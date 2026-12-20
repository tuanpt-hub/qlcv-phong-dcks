# TÀI LIỆU YÊU CẦU SẢN PHẨM CHÍNH THỨC (PRD v2.0)
## Phần mềm Quản lý công việc nội bộ (QLCV) – Phòng Địa chất và Khoáng sản
**Đơn vị:** Phòng Địa chất và Khoáng sản – Sở Công Thương tỉnh Thanh Hóa  
**Phiên bản:** 2.0 (Chốt sau hoàn thiện Prototype & đối chiếu Quy chế làm việc tháng 12/2026)  
**Trạng thái:** Sẵn sàng chuyển giao thiết kế kỹ thuật và lập trình các module  
**Bản Prototype nghiệm thu UI/UX:** https://tuanpt-hub.github.io/qlcv-phong-dcks-prototype/  

| Thông tin tài liệu | Chi tiết |
| :--- | :--- |
| **Tên hệ thống** | Phần mềm Quản lý công việc nội bộ Phòng Địa chất và Khoáng sản (`QLCV ĐCKS`) |
| **Tài liệu căn cứ** | 1. Đề xuất ý tưởng giải pháp (dự thảo lần 6, 10/12/2026)<br>2. PRD v1.0 (10/12/2026)<br>3. Quy chế làm việc và phân công công tác Phòng ĐCKS (tháng 12/2026 – Phụ lục I, II, III)<br>4. Bản Prototype tương tác đã nghiệm thu (`tuanpt-hub/qlcv-phong-dcks-prototype`) |
| **Đối tượng sử dụng** | 12 công chức, viên chức biệt phái của Phòng ĐCKS và Lãnh đạo Sở phụ trách lĩnh vực (chỉ xem & chỉ đạo) |
| **Tech Stack chính thức** | **Next.js (App Router) + NestJS + PostgreSQL 16 + Prisma ORM + Redis/BullMQ** (100% TypeScript Monorepo) |
| **Nguyên tắc cốt lõi** | Bổ trợ (không thay thế) eOffice và Hệ thống Một cửa điện tử; phân quyền chặt theo Quy chế, chống lạm quyền và leo thang quyền |

---

## 1. Bối cảnh, Phạm vi & Nguyên tắc Kiến trúc

### 1.1. Phạm vi trong hệ thống (In-Scope)
- Giao việc, điều phối, theo dõi tiến độ, thời hạn và xác nhận hoàn thành **100% nhiệm vụ** của Phòng với mã định danh duy nhất `NV-xxxx`.
- Quản lý **Hồ sơ TTHC** theo quy trình mẫu nhiều bước, tự tính hạn ngày làm việc, hỗ trợ **tạm dừng đồng hồ** khi chờ bổ sung hồ sơ hoặc chờ ý kiến cơ quan khác.
- Quản lý **Tổ công tác** (gộp mô hình Nhóm thường xuyên và Dự án theo đợt/mốc) gắn với **phân công địa bàn cấp xã/phường** theo nguyên tắc *"một xuyên suốt"*.
- Nhập nhiệm vụ hàng loạt từ tệp Excel xuất từ **eOffice** (4 bước, đối chiếu cột, phát hiện trùng, gợi ý phân công).
- **Cập nhật tiến độ hằng ngày trước 16h30** (cảnh báo 3 màu theo ngày cập nhật) và **báo cáo hoàn thành không tải tệp** (ghi nhận số, ký hiệu văn bản eOffice).
- **Lịch công tác tuần đủ 7 ngày** (hạn lập 16h30 Thứ Sáu, duyệt tuần, đánh dấu thay đổi phát sinh).
- **Cơ sở dữ liệu Mỏ khoáng sản dùng chung** gắn địa bàn, lưu vết người cập nhật gần nhất, cảnh báo giấy phép sắp hết hạn ≤ 6 tháng.
- **Ủy quyền điều hành có thời hạn** (chỉ cho Phó Trưởng phòng, giới hạn quyền chặt chẽ).
- **Báo cáo & số liệu tham khảo đánh giá xếp loại** theo 3 chức danh hành chính (`Trưởng phòng`, `Phó trưởng phòng`, `Chuyên viên`), xuất Excel/Word.
- Thông báo đa kênh (trong ứng dụng, Email công vụ, Zalo OA ZBS ở Giai đoạn 2) và Nhật ký hệ thống bất biến.

### 1.2. Ngoài phạm vi (Out-of-Scope)
- Không soạn thảo, trình ký số, phát hành văn bản hay lưu trữ tệp PDF kết quả (thực hiện trên **eOffice**; QLCV chỉ lưu số/ký hiệu, ngày, trích yếu và trạng thái văn bản).
- Không tiếp nhận/trả kết quả TTHC trực tiếp cho tổ chức/công dân (thực hiện trên **Hệ thống Một cửa điện tử**; QLCV chỉ lưu mã hồ sơ để đối chiếu).
- Không chấm điểm xếp loại hành chính chính thức (chỉ cung cấp số liệu định lượng tham khảo).

---

## 2. Cơ cấu Tổ chức, Nhân sự & Phân công theo Quy chế (Tháng 12/2026)

### 2.1. Danh sách nhân sự, chức danh & địa bàn phụ trách (Phụ lục I & II)

> [!IMPORTANT]
> Trong **Tab Báo cáo & Đánh giá cuối năm**, hệ thống **chỉ hiển thị 03 chức danh hành chính chính thức**: `Trưởng phòng`, `Phó trưởng phòng`, `Chuyên viên` (viên chức biệt phái áp dụng như chuyên viên theo Điều 8.5). **Không** hiển thị chức danh `Tổ trưởng` ở bảng đánh giá.

| STT | Họ và tên | Vai trò hệ thống | Chức danh hiển thị báo cáo | Địa bàn phụ trách (Phụ lục II) | Tổ công tác / Vai trò đặc thù |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | **Nguyễn Văn Thành** | `TP` (Quyền TP) | Trưởng phòng | Phụ trách chung toàn Phòng | Tổ trưởng Tổ 1 (KH 403) & Tổ 2 (Cát); Quản trị phần mềm |
| 2 | **Nguyễn Đức Chung** | `PP` + `TT` | Phó trưởng phòng | Nghi Sơn (10 xã/phường) | Tổ trưởng Tổ 3 (Thăm dò/Trữ lượng/QH); Hội đồng thăm dò & đóng cửa mỏ; Tổng hợp BC chung |
| 3 | **Nguyễn Văn Tĩnh** | `PP` + `TT` | Phó trưởng phòng | Như Xuân, Thường Xuân | Tổ trưởng Tổ 4 (Tài chính KS, tiền cấp quyền, đấu giá) |
| 4 | **Lê Quang Chánh** | `PP` + `TT` | Phó trưởng phòng | Vĩnh Lộc, Bá Thước | Tổ trưởng Tổ 5 (Thanh tra, kiểm tra, pháp chế) |
| 5 | **Đới Xuân Anh** | `CV` | Chuyên viên | Cẩm Thủy, Thiệu Hóa, Quảng Xương | Thành viên Tổ theo địa bàn |
| 6 | **Lương Văn Hải** | `CV` | Chuyên viên | Thọ Xuân, Quan Sơn, Quan Hóa | Thành viên Tổ theo địa bàn |
| 7 | **Trương Thị Liên** | `CV` | Chuyên viên | Thạch Thành, Hậu Lộc, Nga Sơn | Giúp Phó TP Nguyễn Đức Chung tổng hợp BC, hội nghị, thi đua |
| 8 | **Trịnh Thị Quyên** | `CV` | Chuyên viên | Ngọc Lặc, Triệu Sơn | Thành viên Tổ theo địa bàn |
| 9 | **Vũ Đình Hùng** | `CV` / `TT` (Đ7.1) | Chuyên viên | Yên Định, Mường Lát | Theo dõi chung Tổ 2 (Cát); Chủ trì Đề án khu vực cấm HĐKS |
| 10 | **Nguyễn Thị Phương Thảo** | `CV` | Chuyên viên | Như Thanh, Nông Cống | Thành viên Tổ theo địa bàn |
| 11 | **Hoàng Thị Thu Thủy** | `CV` | Chuyên viên | Hà Trung, Hoằng Hóa, Sầm Sơn, Bỉm Sơn | Thành viên Tổ theo địa bàn |
| 12 | **Đặng Văn Thành** | `CV` (VC biệt phái) | Chuyên viên | TP Thanh Hóa cũ, Đông Sơn, Lang Chánh | Theo dõi chung Tổ 1 (KH 403); Đầu mối điều phối VLXD |
| 13 | **Lãnh đạo Sở** | `LDS` | Lãnh đạo Sở | Giám đốc / PGĐ phụ trách | Chỉ xem toàn Phòng & ghi ý kiến chỉ đạo (Điều 15) |

### 2.2. Danh sách các Tổ công tác chính thức (Phụ lục III)
1. **Tổ 1 – Tổ thực hiện Kế hoạch số 403/KH-UBND (xử lý vi phạm, tồn đọng):** Tổ trưởng: *Nguyễn Văn Thành* (Quyền TP); CV theo dõi chung: *Đặng Văn Thành*; báo cáo định kỳ trước ngày 15 hằng tháng.
2. **Tổ 2 – Tổ Khoáng sản cát:** Tổ trưởng: *Nguyễn Văn Thành* (Quyền TP); CV theo dõi chung: *Vũ Đình Hùng*.
3. **Tổ 3 – Tổ thăm dò, đánh giá trữ lượng, quy hoạch khoáng sản:** Tổ trưởng: *Nguyễn Đức Chung* (Phó TP).
4. **Tổ 4 – Tổ tài chính khoáng sản, tính tiền cấp quyền, đấu giá:** Tổ trưởng: *Nguyễn Văn Tĩnh* (Phó TP).
5. **Tổ 5 – Tổ thanh tra, kiểm tra, pháp chế:** Tổ trưởng: *Lê Quang Chánh* (Phó TP).
6. **Tổ phát sinh theo nhiệm vụ/đợt công tác (Điều 7.1):** Trưởng phòng có quyền thành lập thêm Tổ mới và chỉ định Tổ trưởng (Trưởng phòng, Phó Trưởng phòng, hoặc Chuyên viên khi cần thiết).

---

## 3. Ma trận Phân quyền & Quy tắc Chống Lạm quyền / Leo thang quyền

> [!CAUTION]
> **Bắt buộc kiểm tra phía Backend (Server-Side RBAC Middleware)** cho mọi API endpoint, không chỉ ẩn nút trên giao diện. Mọi yêu cầu vượt thẩm quyền phải trả về `HTTP 403 Forbidden`, ghi rõ điều khoản Quy chế bị vi phạm và lưu vết vào bảng `audit_logs`.

### 3.1. Phạm vi hiển thị dữ liệu (Data Visibility Scoping)

| Vai trò | Nhiệm vụ được thấy | Tổ công tác được thấy | Thành viên trong Báo cáo |
| :--- | :--- | :--- | :--- |
| **Trưởng phòng (`TP`)** | 100% toàn Phòng | Tất cả Tổ | 100% cán bộ Phòng |
| **Phó TP được ủy quyền (`PP_DEL`)** | 100% toàn Phòng | Tất cả Tổ | 100% cán bộ Phòng |
| **Phó Trưởng phòng (`PP`)** | **100% toàn Phòng** (xem đầy đủ như TP) | Tất cả Tổ | 100% cán bộ Phòng |
| **Tổ trưởng (`TT` – CV được giao)** | **Chỉ** nhiệm vụ thuộc Tổ mình phụ trách + việc mình chủ trì/phối hợp/theo dõi | **Chỉ** Tổ mình làm Tổ trưởng hoặc là thành viên | **Chỉ** thành viên trong Tổ phụ trách & bản thân |
| **Chuyên viên (`CV`)** | **Chỉ** việc mình **chủ trì** và **phối hợp** *(việc phối hợp đã hoàn thành tự ẩn khỏi danh sách đang làm, đưa vào tab Đã hoàn thành)* | **Chỉ** Tổ có chuyên viên là thành viên (trong Tổ chỉ hiện việc liên quan đến chuyên viên) | Chỉ số liệu cá nhân của mình |
| **Lãnh đạo Sở (`LDS`)** | 100% toàn Phòng (**Chỉ xem**) | Tất cả Tổ (**Chỉ xem**) | 100% cán bộ Phòng (**Chỉ xem**) |

### 3.2. Ma trận hành động & Chặn leo thang quyền (Điều 5 – Điều 15)

| Nhóm quyền / Action Code | `TP` | `PP_DEL` (Ủy quyền Đ5.7) | `PP` (Thường) | `TT` (CV giao Đ7.1) | `CV` | `LDS` | Ràng buộc chống lạm quyền |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `assign_any` (Giao/điều phối việc toàn phòng) | ✅ | Theo tick UQ | ❌ | ❌ | ❌ | ❌ | PP thường bị cắt toàn bộ nút giao việc toàn phòng |
| `import_eoffice` (Nhập tệp eOffice 4 bước) | ✅ | Theo tick UQ | ❌ | ❌ | ❌ | ❌ | Chỉ TP hoặc người được ủy quyền `assign` |
| `create_team` (Tạo Tổ công tác mới) | ✅ | Theo tick UQ | ❌ | ❌ | ❌ | ❌ | Điều 5.2 & 7.1 |
| `change_team_leader` (Chỉ định / Đổi Tổ trưởng) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | **Chỉ duy nhất TP** — cấm đổi cơ cấu tổ chức khi được UQ |
| `edit_team` (Sửa mô tả, tiến độ, thành viên Tổ) | ✅ | Theo tick UQ | Chỉ Tổ làm TT | Chỉ Tổ mình | ❌ | ❌ | Tổ trưởng không được sửa Tổ khác, không được tự đổi Tổ trưởng |
| `assign_in_team` (Giao việc trong Tổ) | ✅ | Theo tick UQ | Chỉ Tổ làm TT | Chỉ Tổ mình | ❌ | ❌ | **Khóa cứng** chỉ chọn thành viên thuộc Tổ; tự báo TP (Đ7.2) |
| `self_create_task` (Tự thêm việc cho chính mình) | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | Chủ trì khóa cứng là bản thân; nguồn `Tự thêm`; tự báo TP (Đ9.3) |
| `edit_task_execution` (Checklist, chuyển bước, tạm dừng) | ✅ | Theo tick UQ | Chủ trì hoặc Tổ làm TT | Chủ trì hoặc Tổ mình | **Chỉ việc chủ trì** | ❌ | Chuyên viên chỉ phối hợp **không** được sửa tiến độ/tạm dừng thay người chủ trì |
| `report_complete` (Báo cáo hoàn thành bằng số VB) | Việc chủ trì | Việc chủ trì | Việc chủ trì *(trình thẳng TP)* | Việc chủ trì *(trình thẳng TP)* | **Chỉ việc chủ trì** | ❌ | Phải đủ 100% checklist & việc con xong; không tải tệp |
| `give_coord_opinion` (Ý kiến phối hợp 24h) | ✅ | ✅ | ✅ | Tổ mình | ❌ | ❌ | Điều 6.2, 7.3, 10.3 |
| `approve_tt` (Tổ trưởng xác nhận / Trả lại CV) | Bỏ qua (Đ11.3) | Nếu là TT Tổ đó | **Chỉ Tổ mình làm TT** | **Chỉ Tổ mình** | ❌ | ❌ | Cấm Tổ trưởng Tổ này duyệt việc Tổ khác |
| `approve_tp` (TP xác nhận hoàn thành & Chấm 1–5★) | ✅ | Theo tick UQ | ❌ | ❌ | ❌ | ❌ | Điều 5.4 & 12.3: chỉ đóng việc khi TP/UQ xác nhận |
| `cancel_task` (Hủy nhiệm vụ, không dùng lại mã NV) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | Chỉ TP |
| `edit_own_schedule` (Lập/sửa lịch tuần bản thân) | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | Sửa sau duyệt tự gắn nhãn `MỚI` & báo TP (Đ13.1) |
| `approve_schedule` (Duyệt lịch tuần chung) | ✅ | Theo tick UQ | ❌ | ❌ | ❌ | ❌ | Điều 13.1 |
| `edit_mine` (Thêm/sửa CSDL mỏ dùng chung) | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | Lưu vết giá trị cũ → mới & tự báo TP (Đ14.2) |
| `delete_mine` / `undo_mine` (Xóa/hoàn tác mỏ) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | Chỉ TP |
| `manage_delegation` (Lập/hủy ủy quyền điều hành) | ✅ | **CẤM** | ❌ | ❌ | ❌ | ❌ | **Đ5.7:** Chỉ ủy quyền cho **Phó TP**; cấm ủy quyền tiếp! |
| `admin_system` (Quản trị tài khoản, quy trình, cấu hình) | ✅ | **CẤM** | ❌ | ❌ | ❌ | ❌ | Phụ lục I.1đ: Tuyệt đối chỉ TP / Quản trị CNTT |
| `give_lds_directive` (Ghi ý kiến chỉ đạo) | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | LĐS chỉ được ghi chỉ đạo & xem, cấm mọi thao tác sửa khác (Đ15) |

---

## 4. Luồng Hoạt động & Quy tắc Nghiệp vụ Cốt lõi

### 4.1. Vòng đời Nhiệm vụ & Luồng Xác nhận Hoàn thành 2 cấp (Điều 6.2, 7.4, 11, 12.3)

```mermaid
stateDiagram-v2
    [*] --> ChuaBatDau: Tạo mới / Nhập eOffice / Tự thêm (Cấp NV-xxxx)
    ChuaBatDau --> DangXuLy: Cập nhật tiến độ đầu tiên / Chuyển bước
    DangXuLy --> TamDung: Tạm dừng đồng hồ (Bắt buộc số VB + lý do)
    TamDung --> DangXuLy: Tiếp tục (Tự động lùi hạn)

    DangXuLy --> ChoTTDuyet: CV báo cáo xong (Thuộc Tổ có Tổ trưởng ≠ TP & ≠ CV)
    DangXuLy --> ChoTPDuyet: Báo cáo xong (Tổ do TP làm TT / Không thuộc Tổ / PP hoặc TT chủ trì)

    ChoTTDuyet --> DangXuLy: Tổ trưởng trả lại (Giữ hạn, +1 số lần trả lại)
    ChoTTDuyet --> ChoTPDuyet: Tổ trưởng xác nhận (Đ7.4)

    ChoTPDuyet --> DangXuLy: Trưởng phòng trả lại (Giữ hạn, +1 số lần trả lại)
    ChoTPDuyet --> HoanThanh: TP / Người UQ xác nhận & chấm 1-5 sao (Khóa chỉnh sửa)

    ChuaBatDau --> DaHuy: TP hủy (Có lý do, không tái sử dụng mã NV)
    DangXuLy --> DaHuy: TP hủy (Có lý do)
```

#### Quy tắc định tuyến báo cáo hoàn thành (`submitReportComplete`):
1. **Điều kiện chặn trước khi gửi:** Bắt buộc hoàn thành 100% mục checklist, không còn việc con chưa xong, và nhập ít nhất **01 văn bản kết quả trên eOffice** (số/ký hiệu, ngày, trích yếu, trạng thái: *Đã trình Lãnh đạo Sở ký* / *Đã ban hành*). **Không tải tệp đính kèm.**
2. **Ghi nhận ngày đúng hạn:** `report_date` tại bước này dùng để tính tỷ lệ hoàn thành đúng hạn của chuyên viên (`report_date <= due_date`), **không** phạt thời gian chờ Tổ trưởng/Trưởng phòng duyệt.
3. **Nhánh định tuyến theo Điều 6.2, 11.3, 11.4:**
   - Nếu `team_id IS NULL` **HOẶC** `team.leader_id == TP` (Tổ 403, Tổ Khoáng sản cát) **HOẶC** `owner.role == PP` **HOẶC** `owner.id == team.leader_id` → Chuyển thẳng **`Chờ Trưởng phòng xác nhận`** (`WAIT_TP`).
   - Các trường hợp còn lại → Chuyển **`Chờ Tổ trưởng xác nhận`** (`WAIT_TT`).

### 4.2. Quy tắc tính Thời hạn, Tạm dừng đồng hồ & Các mốc Chương III

| Quy định | Công thức / Tham số mặc định | Căn cứ Quy chế |
| :--- | :--- | :--- |
| **Ngày làm việc** | Thứ Hai – Thứ Sáu, trừ danh mục ngày nghỉ lễ/Tết theo năm (`holidays`) | Mục 8.1 PRD |
| **Kiểm tra thành phần TTHC** | Nhắc kiểm tra đủ/hợp lệ trong **02 ngày lịch** kể từ ngày tiếp nhận | Điều 10.1 |
| **Hạn từng bước TTHC** | `step[k].due = start_date + sum(step[1..k].working_days)` theo ngày làm việc | Mục 8.1 PRD |
| **Văn bản không ghi hạn** | Tự động gợi ý hạn = `ngày phân công + 07 ngày lịch` | Điều 10.2 |
| **Tạm dừng đồng hồ** | TTHC: đếm số **ngày làm việc** tạm dừng → cộng lùi hạn bước chưa xong & hạn cuối.<br>Việc thường: đếm **ngày lịch** → cộng lùi hạn cuối.<br>Cảnh báo nếu tạm dừng quá **30 ngày** | Điều 10.1 & Mục 8.2 PRD |
| **Thời hạn phối hợp / ký nháy** | Tổ trưởng / Phó TP cho ý kiến: **≤ 24 giờ**; Trưởng phòng ký nháy/duyệt: **≤ 24 giờ** (cảnh báo quá hạn duyệt trên Bảng điều hành) | Điều 10.3 |
| **Báo cáo nguy cơ trễ hạn** | Nhắc người chủ trì báo cáo lãnh đạo Phòng trước khi hết hạn ít nhất **02 ngày làm việc** | Điều 10.4 |
| **Lập lịch công tác tuần** | Hạn chót **16h30 Thứ Sáu** tuần liền trước; giao ban Phòng **sáng Thứ Hai** | Điều 13.1, 13.2 |

### 4.3. Hai bộ Quy tắc Tô màu Độc lập

#### A. Bảng 7 màu Tình trạng Nhiệm vụ (Áp dụng cho Danh sách, Kanban, Gantt, Excel)
Thứ tự ưu tiên xét: `Hoàn thành / Đã hủy` → `Chờ xác nhận` → `Tạm dừng` → `Quá hạn` → `Sắp hạn` → `Trong hạn`.
1. **Trong hạn (Xanh lá `#10B981`):** Còn `> 3 ngày lịch` đến hạn cuối.
2. **Sắp hạn (Vàng `#F59E0B`):** Còn `≤ 3 ngày lịch` (đếm cả Thứ 7, CN, lễ để không sót hạn sau kỳ nghỉ).
3. **Quá hạn (Đỏ `#EF4444`):** `today > due_date` hoặc quá hạn bước TTHC hiện tại.
4. **Tạm dừng (Xám `#6B7280`):** Đang tạm dừng đồng hồ (không bị tính quá hạn).
5. **Chờ Tổ trưởng duyệt (Xanh ngọc `#14B8A6`):** Nhắc Tổ trưởng nếu quá 24 giờ.
6. **Chờ Trưởng phòng duyệt (Tím `#8B5CF6`):** Nhắc Trưởng phòng nếu quá 24–48 giờ.
7. **Hoàn thành (Xanh dương `#3B82F6`):** Trưởng phòng đã xác nhận, khóa chỉnh sửa.

> [!TIP]
> Trên màn hình **Danh sách nhiệm vụ**, toàn bộ 7 trạng thái này (cộng nút `Tất cả`) hiển thị thành **dải nút 1-click** theo đúng thứ tự: `Tất cả` → `Trong hạn` → `Sắp hạn` → `Quá hạn` → `Tạm dừng` → `Chờ TT duyệt` → `Chờ TP duyệt` → `Hoàn thành` kèm số lượng đếm động theo bộ lọc hiện tại.

#### B. Bảng 3 màu Cập nhật nhanh Tiến độ hằng ngày (Trước 16h30 – Điều 12.1)
Tính theo hiệu số `diff = daysDiff(last_updated_date, today)`:
- **Xanh lá (`#10B981`):** `last_updated_date == today` — *Đã cập nhật trong ngày*.
- **Vàng (`#F59E0B`):** `diff == -1` (cập nhật lần cuối ngày hôm qua) — *Chưa cập nhật trong ngày*.
- **Đỏ (`#EF4444`):** `diff <= -2` — *Sang ngày sau vẫn chưa cập nhật (quá hạn cập nhật)*.

### 4.4. Luồng Nhập nhiệm vụ từ eOffice (4 bước)
```mermaid
flowchart LR
    B1["Bước 1: Tải tệp<br/>(.xlsx / .xls / .csv)"] --> B2["Bước 2: Đối chiếu cột<br/>(Tự áp mẫu đã lưu)"]
    B2 --> B3["Bước 3: Xem trước & Phân công<br/>(Phát hiện trùng, thiếu hạn → +7đ,<br/>gợi ý Chủ trì theo địa bàn/lịch sử)"]
    B3 --> B4["Bước 4: Tạo hàng loạt<br/>(Cấp NV-xxxx, nguồn eOffice,<br/>gửi thông báo ngay)"]
```

---

## 5. Thiết kế Giao diện (UI/UX Design System) đã chốt trên Prototype

Mọi màn hình code chính thức phải kế thừa chuẩn thiết kế đã được duyệt trên Prototype:
- **2 Chế độ màu (Light / Dark Mode):**
  - **Bản Sáng:** Nền `#F4F7FE`, thẻ trắng `#FFFFFF`, điểm nhấn xanh lam `#2563EB`.
  - **Bản Tối:** Nền đen than Obsidian `#0B0E11`, Sidebar/Header `#11151A`, thẻ `#161B22` viền `#232C37`, điểm nhấn **Xanh chanh Electric Lime `#A3E635`**, 7 màu dòng trạng thái tối dịu mắt có độ tương phản cao.
  - Có nút chuyển đổi **`Bản Sáng | Bản Tối`** ngay trong Menu dọc + nút chuyển nhanh trên Header, lưu theo `user_preferences`.
- **Typography:** Bộ font **Google Font `Be Vietnam Pro`** (`400, 500, 600, 700`). Tuyệt đối **không dùng cỡ chữ dưới `12px`**:
  - Mobile (`< 640px`): Nội dung `14–15px`, tiêu đề `18–20px`, ô nhập liệu `16px` (chống auto-zoom iOS), nhãn trạng thái `≥ 12.5px`, Bottom Nav `12px`.
  - Tablet (`640–1023px`): Nội dung `13–14.5px`.
  - PC (`≥ 1024px`): Bảng `12.5px`, nội dung `14–15.5px`.
- **Hệ thống Icon:** 100% **SVG nét mảnh tối giản** (`stroke-width: 1.85–2px`, chuẩn Heroicons/Lucide), **không dùng emoji** ở bất kỳ đâu trên giao diện.
- **Bố cục Fluid & Menu dọc thu gọn (Icon-Rail):**
  - PC giãn tràn 100% chiều rộng màn hình (không giới hạn `max-w-[1440px]` gây trống 2 bên).
  - **Menu Sidebar chính** và **Menu dọc Chuyên viên** (trong *Danh sách nhiệm vụ*) đều có nút **Thu gọn / Mở rộng**: khi thu gọn (`68–72px`) vẫn hiển thị trọn bộ icon/avatar + badge thông báo + tooltip tên mục. Tablet (`768–1199px`) mặc định mở ở chế độ Icon-Rail để ưu tiên chiều ngang bảng dữ liệu.
- **Hiển thị văn bản & Smart Tooltip:**
  - **PC (`≥ 1024px`) & Icon-Rail (`≥ 768px`):** Tự động hiện **Smart Floating Tooltip** khi trỏ chuột vào các phần tử chữ bị rút gọn (`...` / `line-clamp`) hoặc icon thu gọn.
  - **Mobile & Tablet (`< 1024px`):** Không cắt/che chữ (`white-space: normal`, tự động xuống dòng), toàn bộ bảng dữ liệu tự chuyển sang **Card View** (kèm viền màu trạng thái bên trái), Lịch tuần chuyển sang **chọn từng ngày T2–CN**, Kanban hỗ trợ **Snap-Scroll**, Modal mở dạng **Bottom-Sheet**.
- **Tỷ lệ cột bảng cân đối:** Cột nhiều nội dung (`Tên nhiệm vụ`, `Tên mỏ / Địa điểm`, `Doanh nghiệp`, `Xã/phường phụ trách`) luôn được cấp **25% – 48%** chiều rộng; các cột ngắn (`Mã NV`, `Hạn`, `Trạng thái`, `Zalo`, `Thao tác`) giữ gọn `whitespace-nowrap`, không bao giờ bị cắt mép phải.

---

## 6. Mô hình Dữ liệu (Database Schema – PostgreSQL)

```mermaid
erDiagram
    USERS ||--o{ TASKS : "owns (owner_id)"
    USERS ||--o{ TEAM_MEMBERS : "belongs_to"
    TEAMS ||--o{ TEAM_MEMBERS : "has"
    TEAMS ||--o{ TASKS : "contains"
    USERS ||--o{ TEAMS : "leads (leader_id)"
    PROCEDURES ||--o{ TASKS : "applies_to"
    MINES ||--o{ TASKS : "linked_to"
    USERS ||--o{ MINES : "tracks_area (owner_id)"
    TASKS ||--o{ TASK_PAUSES : "has"
    TASKS ||--o{ TASK_RESULT_DOCS : "has"
    TASKS ||--o{ TASK_LOGS : "has"
    USERS ||--o{ SCHEDULES : "registers"
    USERS ||--o{ DELEGATIONS : "delegates_to"
    USERS ||--o{ AUDIT_LOGS : "performs"
```

### Danh sách các bảng chính cần khởi tạo
1. `users`: `id`, `username`, `password_hash` (Argon2/bcrypt), `full_name`, `email`, `phone_zalo`, `zalo_verified`, `system_role` (`TP|PP|CV|LDS|ADMIN`), `official_title` (`Trưởng phòng|Phó trưởng phòng|Chuyên viên|Lãnh đạo Sở`), `area_summary`, `communes_list`, `is_active`, `failed_login_count`, `locked_until`, `theme_pref`, `notif_prefs` (JSONB).
2. `teams`: `id`, `name`, `type` (`REGULAR|PROJECT`), `description`, `leader_id` (FK `users`), `coordinator_id` (FK `users`), `progress_pct`, `start_date`, `end_date`, `milestones` (JSONB), `is_archived`.
3. `team_members`: `team_id`, `user_id`, `joined_at`.
4. `procedures`: `id`, `name`, `total_working_days`, `steps` (JSONB: `[{order, name, working_days}]`), `default_checklist` (JSONB).
5. `tasks`: `id` (PK), `code` (`NV-xxxx` UNIQUE sequence, never reused), `parent_task_id` (FK self), `title`, `type`, `source` (`EOFFICE|TP_ASSIGN|TT_ASSIGN|SELF`), `doc_in_no`, `one_stop_code`, `org_name`, `mine_id` (FK `mines`), `procedure_id` (FK `procedures`), `current_step_index`, `owner_id`, `co_owner_ids` (UUID[]), `watcher_ids` (UUID[]), `team_id`, `priority`, `start_date`, `due_date`, `status` (`NOT_STARTED|IN_PROGRESS|PAUSED|WAIT_TT|WAIT_TP|COMPLETED|CANCELED`), `progress_pct`, `has_blocker`, `blocker_note`, `last_progress_updated_at`, `report_submitted_at`, `completed_at`, `tt_note`, `tp_note`, `quality_rating` (1–5), `returned_count`, `checklist` (JSONB), `repeat_rule`, `cancel_reason`.
6. `task_pauses`: `id`, `task_id`, `started_at`, `resumed_at`, `reason`, `doc_no`, `paused_days_applied`, `created_by`.
7. `task_result_docs`: `id`, `task_id`, `doc_no`, `doc_date`, `summary`, `eoffice_status` (`SUBMITTED_LDS|ISSUED`).
8. `task_logs`: `id`, `task_id`, `actor_id`, `on_behalf_of_tp` (BOOLEAN), `log_type` (`PROGRESS|COMMENT|COORD_OPINION|LDS_DIRECTIVE|STATUS|ASSIGN`), `content`, `created_at`.
9. `mines`: `id`, `name`, `mineral_type`, `commune`, `area_ha`, `coords_vn2000`, `company_name`, `license_no`, `issuer`, `issue_date`, `expiry_date`, `reserve_total`, `reserve_remaining`, `capacity_year`, `grant_method`, `status`, `owner_id`, `updated_by`, `updated_at`, `history` (JSONB).
10. `schedules`: `id`, `user_id`, `week_start_date`, `day_of_week` (0–6), `slot` (`AM|PM`), `type`, `content`, `task_id`, `is_modified_after_approval`, `updated_at`.
11. `schedule_weeks`: `week_start_date` (PK), `is_approved`, `approved_by`, `approved_at`, `on_behalf_of_tp`.
12. `delegations`: `id`, `delegator_id`, `delegatee_id` *(CHECK role = PP)*, `starts_at`, `ends_at`, `reason`, `permissions` (JSONB: `{assign, approve, schedule, reports}`), `status` (`SCHEDULED|ACTIVE|REVOKED|EXPIRED`), `revoked_at`.
13. `eoffice_column_mappings`: `id`, `name`, `mapping_json`, `is_default`.
14. `holidays`: `holiday_date` (PK), `name`, `year`.
15. `notifications` & `outbox_messages` (Email / Zalo ZBS logs) & `audit_logs` (append-only, cấm UPDATE/DELETE).

---

## 7. Kiến trúc Chia Module để Bắt đầu Code

Kiến trúc chính thức đã chốt: **Modular Monolith – Monorepo 100% TypeScript (`pnpm` workspaces / Turborepo)**, đóng gói triển khai trên máy chủ Sở/Tỉnh bằng **Docker Compose**:
- **`apps/web` (Frontend):** **Next.js (App Router) + TypeScript + Tailwind CSS** — kế thừa trực tiếp hệ token Light/Dark (Obsidian `#0B0E11` + Electric Lime `#A3E635`), font `Be Vietnam Pro`, bộ SVG icons tối giản, Icon-Rail sidebar thu gọn và responsive Mobile/Tablet/PC từ bản Prototype đã nghiệm thu.
- **`apps/api` (Backend):** **NestJS + TypeScript + Prisma ORM + PostgreSQL 16 + Redis/BullMQ** — triển khai **Server-Side RBAC Guard Middleware** bảo vệ mọi endpoint theo ma trận Quy chế Mục 3, hàng đợi Cron nhắc việc định kỳ, xuất báo cáo Excel (`ExcelJS`) & Word (`docx`).
- **`packages/shared` (Dùng chung):** TypeScript interfaces/types, schema validation (`Zod` / DTOs), hằng số trạng thái & hàm kiểm tra chính sách phân quyền (`canDo`) dùng thống nhất giữa Frontend và Backend nhằm loại bỏ sai lệch quyền.

### Phân chia 10 Module Lập trình

| Module | Phạm vi chức năng & API chính | Thứ tự ưu tiên |
| :--- | :--- | :---: |
| **M01. Auth, RBAC & Audit** | Đăng nhập, chính sách mật khẩu mạnh (`TK-03`), khóa 15p sau 5 lần sai, JWT/Session timeout 30p, reset mật khẩu qua email 1 lần/30p; **RBAC Guard Middleware** kiểm tra toàn bộ ma trận Mục 3; Nhật ký bất biến `audit_logs`. | Sprint 1 (P1) |
| **M02. Core Tasks & Workflow** | CRUD Nhiệm vụ + sinh mã tuần tự `NV-xxxx`, việc con, phân công/chuyển giao, checklist, bình luận/`@mention`, ý kiến phối hợp 24h, ý kiến chỉ đạo LĐS; luồng báo cáo hoàn thành & duyệt 2 cấp (`WAIT_TT → WAIT_TP → COMPLETED`) theo Điều 11. | Sprint 1 (P1) |
| **M03. Views, Filters & Quick Update** | API Bảng điều hành theo scope vai trò, Danh sách nhiệm vụ (bộ lọc 1-click 7 trạng thái + lọc chuyên viên), Việc của tôi (gộp chủ trì/phối hợp, tách việc phối hợp đã xong), Cập nhật nhanh 16h30 (3 màu Xanh/Vàng/Đỏ), Xuất Excel `.xlsx` giữ 7 màu + AutoFilter + sheet tổng hợp. | Sprint 1 (P1) |
| **M04. eOffice 4-Step Importer** | Upload `.xlsx/.xls/.csv`, lưu/áp mẫu đối chiếu cột, phát hiện dòng trùng (`doc_in_no + doc_date`), tự điền hạn `+7 ngày lịch` cho dòng thiếu hạn (Đ10.2), gợi ý Chủ trì theo địa bàn/lịch sử, tạo hàng loạt. | Sprint 2 (P1) |
| **M05. Weekly Schedule** | Bảng lịch tuần đủ 7 ngày (Sáng/Chiều), khai báo "không có lịch", TP duyệt lịch tuần, gắn nhãn `MỚI` & báo TP khi sửa sau duyệt, cảnh báo trùng lịch & nghỉ phép có việc sắp hạn, xuất PDF niêm yết. | Sprint 2 (P1) |
| **M06. Delegation (Ủy quyền Đ5.7)** | Thiết lập ủy quyền chỉ cho Phó TP, kiểm soát phạm vi quyền động theo thời gian thực (`starts_at`–`ends_at`), hủy trước hạn, gắn nhãn `on_behalf_of_tp` vào mọi log/duyệt, chặn cứng leo thang quyền. | Sprint 2 (P1) |
| **M07. TTHC Engine & Pause Clock** | Cấu hình 6 quy trình mẫu + `holidays`, tính hạn ngày làm việc từng bước, Kanban kéo/chuyển bước, tạm dừng & tiếp tục đồng hồ tự động lùi hạn (ngày làm việc cho TTHC, ngày lịch cho việc thường). | Sprint 3 (P2) |
| **M08. Working Groups (Tổ công tác)** | CRUD Tổ (TP), sửa thông tin Tổ (TP & đúng Tổ trưởng), phân công khóa phạm vi thành viên Tổ, 8 chế độ xem (Theo tuần, Gantt & mốc, Chờ TT duyệt, Danh sách, Kanban, Dòng hoạt động, Lịch, Thành viên). | Sprint 3 (P2) |
| **M09. Mines Database & Reports** | CSDL mỏ dạng Sheet gắn địa bàn Phụ lục II, lịch sử cũ → mới, hoàn tác/xóa (chỉ TP), cảnh báo GP ≤ 6 tháng & tạo nhanh NV rà soát, nhập/xuất Excel; Báo cáo kỳ & đánh giá cuối năm (chỉ 3 chức danh chính thức), xuất Word/Excel. | Sprint 4 (P2) |
| **M10. Notification & Scheduler Jobs** | Cron chạy nền: nhắc sắp hạn mỗi sáng, quá hạn, quá 24h chờ duyệt TT/TP, nhắc cập nhật 16h30, nhắc lập lịch 16h30 Thứ Sáu, nhắc tạm dừng > 30 ngày, nhắc KT hồ sơ TTHC 02 ngày; gửi App + Email SMTP + Zalo ZBS (tôn trọng giờ im lặng 21h00–06h30). | Sprint 2–4 (P1/P2) |

---

## 8. Yêu cầu Phi chức năng & Nghiệm thu (NFR & QA Checklist)

1. **Hiệu năng:** Tải danh sách 2.000 nhiệm vụ `< 2 giây`; xuất Excel 2.000 dòng `< 5 giây`; đáp ứng 25+ người dùng đồng thời.
2. **An toàn thông tin:** Triển khai on-premise tại hạ tầng Sở/Tỉnh (HTTPS), không lưu dữ liệu hồ sơ trên đám mây nước ngoài; không đưa nội dung hồ sơ vào tin nhắn Zalo ZBS; sao lưu PostgreSQL hằng ngày (giữ tối thiểu 30 bản); không xóa cứng bản ghi nhiệm vụ/tài khoản.
3. **Bộ Test Case Nghiệm thu Bắt buộc (Security & Workflow):**
   - **TC-RBAC-01:** Phó TP (không ủy quyền) gọi API `POST /tasks` giao cho người khác hoặc `POST /tasks/:id/approve-tp` → phải nhận `403 Forbidden`.
   - **TC-RBAC-02:** Phó TP được ủy quyền gọi API tạo ủy quyền tiếp hoặc vào `/admin/users` → phải nhận `403 Forbidden`.
   - **TC-RBAC-03:** Tổ trưởng Tổ 6 cố tình truyền `owner_id` của thành viên ngoài Tổ 6 hoặc duyệt việc của Tổ 3 → phải nhận `403 Forbidden`.
   - **TC-RBAC-04:** Chuyên viên gọi API `GET /tasks` hoặc `GET /teams` → chỉ trả về bản ghi mà chuyên viên là chủ trì/phối hợp hoặc thành viên; cố báo cáo hoàn thành việc chỉ phối hợp → `403 Forbidden`.
   - **TC-RBAC-05:** Lãnh đạo Sở gọi bất kỳ endpoint `POST/PUT/PATCH/DELETE` nào ngoại trừ ghi ý kiến chỉ đạo → `403 Forbidden`.
   - **TC-FLOW-01:** Chuyên viên báo cáo việc thuộc *Tổ 1 (KH 403)* (TP làm Tổ trưởng) → tự bỏ qua `WAIT_TT`, vào thẳng `WAIT_TP`.
   - **TC-FLOW-02:** Chuyên viên báo cáo việc thuộc *Tổ 3* (Phó TP Nguyễn Đức Chung làm Tổ trưởng) → vào `WAIT_TT` → Tổ trưởng trả lại (`returned_count = 1`, hạn giữ nguyên) → báo cáo lại → Tổ trưởng xác nhận → `WAIT_TP` → TP chấm 5★ → `COMPLETED` (khóa sửa).
   - **TC-CLOCK-01:** Hồ sơ TTHC tạm dừng 7 ngày làm việc (vắt qua cuối tuần/lễ) → tiếp tục tự lùi hạn đúng 7 ngày làm việc.
   - **TC-QU-01:** Trên màn hình Cập nhật nhanh: việc cập nhật hôm nay màu xanh, hôm qua màu vàng, trước hôm qua màu đỏ; lưu cập nhật xong chuyển ngay sang màu xanh.

---

## 9. Trạng thái các đầu mục đầu vào trước & trong giai đoạn lập trình (Pre-Dev Checklist)
1. **Stack lập trình chính thức — `[ĐÃ CHỐT]`:** **Next.js (App Router) + NestJS + PostgreSQL 16 + Prisma + Redis/BullMQ (toàn bộ TypeScript)**.
2. **Tệp mẫu thật từ eOffice & mẫu Word báo cáo của Sở — `[Bổ sung sau]`:** Có thể khởi tạo mã nguồn trước bằng cấu trúc mapping động (`eoffice_column_mappings`) và mẫu báo cáo chuẩn; khi nhận tệp thật sẽ cấu hình trực tiếp mà không phải sửa lõi nghiệp vụ.
3. **Danh mục ngày nghỉ lễ 2026–2027 & số ngày từng bước 6 quy trình TTHC — `[Bổ sung sau]`:** Khởi tạo trước theo bảng cấu hình động (`holidays`, `procedures`), cho phép Quản trị/Trưởng phòng tinh chỉnh trên giao diện.
4. **Thông tin hạ tầng & kết nối (Máy chủ Sở, SMTP Email công vụ, Zalo OA) — `[Bổ sung sau]`:** Cấu hình hoàn toàn qua biến môi trường (`.env`) và bộ chuyển đổi kênh thông báo (Adapter pattern), không chặn tiến độ phát triển các Sprint lõi.
