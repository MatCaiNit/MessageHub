# MessageHub

Hệ thống nhắn tin thời gian thực kết hợp giao tiếp với thiết bị nhúng ESP32. Người dùng trò chuyện 1-1 hoặc theo nhóm. Thiết bị ESP32 tham gia hội thoại như một thành viên: gửi số liệu cảm biến, gửi cảnh báo và nhận lệnh điều khiển từ ứng dụng.

Đề tài khóa luận tốt nghiệp "Xây dựng hệ thống giao tiếp thiết bị nhúng", Trường Đại học Công nghệ, ĐHQGHN.

## Thành phần

| Thư mục | Nội dung | Công nghệ |
|---|---|---|
| `backend/` | REST API và máy chủ thời gian thực | Node.js, Express, Socket.IO, MongoDB (Mongoose) |
| `frontend/` | Ứng dụng cho điện thoại và trình duyệt, dùng chung một mã nguồn | React Native, Expo, react-native-web |
| `firmware/esp32_messagehub/` | Chương trình cho board ESP32 | Arduino (ESP32 core) |



## Chức năng

- Tài khoản:
  - đăng ký, đăng nhập bằng JWT (access token 15 phút, refresh token 7 ngày, lưu dạng băm SHA-256);
  - đăng xuất, đăng xuất mọi thiết bị;
  - sửa thông tin, đổi mật khẩu.
- Nhắn tin:
  - chat 1-1 và chat nhóm, gửi ảnh và tệp (tối đa 15 MB), emoji;
  - trạng thái đang gõ, đã xem, trực tuyến;
  - thu hồi, xóa tin nhắn;
  - tải lịch sử theo trang.
- Nhóm:
  - tạo nhóm, rời nhóm;
  - quản trị viên thêm, xóa thành viên và đổi tên nhóm;
  - danh sách hội thoại cập nhật ngay khi nhóm thay đổi.
- Thiết bị:
  - đăng ký thiết bị và nhận API key;
  - thu hồi, tạo lại khóa;
  - chia sẻ cho người khác theo dõi;
  - chỉ chủ sở hữu được điều khiển.
- Điều khiển: bật, tắt đầu ra (đèn LED) và bật, tắt từng cảm biến từ ứng dụng.
- Dashboard: số liệu trực tiếp và biểu đồ theo các khoảng 1 giờ, 6 giờ, 24 giờ, 7 ngày.

## Yêu cầu

- Node.js 18 trở lên và npm.
- Một cơ sở dữ liệu MongoDB, ví dụ MongoDB Atlas bản miễn phí.
- Điện thoại Android cài Expo Go đúng phiên bản SDK của project (hiện là SDK 57), hoặc chỉ dùng trình duyệt.
- Arduino IDE có ESP32 core, nếu nạp firmware.

## Chạy backend

```bash
cd backend
npm install
```

Tạo file `backend/.env`:

```env
PORT=3000
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>/<database>
# Hoặc : MONGO_URI=mongodb://localhost:27017/chat_app
JWT_ACCESS_SECRET=<chuỗi bí mật dài, ngẫu nhiên>
ACCESS_TOKEN_EXPIRES_IN=15m
REFRESH_TOKEN_EXPIRES_DAY=7

```


```bash
npm run dev     # chạy với nodemon, tự khởi động lại khi sửa code
# hoặc
npm start
```

Backend lắng nghe trên mọi địa chỉ mạng của máy ở cổng 3000. Máy khác trong cùng mạng WiFi gọi được qua `http://<IP máy tính>:3000`.

## Chạy ứng dụng

```bash
cd frontend
npm install
```

Chọn địa chỉ backend trong `frontend/src/api/config.js`, chỉ để một dòng không có `//` ở đầu:

```js
export const API_URL = 'https://messagehub-z2da.onrender.com';   // backend trên Render
// export const API_URL = 'http://192.168.1.7:3000';              // backend trên máy tính, trong mạng LAN, hoặc dùng localhost
```

Lưu ý khi chạy backend trên máy tính:
- Không dùng `localhost` cho điện thoại, vì trên điện thoại `localhost` là chính điện thoại.
- Dùng IP của máy tính (xem bằng lệnh `ipconfig`).
- Điện thoại và máy tính phải chung một mạng WiFi, và Windows Firewall phải cho phép cổng 3000.

