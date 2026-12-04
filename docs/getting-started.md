# Cài đặt và chạy

Môi trường đã kiểm tra: Windows PowerShell 5.1, Node.js 22.22.3, npm 10.9.8, PlatformIO Core 6.2.0. VS Code có PlatformIO IDE 3.3.4 và Wokwi Simulator 4.1.0. Cài các công cụ tương ứng nếu chưa có; lần đầu có thể cần mạng để tải package.

Tại thư mục gốc repository:

```powershell
node scripts/mqtt-config.js init
pio run -d firmware/esp32
node scripts/mqtt-config.js check
node --test tests/unit/flow.test.js
cd node-red
npm ci
npm start
```

Chạy `init` một lần để tạo `config/mqtt.json`; file cục bộ không được commit. Nếu file đã tồn tại, lệnh từ chối ghi đè. Sửa file này để thay broker, port hoặc namespace; xem [cấu hình](configuration.md). Mỗi lần đổi phải build lại firmware và khởi động lại Node-RED.

Nếu PowerShell không tìm thấy `pio`, mở terminal PlatformIO trong VS Code hoặc đưa PlatformIO Core vào PATH. Mở `http://localhost:1880/smart-home/`; editor ở cổng 1880. Dừng runtime bằng Ctrl+C. Runtime chỉ lắng nghe localhost; không khởi chạy song song nhiều instance với cùng broker/topic khi có thiết bị đang hoạt động.

`npm start` phục vụ trực tiếp website riêng `dashboard/`, không đồng bộ ui-template. Không cần import, Deploy, frontend server hoặc build frontend. Bốn trang vẫn mở được khi chưa bật Wokwi, hiển thị dữ liệu chưa xác minh và khóa điều khiển. Giao diện cũ tại `/dashboard/control` chỉ tạm giữ để đối chiếu; website không dẫn tới nó. Xem [Dashboard](dashboard.md); người dùng đã chấp nhận giao diện 03B, còn E2E thực tế được lên kế hoạch ở giai đoạn 06.

Để mô phỏng từ workspace gốc `DoAn_IoT`, build firmware; trong VS Code chọn **Wokwi: Select Config File**, chọn `firmware/esp32/wokwi.toml`, rồi chạy **Wokwi: Start Simulator**. Bản firmware có nhiều module C++ và header được sinh khi build; chưa xác minh cách đưa trực tiếp project này lên Wokwi Web.

Khi `diagram.json` thay đổi, dừng và đóng tab mô phỏng cũ, lưu file, chọn lại `firmware/esp32/wokwi.toml` và khởi chạy simulator. Nếu vẫn thấy sơ đồ cũ, dùng **Developer: Reload Window**, chọn lại cấu hình rồi chạy lại. Build firmware chỉ cập nhật binary, không chứng minh tab simulator đã nạp sơ đồ mới. Kiểm tra đúng file `firmware/esp32/diagram.json` nằm cạnh `wokwi.toml`; chưa xác định nguyên nhân phiên trước hiển thị sơ đồ cũ.

## Serial NORMAL và DEBUG

Mặc định firmware build ở mức NORMAL, tốc độ Serial 115200 baud. Timestamp dạng `HH:MM:SS` là thời gian từ lúc khởi động; số giờ tự mở rộng khi chạy lâu. Mỗi mẫu có một dòng, tiêu đề bảng lặp sau 30 mẫu hoặc sau sự kiện. NORMAL giữ thông báo ngắn; topic, payload và định danh đầy đủ nằm trong DEBUG. Log dùng ASCII để giảm lỗi font. `sent` chỉ phản ánh kết quả gửi qua client MQTT, không chứng minh bên nhận đã xử lý.

Để build DEBUG trong PowerShell, tại gốc repository:

```powershell
$env:PLATFORMIO_BUILD_FLAGS = '-DSMART_HOME_DEBUG=1'
pio run -d firmware/esp32
Remove-Item Env:PLATFORMIO_BUILD_FLAGS
```

DEBUG bổ sung payload và định danh MQTT. Sau khi bỏ biến môi trường, build lại bằng `pio run -d firmware/esp32` để trở về NORMAL. Hai mức dùng chung mã nguồn và không thay đổi payload MQTT; kiểm tra `node scripts/mqtt-config.js check` trước khi chạy.
