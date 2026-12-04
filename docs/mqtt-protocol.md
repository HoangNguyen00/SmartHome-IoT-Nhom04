# Giao thức MQTT

Broker mẫu `broker.hivemq.com`, cổng `1883`, MQTT không TLS. Broker, port và namespace thực tế được đọc từ `config/mqtt.json`; ví dụ `<namespace>` dưới đây thay bằng namespace riêng:

| Topic | Publisher → Subscriber | Payload ví dụ |
| --- | --- | --- |
| `<namespace>/telemetry` | ESP32 → Node-RED | `{"temperature":31.0,"humidity":40.0,"ldr":2771,"pir":"HIGH","sessionId":"session-1","revision":1}` |
| `<namespace>/command` | Node-RED → ESP32 | `{"type":"sync","requestId":"req-001"}` hoặc `{"commandId":"cmd-001","sessionId":"session-1","device":"light","command":"ON"}` |
| `<namespace>/status` | ESP32 → Node-RED | `{"type":"snapshot","requestId":"req-001","sessionId":"session-1","revision":0,"light":"OFF","ac":"OFF"}` hoặc `{"type":"ack","commandId":"cmd-001","sessionId":"session-1","device":"light","command":"ON","result":"applied","revision":1,"light":"ON","ac":"OFF"}` |

`device` là `light` hoặc `ac`; command và status dùng `ON`/`OFF`, PIR dùng `HIGH`/`LOW`. Định danh gồm 1–64 ký tự chữ ASCII, số, gạch ngang hoặc gạch dưới. Node-RED tạo UUID cho từng lệnh và yêu cầu sync; ESP32 tạo session mới khi kết nối MQTT và tăng revision sau mỗi lệnh mới đã áp dụng. ESP32 chỉ nhận lệnh thuộc session hiện tại và ghi nhớ 16 commandId gần nhất trong session; ID trùng cùng nội dung được trả ACK cũ mà không thực thi lại, ID trùng khác nội dung bị từ chối.

Telemetry, command, ACK và snapshot phản hồi sync không retain. Snapshot công bố trạng thái thông thường có retain và không có `requestId`. Node-RED chỉ xác minh phiên từ snapshot không retain khớp requestId, kiểm tra revision và không coi snapshot là ACK. Pending kết thúc sau 10 giây; ACK phải khớp phiên, ID, thiết bị và lệnh. AUTO được phục hồi tối đa một lần khi điều kiện, telemetry và reported còn phù hợp; MANUAL không được xếp hàng để gửi lại. Sự kiện xác nhận mang thời điểm và độ trễ đo tại Node-RED.

Telemetry hợp lệ phải có nhiệt độ hữu hạn từ -40 đến 80°C, độ ẩm từ 0 đến 100%, LDR nguyên từ 0 đến 4095 và PIR `HIGH` hoặc `LOW`. Mẫu retained hoặc không hợp lệ không được chuyển đến Dashboard, watchdog hay AUTO. Status phải có cả hai trường `light` và `ac` hợp lệ.

Firmware thử gửi lại SUBSCRIBE sau 5 giây nếu lần gửi trước thất bại. PubSubClient 2.8.0 chỉ trả kết quả ghi gói SUBSCRIBE, không xác nhận broker đã chấp nhận đăng ký; không coi kết quả đó là SUBACK. ACK QoS 0 có thể thất lạc. Bộ nhớ 16 ID chỉ có hiệu lực trong phiên và không chống replay cấp thương mại; session và namespace không xác thực danh tính trên broker công khai. Không gửi bí mật và dùng broker cô lập khi kiểm thử. Cần cập nhật đồng thời firmware và flow vì giao thức cũ không còn tương thích.
