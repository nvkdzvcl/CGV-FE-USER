# CGV-FE-USER: Website đặt vé xem phim CineMatrix

Giao diện web dành cho khách hàng của hệ thống đặt vé xem phim trực tuyến CineMatrix (đồ án môn Quản lý dự án phần mềm, nhóm 20, Trường Đại học Sài Gòn). Ứng dụng là một SPA viết bằng React, gọi backend microservices qua Kong API Gateway và đăng nhập qua Keycloak.

| Thành phần | Kho mã |
|---|---|
| Backend (Spring Boot microservices) | [lhhuy02012005/CGV](https://github.com/lhhuy02012005/CGV) |
| Website khách hàng (kho này) | [nvkdzvcl/CGV-FE-USER](https://github.com/nvkdzvcl/CGV-FE-USER) |
| Trang quản trị | [nvkdzvcl/CGV-FE-ADMIN](https://github.com/nvkdzvcl/CGV-FE-ADMIN) |

## Mục lục

- [Tính năng](#tính-năng)
- [Công nghệ](#công-nghệ)
- [Yêu cầu](#yêu-cầu)
- [Cài đặt và chạy](#cài-đặt-và-chạy)
- [Biến môi trường](#biến-môi-trường)
- [Các lệnh npm](#các-lệnh-npm)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Kết nối backend](#kết-nối-backend)
- [Triển khai](#triển-khai)

## Tính năng

### Xem phim và lịch chiếu

| Đường dẫn | Trang | Nội dung chính |
|---|---|---|
| `/` | Trang chủ | Banner phim nổi bật, đặt vé nhanh (phim → rạp → ngày → suất), phim đang chiếu và sắp chiếu |
| `/movies` | Danh sách phim | Lọc theo độ tuổi, thể loại, quốc gia; sắp xếp; kết quả tìm kiếm từ ô tìm trên thanh điều hướng (`?q=`) |
| `/movies/:id` | Chi tiết phim | Thông tin phim, diễn viên, trailer, lịch chiếu theo ngày và theo rạp |
| `/cinemas` | Rạp chiếu | Lọc rạp theo khu vực, tìm rạp gần tôi, xem lịch chiếu của từng rạp |
| `/promotions` | Ưu đãi | Mã giảm giá đang áp dụng, quyền lợi theo hạng thành viên |

Danh sách phim và rạp tự cập nhật khi quản trị viên đổi trạng thái, nhờ luồng sự kiện SSE `/catalogs/realtime/stream`.

### Đặt vé và thanh toán

1. Chọn suất chiếu trong modal lịch chiếu (ngày, khu vực, rạp gần tôi, định dạng 2D/3D/IMAX/4DX, phụ đề hoặc lồng tiếng).
2. Chọn ghế trên sơ đồ phòng chiếu. Ghế thường, VIP và Sweetbox có màu riêng; ghế Sweetbox luôn được chọn theo cặp.
3. Ghế được giữ trong 4 phút bằng khóa Redis ở backend. Người khác đang xem cùng suất thấy ghế đổi trạng thái ngay qua WebSocket.
4. Áp mã giảm giá, rồi chuyển sang cổng VNPay để thanh toán.
5. Khi VNPay chuyển về `/payment/vnpay-return`, trang này hiển thị kết quả; vé điện tử kèm mã QR xuất hiện trong "Vé của tôi".

Phải đăng nhập mới chọn được ghế. Đơn chờ thanh toán được đọc lại từ backend, nên tải lại trang hay đổi thiết bị vẫn tiếp tục thanh toán được.

### Tài khoản

- Đăng nhập bằng email và mật khẩu, hoặc bằng Google qua Keycloak (`/oauth/callback`).
- Đăng ký có xác thực OTP gửi qua email; quên mật khẩu cũng dùng OTP.
- Trang `/profile` gồm 5 thẻ:
  - **Thông tin tài khoản:** họ tên, số điện thoại, ngày sinh, giới tính, địa chỉ 2 cấp (tỉnh/thành phố và phường/xã theo đơn vị hành chính từ 01/7/2025).
  - **Hạng thành viên:** hạng hiện tại, chi tiêu trong năm, mức còn thiếu để lên hạng.
  - **Vé của tôi:** vé đã thanh toán, đơn chờ thanh toán, vé điện tử có mã QR, gửi yêu cầu hủy vé.
  - **Đổi mật khẩu:** tài khoản chỉ đăng nhập bằng Google có thể tạo mật khẩu ở đây.
  - **Đăng nhập Google:** hướng dẫn đăng nhập bằng Google; trạng thái liên kết do Keycloak quản lý.

## Công nghệ

| Hạng mục | Thư viện |
|---|---|
| Giao diện | React 19, React Router 7 |
| Công cụ build | Vite 8 với `@vitejs/plugin-react` |
| Biểu tượng | `lucide-react` |
| Mã QR vé | `qrcode` |
| Kiểm tra mã | `oxlint` |
| CSS | CSS thuần, biến thiết kế trong `src/styles/variables.css`, giao diện tối |

## Yêu cầu

- Node.js 20.19 trở lên (hoặc 22.12 trở lên), theo yêu cầu của Vite 8.
- Backend CineMatrix đang chạy: Kong ở cổng `8000`, Keycloak ở cổng `8180`. Cách khởi động backend xem trong README của kho backend.

## Cài đặt và chạy

```bash
git clone https://github.com/nvkdzvcl/CGV-FE-USER.git
cd CGV-FE-USER
npm install

# tạo file cấu hình cho môi trường dev
cp .env.example .env.development

npm run dev
```

Mở <http://localhost:5173>.

## Biến môi trường

Vite chỉ đưa các biến có tiền tố `VITE_` vào mã phía trình duyệt, và người dùng xem được mọi giá trị này, nên không đặt bí mật nào vào đây. Mẫu đầy đủ nằm trong [`.env.example`](.env.example).

| Biến | Giá trị khi chạy local | Ý nghĩa |
|---|---|---|
| `VITE_API_GATEWAY_URL` | `http://localhost:8000` | Địa chỉ Kong API Gateway |
| `VITE_WS_URL` | `ws://localhost:8000/api/v1/ws/seats` | WebSocket cập nhật trạng thái ghế |
| `VITE_KEYCLOAK_URL` | `http://localhost:8180` | Máy chủ Keycloak |
| `VITE_KEYCLOAK_REALM` | `cgv-realm` | Realm Keycloak |
| `VITE_KEYCLOAK_CLIENT_ID` | `CGV_App` | Client dùng cho đăng nhập Google |
| `VITE_OTP_EXPIRY_SECONDS` | `300` | Thời gian hiệu lực OTP (giây) |
| `VITE_OTP_RESEND_COOLDOWN` | `30` | Thời gian chờ trước khi gửi lại OTP (giây) |
| `VITE_ENABLE_MOCK_FALLBACK` | `false` | `true`: dùng dữ liệu mẫu khi một service chưa bật; `false`: chỉ dùng backend thật |

File theo môi trường: `.env.development` cho `npm run dev`, `.env.production` cho `npm run build` và `npm run dev:prod`.

## Các lệnh npm

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy dev server có hot reload |
| `npm run dev:prod` | Chạy dev server với cấu hình `.env.production` |
| `npm run build` | Build bản production vào `dist/` |
| `npm run build:dev` | Build với cấu hình `.env.development` |
| `npm run preview` | Xem thử bản build trong `dist/` |
| `npm run lint` | Kiểm tra mã bằng oxlint |

Thư mục `scripts/` có các script kiểm tra nhanh API thật (cần backend đang chạy), ví dụ:

```bash
node scripts/check-seat-map.mjs        # sơ đồ ghế của suất chiếu gần nhất
node scripts/check-movie-detail.mjs    # dữ liệu trang chi tiết phim
```

## Cấu trúc thư mục

```text
src/
├── App.jsx              # định tuyến, modal lịch chiếu và modal chọn ghế
├── pages/               # mỗi trang một file (Home, Movies, MovieDetail, Cinemas, Promotions, Profile, ...)
├── components/          # SeatPickerModal, MovieScheduleModal, AuthModal, TicketDetailModal, ...
├── services/            # api.js (gọi gateway), authService, userService, realtimeService (SSE)
├── hooks/               # useAuth, useSeatSocket (WebSocket ghế)
├── context/             # AuthContext
├── utils/               # lịch chiếu, tiện ích rạp, địa chỉ hành chính
├── data/                # dữ liệu mẫu dùng khi bật mock fallback
└── styles/              # CSS theo từng trang và biến thiết kế
public/data/vn-address.json   # 34 tỉnh/thành và phường/xã cho form địa chỉ
```

## Kết nối backend

Mọi yêu cầu đi qua Kong tại `VITE_API_GATEWAY_URL`, tiền tố `/api/v1`:

| Nhóm API | Service phía backend | Dùng cho |
|---|---|---|
| `/auth`, `/users`, `/membership-tiers` | Identity Service | Đăng nhập, đăng ký, hồ sơ, hạng thành viên |
| `/catalogs/...` | Catalog Service | Phim, rạp, phòng, ghế, suất chiếu, SSE cập nhật |
| `/bookings/...`, `/ws/seats` | Booking Service | Giữ ghế, tạo đơn, vé của tôi, WebSocket ghế |
| `/payments/...` | Payment Service | Tạo URL VNPay, xác nhận kết quả thanh toán |
| `/marketings/promotions/...` | Marketing Service | Mã giảm giá |

Access token được gửi trong header `Authorization: Bearer ...`. Khi API trả về 401, `services/api.js` tự làm mới token bằng refresh token rồi gửi lại yêu cầu.

## Triển khai

Dự án triển khai trên Vercel. File [`vercel.json`](vercel.json) chuyển mọi đường dẫn về `index.html` để React Router xử lý, nhờ vậy mở thẳng `/movies/:id` hay `/payment/vnpay-return` không bị lỗi 404. Khi triển khai, đặt các biến `VITE_*` trong phần Environment Variables của Vercel, trỏ tới gateway và Keycloak của môi trường production.
