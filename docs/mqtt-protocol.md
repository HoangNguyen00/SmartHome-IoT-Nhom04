# Giao thức MQTT

Broker mẫu `broker.hivemq.com`, cổng `1883`, MQTT không TLS. Broker, port và namespace thực tế được đọc từ `config/mqtt.json`; ví dụ `<namespace>` dưới đây thay bằng namespace riêng:

| Topic | Publisher → Subscriber | Payload ví dụ |
| --- | --- | --- |
| `<namespace>/telemetry` | ESP32 → Node-RED | `{"temperature":31.0,"humidity":40.0,"ldr":2771,"pir":"HIGH"}` |
| `<namespace>/command` | Node-RED → ESP32 | `{"device":"light","command":"ON"}` |
| `<namespace>/status` | ESP32 → Node-RED | `{"light":"ON","ac":"OFF"}` |

`device` là `light` hoặc `ac`; command và status dùng `ON`/`OFF`, PIR dùng `HIGH`/`LOW`. ESP32 dùng PubSubClient QoS 0; telemetry không retain, status retain. Node-RED subscribe telemetry/status QoS 0 và publish command QoS 0, không retain. Retained status không được coi là ACK mới cho lệnh đang chờ. Broker là công khai, không gửi bí mật; dùng broker cô lập khi kiểm thử.

Telemetry hợp lệ phải có nhiệt độ hữu hạn từ -40 đến 80°C, độ ẩm từ 0 đến 100%, LDR nguyên từ 0 đến 4095 và PIR `HIGH` hoặc `LOW`. Mẫu retained hoặc không hợp lệ không được chuyển đến Dashboard, watchdog hay AUTO. Status phải có cả hai trường `light` và `ac` hợp lệ.

Firmware thử gửi lại SUBSCRIBE sau 5 giây nếu lần gửi trước thất bại. PubSubClient 2.8.0 chỉ trả kết quả ghi gói SUBSCRIBE, không xác nhận broker đã chấp nhận đăng ký; không coi kết quả đó là SUBACK. Xác nhận lệnh hiện vẫn đối chiếu trạng thái và chưa có `commandId`; status cũ không retained hoặc phản hồi đến sai thứ tự có thể gây nhầm lẫn.