```bash
npx expo start -c   # -c: xóa cache, nên dùng sau khi sửa config
```

- Bấm `w` để mở bản web.
- Mở Expo Go trên điện thoại và quét mã QR.
- Nếu điện thoại không thấy máy tính, dùng `npx expo start -c --tunnel`.

## Nạp firmware ESP32

1. Cài các thư viện qua Library Manager của Arduino IDE:
   - WiFiManager (tzapu);
   - ArduinoJson;
   - DHT sensor library (Adafruit);
   - BH1750 (Christopher Laws).
2. Mở `firmware/esp32_messagehub/esp32_messagehub.ino`, chọn board ESP32 rồi nạp.
3. Trong ứng dụng, vào tab Thiết bị, thêm thiết bị và sao chép API key. Khóa chỉ hiện một lần.
4. Board phát WiFi tên `MessageHub-XXXX`. Kết nối vào mạng đó, trang cấu hình sẽ mở ra. Nhập:
   - WiFi nhà;
   - API key;
   - địa chỉ server, nếu không dùng mặc định `https://messagehub-z2da.onrender.com`.
5. Giữ nút BOOT khoảng 3 giây để xóa cấu hình và mở lại trang cấu hình.

Hoạt động:
- Thiết bị gửi số liệu mỗi 30 giây và hỏi lệnh mỗi 4 giây.
- Cảm biến bị rút được ẩn khỏi ứng dụng sau khoảng 30 đến 60 giây.

### Sơ đồ chân

| Linh kiện | Chân ESP32 |
|---|---|
| DHT22 (nhiệt độ, độ ẩm) | GPIO4 |
| BH1750 (ánh sáng, I2C) | SDA GPIO25, SCL GPIO27 |
| MQ-2 (khí gas) | GPIO35 |
| MQ-4 (khí metan, qua cầu chia áp) | GPIO36 |
| Cảm biến âm thanh | GPIO34 |
| HC-SR04 (khoảng cách) | Trig GPIO5, Echo GPIO18 |
| Cảm biến mưa | GPIO32 |
| Cảm biến lửa | GPIO39 |
| SW-420 (rung) | GPIO13 |
| PIR (chuyển động) | GPIO21 |
| Đèn LED (qua điện trở 220 Ω) | GPIO26 |

## API chính

Các route cho người dùng cần header `Authorization: Bearer <access token>`. Các route cho thiết bị cần header `X-Device-Key: <API key>`.

| Nhóm | Route |
|---|---|
| Xác thực | `POST /api/auth/register`, `login`, `refresh`, `logout`, `logout-all`; `GET /api/auth/me` |
| Người dùng | `PATCH /api/users/me`, `PATCH /api/users/me/password`, `GET /api/users/search` |
| Hội thoại | `GET, POST /api/conversations`; `POST /api/conversations/group`; `POST /:id/leave`; `GET, POST /:id/members`; `DELETE /:id/members/:userId`; `PATCH /:id`; `GET /:id/messages`; `GET /:id/media` |
| Tin nhắn | `POST /api/messages/upload`; `DELETE /api/messages/:id`; `PATCH /:id/recall`; `PATCH /:id/seen` |
| Thiết bị (người dùng) | `GET, POST /api/devices`; `GET /:id`; `GET /:id/telemetry`; `PATCH /:id/revoke`, `regenerate-key`, `command`, `sensor-command`; `POST, DELETE /:id/members` |
| Thiết bị (ESP32) | `POST /api/messages/device` (gửi số liệu, sự kiện); `GET /api/devices/command` (nhận lệnh) |

Gửi tin nhắn của người dùng và các sự kiện thời gian thực đi qua Socket.IO: `send_message`, `receive_message`, `typing`, `message_seen`, `group_created`, `conversation_removed`, và các sự kiện khác.

## Giới hạn hiện tại

- Tệp tải lên được lưu trên ổ đĩa của máy chủ. Trên Render bản miễn phí, ổ đĩa bị xóa mỗi lần triển khai lại.
- Chưa có giới hạn tần suất yêu cầu (rate limit), và CORS đang cho phép mọi nguồn.
- Firmware kết nối HTTPS nhưng không kiểm tra chứng chỉ máy chủ (`setInsecure`).
- Render bản miễn phí cho máy chủ ngủ khi không có ai dùng, nên lần truy cập đầu có thể chậm khoảng một phút.
