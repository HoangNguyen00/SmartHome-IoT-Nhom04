# Smart Home IoT – Nhóm 04

Đồ án môn Internet of Things xây dựng mô hình nhà thông minh giám sát nhiệt độ, độ ẩm, ánh sáng và chuyển động; điều khiển đèn và máy lạnh qua MQTT. ESP32 đọc cảm biến và thực thi lệnh; Node-RED quyết định AUTO/MANUAL và cung cấp Dashboard.

## Chức năng hiện có

- Hiển thị cảm biến, chế độ, trạng thái thiết bị và cảnh báo; điều khiển `light` và `ac`.
- AUTO theo PIR, LDR và nhiệt độ, có BR1 6 giây, BR2 10 giây và hysteresis máy lạnh; MANUAL gửi lệnh qua cùng bộ quản lý trạng thái.
- Theo dõi trạng thái thực tế, lệnh chờ xác nhận, timeout và mất telemetry.
- Snapshot, lịch sử JSONL và thống kê vận hành; xem [mô hình dữ liệu](docs/data-model.md) để truy xuất và hiểu giới hạn.

## Kiến trúc và công nghệ

1. **Sensing / Physical:** DHT22, LDR, PIR và hai relay trong sơ đồ Wokwi.
2. **Network / Connectivity:** ESP32 DevKit V1, Wi-Fi và MQTT.
3. **Middleware:** MQTT broker và Node-RED xử lý dữ liệu, automation, trạng thái.
4. **Application:** FlowFuse Dashboard giám sát và điều khiển qua trình duyệt.

```text
Cảm biến → ESP32 → MQTT → Node-RED → Dashboard
             ↑        ← command ←     │
             └────── relay ───────────┘
```

Project dùng PlatformIO/Arduino, Wokwi, Node.js, Node-RED và FlowFuse Dashboard. Broker mẫu là `broker.hivemq.com:1883`; ba topic được tạo từ namespace riêng trong cấu hình MQTT.

Lệnh AUTO và MANUAL có `commandId` và `sessionId`; ESP32 trả ACK không retain sau khi thực hiện relay. Node-RED xác minh phiên bằng sync và requestId, kiểm tra revision, chỉ xác nhận ACK khớp lệnh và phục hồi AUTO có giới hạn. Xem [giao thức MQTT](docs/mqtt-protocol.md) để cập nhật đồng thời firmware và flow.

## Cấu trúc

```text
firmware/esp32/  Project PlatformIO, firmware, sơ đồ và cấu hình Wokwi
node-red/        flows.json, cấu hình và dependency runtime cục bộ
tests/unit/      Kiểm thử flow và hợp đồng firmware
docs/            Tài liệu kỹ thuật
tests/integration/ Kiểm thử MQTT với broker cô lập
```

`node-red/flows.json` là flow triển khai duy nhất. Các bản lịch sử được bảo toàn trong lịch sử Git. Firmware chính gồm `main.cpp`, `sensors.cpp`, `devices.cpp` và `mqtt_client.cpp` trong `firmware/esp32/src/`.

## Bắt đầu

Cần Node.js và npm, PlatformIO Core hoặc extension PlatformIO IDE, VS Code và Wokwi Simulator. Các phiên bản đã kiểm tra và hướng dẫn đầy đủ nằm trong [hướng dẫn cài đặt](docs/getting-started.md).

```powershell
node scripts/mqtt-config.js init
pio run -d firmware/esp32
node scripts/mqtt-config.js check
node --test tests/unit/*.test.js
cd node-red
npm ci
npm start
```

Lệnh `init` chỉ tạo cấu hình một lần và không ghi đè file đã có. Node-RED đọc cùng cấu hình khi khởi chạy; firmware đọc khi build. Sau khi đổi cấu hình, phải build lại firmware và khởi động lại Node-RED. Xem [cấu hình MQTT](docs/configuration.md).

Mở Node-RED tại `http://localhost:1880`, Dashboard tại `http://localhost:1880/dashboard/smart-home`. Runtime dùng `node-red/.runtime/`, không dùng flow của `~/.node-red`. Broker công khai không cung cấp bảo mật chỉ nhờ namespace riêng.

Để chạy Wokwi từ workspace gốc `DoAn_IoT`, build firmware, chọn **Wokwi: Select Config File** và chọn `firmware/esp32/wokwi.toml`, sau đó chạy **Wokwi: Start Simulator**. Khi thay đổi sơ đồ, đóng simulator cũ và chọn lại cấu hình; nếu vẫn thấy sơ đồ cũ, reload cửa sổ VS Code. `wokwi.toml` trỏ tới firmware build tại `.pio/build/esp32dev/`. Chi tiết và cách bật log DEBUG ở [hướng dẫn cài đặt](docs/getting-started.md).

## Tài liệu và giới hạn

- [Kiến trúc](docs/architecture.md), [quy tắc tự động hóa](docs/automation-rules.md), [phần cứng](docs/hardware.md), [giao thức MQTT](docs/mqtt-protocol.md), [mô hình dữ liệu](docs/data-model.md), [phát triển và kiểm thử](docs/development.md).
- Test tự động không thay thế kiểm thử thực tế Wokwi–MQTT–Dashboard. Điều khiển giọng nói, mô hình phòng 2.5D và Dashboard tùy chỉnh chưa được triển khai trong giai đoạn này.
- Broker công khai không phù hợp để gửi dữ liệu nhạy cảm. Project là đồ án môn học, chưa phải hệ thống thương mại.

Nhóm thực hiện: Nhóm 04.
