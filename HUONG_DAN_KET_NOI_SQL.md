# Hướng dẫn File Mẫu Excel & Kết Nối Cơ Sở Dữ Liệu SQL (AccWork)

## 1. Hệ quản trị SQL mà ứng dụng sử dụng
AccWork sử dụng **PostgreSQL (phiên bản 14 trở lên)** qua driver `pg` tại backend (`src/server/db.ts` và `src/server/api.ts`).
Khi chưa cấu hình hoặc chưa bật máy chủ PostgreSQL, hệ thống **tự động chạy chế độ dự phòng an toàn** bằng kho lưu trữ bền vững cục bộ (`.data/accwork_store.json`) để toàn bộ tính năng vẫn hoạt động bình thường.

---

## 2. Danh sách các file mẫu Excel đã tạo sẵn
Bạn có thể tải trực tiếp trong mục **Cổng kết nối & Dữ liệu -> 1. Cổng Nhập Excel (2 Chế Độ)** hoặc lấy trực tiếp từ thư mục `public/templates/`:
- `public/templates/Mau_Nhap_Cong_Ty_Va_5_The.xlsx` — Mẫu nhập tổng hợp Doanh nghiệp (kèm tự phân bổ sang Kê khai, Ngân hàng, Trang truy cập, Nhập liệu, Công việc, Cán bộ).
- `public/templates/Mau_Nhap_Ho_Kinh_Doanh_Va_5_The.xlsx` — Mẫu nhập tổng hợp Hộ kinh doanh.
- `public/templates/Mau_Nhap_Ngan_Hang_Nhieu_TK.xlsx` — Mẫu nhập nhiều tài khoản ngân hàng & tình trạng khoản vay trên từng công ty.

---

## 3. Cần thêm / chỉnh những file nào để kết nối SQL?
Để kết nối ứng dụng với máy chủ **PostgreSQL**, bạn chỉ cần kiểm tra và chuẩn bị đúng 4 file sau:

1. **`.env`** *(Bắt buộc tự tạo ở thư mục gốc bằng cách copy từ `.env.example`)*
   ```env
   PORT=3000
   DATABASE_URL="postgresql://postgres:MAT_KHAU_CUA_BAN@localhost:5432/accwork_db"
   ```
   *(Nếu dùng Cloud SQL / Supabase / Neon / Railway, chỉ cần dán Connection String vào `DATABASE_URL`)*

2. **`docker-compose.yml`** *(Đã tạo sẵn ở thư mục gốc nếu bạn muốn bật PostgreSQL nhanh bằng Docker)*
   Chạy 1 lệnh:
   ```bash
   docker compose up -d
   ```
   Docker sẽ tự tạo database `accwork_db` và tự chạy 2 file SQL khởi tạo trong thư mục `database/`.

3. **`database/01_schema_postgresql.sql`** *(Đã có sẵn)*
   Chứa toàn bộ cấu trúc bảng (Công ty, Tờ khai thuế, Ngân hàng, Khoản vay, Trang truy cập, Nhập liệu, Công việc, Cán bộ quản lý, Nhật ký, Phân quyền, API Keys & Webhooks).
   > Mẹo: Khi đã có PostgreSQL và file `.env`, ứng dụng sẽ **tự động chạy Auto-Migration** lúc khởi động hoặc khi bạn bấm nút **"Auto-Migration"** trong mục *Cổng kết nối & Dữ liệu -> 3. Lưu Trữ & PostgreSQL*, nên bạn không cần chạy tay nếu không muốn.

4. **`database/02_seed_sample_data.sql`** *(Tùy chọn — đã có sẵn)*
   Chạy bằng `psql` hoặc pgAdmin nếu muốn nạp sẵn vài dòng dữ liệu mẫu vào PostgreSQL:
   ```bash
   psql "$DATABASE_URL" -f database/01_schema_postgresql.sql
   psql "$DATABASE_URL" -f database/02_seed_sample_data.sql
   ```

---

## 4. Quy trình kết nối nhanh (3 bước)
1. Cài/bật **PostgreSQL 14+** (qua `docker compose up -d`, cài trực tiếp trên Windows/macOS, hoặc tạo DB trên Cloud SQL / Supabase / Neon).
2. Tạo file **`.env`** ở thư mục gốc từ `.env.example` và điền `DATABASE_URL`.
3. Khởi động lại server (`npm run dev`), vào **Cổng kết nối & Dữ liệu -> 3. Lưu Trữ & PostgreSQL**, bấm **Kiểm tra** -> thấy trạng thái **Đang hoạt động (PostgreSQL)** -> bấm **Auto-Migration** -> bấm **Đồng bộ dữ liệu** để đẩy toàn bộ dữ liệu hiện có lên SQL.
