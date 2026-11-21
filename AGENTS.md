# Hướng dẫn phát triển Smart Home IoT – Nhóm 04

## Phạm vi đề tài

Đồ án xây dựng hệ thống nhà thông minh điều khiển hai thiết bị: `light` (đèn) và `ac` (máy lạnh). Không thêm thiết bị hoặc tính năng ngoài yêu cầu môn học nếu chưa có yêu cầu rõ ràng.

Kiến trúc hệ thống:

```text
ESP32 → MQTT → Node-RED → Dashboard
  ↑         command         │
  └─────────────────────────┘
```

- ESP32 đọc DHT22, LDR, PIR; publish telemetry; nhận MQTT command; điều khiển relay; publish status.
- ESP32 không tự xử lý logic AUTO.
- Node-RED là nơi duy nhất quyết định chế độ AUTO/MANUAL và phát lệnh điều khiển.
- Dashboard hiển thị dữ liệu, trạng thái và cung cấp thao tác điều khiển phù hợp với chế độ hiện tại.

## File chính

- Firmware chính: `SmartHome-IoT-Nhom04/src/sketch.ino`.
- Cấu hình PlatformIO: `SmartHome-IoT-Nhom04/platformio.ini`.
- Sơ đồ Wokwi: `SmartHome-IoT-Nhom04/diagram.json`.
- Cấu hình Wokwi VS Code: `SmartHome-IoT-Nhom04/wokwi.toml`.
- Flow Node-RED chính từ tuần 08: `node-red/Nhom04_Tuan08_Integrated.json`.
- `node-red/Nhom04_Tuan07_Integrated_Improved.json` là bản lịch sử tuần 07, không sửa khi phát triển tuần 08 trở đi.
- Thư mục `esp32/` là bản Wokwi cũ, chỉ giữ làm lịch sử; không dùng làm firmware chính và không sửa đồng bộ theo firmware hiện hành.
- Thư mục `backups/` chứa bản lưu lịch sử, không dùng làm nguồn triển khai mặc định.

## Ràng buộc bắt buộc

- Giữ board ESP32 DevKit V1 và các GPIO hiện có: DHT22 GPIO 4, LDR GPIO 34, PIR GPIO 13, relay đèn GPIO 18, relay máy lạnh GPIO 19.
- Giữ broker `broker.hivemq.com:1883`.
- Giữ nguyên ba MQTT topic:
  - `iot/nhom04/telemetry`
  - `iot/nhom04/status`
  - `iot/nhom04/command`
- Chỉ hỗ trợ hai giá trị `device`: `light` và `ac`.
- Không đưa logic AUTO vào ESP32; mọi quyết định AUTO/MANUAL thuộc Node-RED.
- Không tự ý thay đổi JSON payload hoặc giao ước `ON`/`OFF`, `HIGH`/`LOW`.
- Giữ tiếng Việt có dấu và mã hóa UTF-8 trong tài liệu, giao diện và log Serial.
- Không thêm tính năng ngoài phạm vi môn học.
- Không sửa file lịch sử/bản sao khi nhiệm vụ chỉ yêu cầu sửa file chính.

## Kiểm thử và báo cáo

- Build firmware bằng PlatformIO sau khi sửa mã ESP32.
- Kiểm tra JSON hợp lệ sau khi sửa flow Node-RED.
- Không import/deploy Node-RED nếu nhiệm vụ không yêu cầu rõ ràng.
- Không ghi nhận Wokwi, MQTT, Dashboard, phần cứng hoặc kiểm thử tích hợp là thành công nếu chưa thực sự chạy và quan sát kết quả.
- Khi chưa chạy được một lớp kiểm thử, phải ghi rõ là chưa kiểm chứng thay vì suy đoán.
- Không commit file sinh ra từ build, log, cache, thông tin đăng nhập hoặc bí mật.
