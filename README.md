# SDL Order Desk · MVP 1.0

Demo UAT Web quản lý catalogue, báo giá, đơn bán sỉ và Walmart Marketplace, invoice, xuất kho, theo dõi tồn và nhập hàng.

- [Demo trực tuyến](https://web-production-64f64980.up.railway.app)
- Dữ liệu ban đầu ở `seed-data.json` và `seed-data.sql`.

![alt text](image.png)

## Chạy ứng dụng

Yêu cầu Node.js 22 và npm.

```powershell
npm ci
npm run dev
```

Mở `http://localhost:3000`. Backend mặc định dùng PostgreSQL nhúng qua PGlite trong bộ nhớ. Đặt `ODM_DATA_DIR` để lưu dữ liệu cục bộ qua lần khởi động. Đặt `DATABASE_URL` để dùng PostgreSQL bên ngoài. Tài khoản DB cần quyền tạo schema trong cơ sở dữ liệu dành cho demo. Ứng dụng tự tạo dữ liệu ban đầu, sau đó tách thay đổi theo phiên trình duyệt.

```powershell
npm run check
npm run build
npm start
```

## Kiểm thử UAT

Chạy ứng dụng trước, sau đó dùng Chrome cài sẵn trên Windows hoặc cài trình duyệt kiểm thử bằng `npx playwright install chromium`.

```powershell
$env:ODM_UAT_URL = 'http://localhost:3000'
npm run test:uat
```

Bài kiểm thử dùng phiên trình duyệt riêng và ghi ảnh chụp cùng chứng từ in vào `test-results/`. Trong Đơn bán, mở `SO-DEMO-010`. Sau đó vào Đơn nhập mở `PO-DEMO-003` để kiểm tra tồn của `LNS217` đi từ 7 xuống 5 rồi tăng lên 25. Cảnh báo giảm từ 3 xuống 1.

## Triển khai lại từ mã nguồn

Đặt `DATABASE_URL` cho môi trường cloud và cấu hình `npm run build` cùng `npm start` trên máy chủ Node.js. Khi dùng Railway, Web có thể tham chiếu `Postgres.DATABASE_URL` từ dịch vụ PostgreSQL trong cùng môi trường. Bản live bàn giao được tải lên Railway bằng gói mã nguồn của workspace.
