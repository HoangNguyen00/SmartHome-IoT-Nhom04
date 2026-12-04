# Phát triển và kiểm thử

Firmware chính: `firmware/esp32/src/`; flow chính: `node-red/flows.json`. Các bản lịch sử được bảo toàn trong lịch sử Git, không dùng để triển khai.

```powershell
node scripts/mqtt-config.js init  # chỉ chạy một lần
node --test tests/unit/*.test.js
pio run -d firmware/esp32
node scripts/mqtt-config.js check
cd node-red
npm ci
npm test
npm run test:integration
```

Test dùng Node.js built-in test runner và mô phỏng Function node/fake clock; kiểm tra JSON, ID, wiring, contract, rule, mode, pending và watchdog. Test này không chứng minh E2E phần cứng hoặc Wokwi. Kiểm thử Node-RED/MQTT phải dùng runtime và broker cô lập, không gửi command thử nghiệm tới topic công khai.

Test UI đi qua HTML parser parse5 trước Vue render để kiểm tra nhãn trong DOM ban đầu, không chỉ SSR từ chuỗi template. Có kiểm tra token tương phản, CSS, unknown/pending, ngắt đoạn biểu đồ và phân trang không nhảy theo polling. Người dùng đã chấp nhận giao diện 03B; các test tự động không đo layout, focus, animation hoặc style thực tế trong trình duyệt. Xác minh những trường hợp trình duyệt và E2E chưa có bằng chứng ở giai đoạn 06.

Test tích hợp khởi chạy broker Aedes trên cổng loopback ngẫu nhiên, các bản sao flow dùng cùng cơ chế cấu hình runtime với namespace riêng và client MQTT giả lập. Test này không chạy firmware ESP32. Log runtime của project mặc định nằm trong `node-red/.runtime/logs`; biến môi trường `SMART_HOME_LOG_DIR` có thể đổi đường dẫn.

Node-RED 5.0.8 và Vue 3.5.47 được khóa trong `package-lock.json`. FlowFuse Dashboard cũ đã loại bỏ. Runtime phục vụ website `dashboard/` qua httpStatic, dùng `settings.js`, flow trong repository và thư mục `.runtime` riêng; không phụ thuộc `~/.node-red`. Cấu hình bảo mật cục bộ là bắt buộc. Xem [Dashboard](dashboard.md) và `AGENTS.md`.

PlatformIO đã được build với Espressif 32 8.0.0, Arduino ESP32 3.3.12, DHT 1.4.7, PubSubClient 2.8.0 và ArduinoJson 7.4.3; DHT kéo theo Adafruit Unified Sensor 1.1.15. Platform và thư viện trực tiếp được ghim trong `platformio.ini`; dependency gián tiếp vẫn do PlatformIO giải quyết.
