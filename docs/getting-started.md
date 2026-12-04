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

Nếu PowerShell không tìm thấy `pio`, mở terminal PlatformIO trong VS Code hoặc đưa PlatformIO Core vào PATH. Mở `http://localhost:1880/dashboard/smart-home`; editor ở cổng 1880. Dừng runtime bằng Ctrl+C. Không khởi chạy song song nhiều instance với cùng broker/topic khi có thiết bị đang hoạt động.

Để mô phỏng từ workspace gốc `DoAn_IoT`, build firmware; trong VS Code chọn **Wokwi: Select Config File**, chọn `firmware/esp32/wokwi.toml`, rồi chạy **Wokwi: Start Simulator**. Cách chọn file và chạy từ workspace gốc đã được dùng trong smoke test trước 03A; bố cục và firmware 03A vẫn cần được kiểm tra trực quan. Bản firmware có nhiều module C++ và header được sinh khi build; chưa xác minh cách đưa trực tiếp project này lên Wokwi Web.

## Serial NORMAL và DEBUG

Mặc định firmware build ở mức NORMAL, tốc độ Serial 115200 baud. Thời gian trong log là mili giây từ lúc khởi động. `đã gửi` chỉ phản ánh kết quả gửi qua client MQTT, không chứng minh bên nhận đã xử lý.

Để build DEBUG trong PowerShell, tại gốc repository:

```powershell
$env:PLATFORMIO_BUILD_FLAGS = '-DSMART_HOME_DEBUG=1'
pio run -d firmware/esp32
Remove-Item Env:PLATFORMIO_BUILD_FLAGS
```

DEBUG bổ sung payload và định danh MQTT. Sau khi bỏ biến môi trường, build lại bằng `pio run -d firmware/esp32` để trở về NORMAL. Hai mức dùng chung mã nguồn và không thay đổi payload MQTT; kiểm tra `node scripts/mqtt-config.js check` trước khi chạy.
