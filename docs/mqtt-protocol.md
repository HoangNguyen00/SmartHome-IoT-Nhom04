# Giao thức MQTT

Broker mẫu `broker.hivemq.com`, cổng `1883`, MQTT không TLS. Broker, port và namespace thực tế được đọc từ `config/mqtt.json`; ví dụ `<namespace>` dưới đây thay bằng namespace riêng:

| Topic | Publisher → Subscriber | Payload ví dụ |
| --- | --- | --- |
| `<namespace>/telemetry` | ESP32 → Node-RED | `{"temperature":31.0,"humidity":40.0,"ldr":2771,"pir":"HIGH"}` |
| `<namespace>/command` | Node-RED → ESP32 | `{"commandId":"cmd-001","device":"light","command":"ON"}` |
| `<namespace>/status` | ESP32 → Node-RED | `{"type":"snapshot","light":"ON","ac":"OFF"}` hoặc `{"type":"ack","commandId":"cmd-001","device":"light","command":"ON","result":"applied","light":"ON","ac":"OFF"}` |

`device` là `light` hoặc `ac`; command và status dùng `ON`/`OFF`, PIR dùng `HIGH`/`LOW`. `commandId` gồm 1–64 ký tự chữ ASCII, số, gạch ngang hoặc gạch dưới; Node-RED tạo UUID cho mỗi lệnh AUTO hoặc MANUAL. ESP32 dùng PubSubClient QoS 0; telemetry, command và ACK không retain; snapshot retain. Snapshot không xác nhận lệnh. ACK phải khớp ID, thiết bị, lệnh, kết quả và trạng thái; pending kết thúc khi timeout sau 10 giây. Broker là công khai, không gửi bí mật; dùng broker cô lập khi kiểm thử.

Telemetry hợp lệ phải có nhiệt độ hữu hạn từ -40 đến 80°C, độ ẩm từ 0 đến 100%, LDR nguyên từ 0 đến 4095 và PIR `HIGH` hoặc `LOW`. Mẫu retained hoặc không hợp lệ không được chuyển đến Dashboard, watchdog hay AUTO. Status phải có cả hai trường `light` và `ac` hợp lệ.

Firmware thử gửi lại SUBSCRIBE sau 5 giây nếu lần gửi trước thất bại. PubSubClient 2.8.0 chỉ trả kết quả ghi gói SUBSCRIBE, không xác nhận broker đã chấp nhận đăng ký; không coi kết quả đó là SUBACK. Checkpoint này chưa triển khai xác thực phiên, thứ tự snapshot, chống replay và phục hồi nâng cao; ACK QoS 0 có thể thất lạc. Cần cập nhật đồng thời firmware và flow vì giao thức command/status cũ không còn tương thích.
