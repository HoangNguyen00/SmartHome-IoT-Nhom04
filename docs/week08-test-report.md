# Báo cáo kiểm thử tuần 08 – Smart Home IoT Nhóm 04

Ngày kiểm thử: 21/11/2026  
Nhánh: `feat/week08-end-to-end`  
Nguồn triển khai được kiểm tra:

- Firmware: `SmartHome-IoT-Nhom04/src/sketch.ino`
- Flow: `node-red/Nhom04_Tuan08_Integrated.json`
- Bộ test: `tests/week08-flow.test.js`

Không dùng `esp32/`, `backups/` hoặc flow tuần 07 làm nguồn triển khai.

## Kết quả tổng hợp

| Nhóm | PASS | FAIL | BLOCKED |
|---|---:|---:|---:|
| Node.js – logic, state machine, cấu trúc flow và firmware tĩnh | 32 | 0 | 0 |
| PlatformIO Build | 1 | 0 | 0 |
| Node-RED/Dashboard cô lập | 3 | 0 | 0 |
| E2E với Wokwi, broker công khai và thiết bị thật | 0 | 0 | 3 |
| **Tổng cộng** | **36** | **0** | **3** |

Lệnh test chính:

```powershell
node --test tests/week08-flow.test.js
pio run --project-dir SmartHome-IoT-Nhom04
```

Kết quả thực tế: `32/32` Node.js test PASS; PlatformIO Build SUCCESS.

## Danh sách tình huống

### Cấu trúc và hợp đồng hệ thống

| Tình huống | Kết quả | Ghi chú |
|---|---|---|
| JSON Node-RED hợp lệ | PASS | Parse thành công, 89 node |
| Node ID duy nhất, mọi wiring trỏ tới node tồn tại | PASS | Không có ID trùng hoặc dây treo |
| Tất cả Function node biên dịch được | PASS | Kiểm tra cả `func` và `initialize` |
| Chỉ một đường AUTO từ Telemetry qua AUTO Gate | PASS | Không có nguồn AUTO độc lập thứ hai |
| MQTT out không tạo command loop | PASS | Node Command không có output wire |
| Broker và ba MQTT topic giữ nguyên | PASS | `broker.hivemq.com:1883`; telemetry/status/command |
| Firmware giữ nguyên GPIO và chỉ nhận lệnh cho `light`, `ac` | PASS | Kiểm tra tĩnh source chính |
| Firmware không chứa logic AUTO cục bộ | PASS | Không có phép gán relay theo PIR/LDR/nhiệt độ |

### Business rules và giá trị biên

| Tình huống | Kết quả | Ghi chú |
|---|---|---|
| R1: PIR HIGH, LDR 2001 → Light ON | PASS | Chỉ phát sau BR1 |
| R2: PIR HIGH, LDR 2000 → Light OFF | PASS | `2000` được xem là sáng |
| R5: PIR LOW → yêu cầu Light và AC OFF | PASS | AC theo BR2; Light theo BR1 |
| R3: PIR HIGH, 31°C → AC ON | PASS | Ngưỡng `>30°C` |
| 30°C và 27°C giữ trạng thái AC | PASS | Đúng hysteresis `26<T<=30` |
| R4: 26°C → AC OFF | PASS | Ngưỡng `<=26°C` |
| Nhiều điều kiện cùng lúc | PASS | R1/R3 và R5 được kiểm tra kết hợp |

### BR1 và BR2 với đồng hồ giả lập

| Tình huống | Kết quả | Ghi chú |
|---|---|---|
| BR1 trước 6 giây | PASS | 5999 ms chưa đổi Light |
| BR1 đúng 6 giây | PASS | 6000 ms mới phát command |
| BR1 khi điều kiện dao động | PASS | Candidate bị hủy và đếm lại |
| Gián đoạn telemetry đúng 30 giây | PASS | Candidate cũ bị hủy; cần ổn định lại 6 giây |
| BR2 trước 10 giây | PASS | 9999 ms chưa đảo AC |
| BR2 đúng 10 giây | PASS | 10000 ms cho phép đảo AC |
| BR2 sau 10 giây | PASS | 10001 ms cho phép đảo AC |

### AUTO/MANUAL và Dashboard

| Tình huống | Kết quả | Ghi chú |
|---|---|---|
| Chưa có lựa chọn → AUTO mặc định | PASS | Mode manager và AUTO Gate cùng thống nhất |
| Lệnh tay chuyển MANUAL trước khi xử lý | PASS | Coordinator đặt mode trước khi chuyển command |
| MANUAL chặn AUTO nhưng giữ state lệnh tay | PASS | Telemetry không vào state machine qua Gate |
| MANUAL → AUTO | PASS | Xóa candidate và `lastValidTelemetryAt`; chờ mẫu mới |
| Dashboard connect/reconnect | PASS | Đồng bộ mode nhưng không giả thành sự kiện đổi mode |
| Dashboard đủ sensor, reported state, mode, control, cảnh báo, pending | PASS | Kiểm tra node và nhãn UI |

### desired, pending, reported và MQTT

| Tình huống | Kết quả | Ghi chú |
|---|---|---|
| AUTO không phát lại command khi desired không đổi | PASS | Không tạo vòng lặp lệnh |
| Publish command không được xem là ACK | PASS | Pending tồn tại tới khi nhận status phù hợp |
| Retained status không xóa pending | PASS | Chỉ cập nhật snapshot reported |
| Status mới, phù hợp command | PASS | Xóa pending và cập nhật reported |
| Status sai thứ tự/không khớp | PASS | Cập nhật reported nhưng không xóa pending/desired |
| Timeout trước 10 giây | PASS | 9999 ms chưa cảnh báo |
| Timeout đúng 10 giây | PASS | Phát một `pending_timeout` |
| Timeout không lặp liên tục | PASS | Cùng command chỉ cảnh báo một lần |
| ACK đến trễ | PASS | Phát `pending_recovered`, xóa pending |
| Command mới thay command cũ | PASS | Timer cũ không báo sai; timer mới vẫn hoạt động |
| Pending hiển thị trên Dashboard | PASS | Đang chờ, timeout, recovered và chống text trùng |

### Dữ liệu lỗi, watchdog và cảnh báo

| Tình huống | Kết quả | Ghi chú |
|---|---|---|
| Telemetry retained | PASS | Không dùng để ra quyết định AUTO |
| Thiếu trường | PASS | Không phát AUTO command |
| Sai kiểu, `NaN`, `Infinity` | PASS | Không phát AUTO command |
| Humidity ngoài 0–100% | PASS | Không phát AUTO command |
| LDR âm, >4095 hoặc không nguyên | PASS | Không phát AUTO command |
| PIR ngoài HIGH/LOW | PASS | Không phát AUTO command |
| Mất telemetry | PASS | Watchdog chỉ cảnh báo một lần |
| Telemetry phục hồi | PASS | Chỉ báo phục hồi một lần; sau đó về bình thường |
| Cảnh báo nhiệt độ cao và có người trong tối | PASS | Ghép đúng nhiều cảnh báo |

## PlatformIO Build

Kết quả: **SUCCESS**

- Board: ESP32 DevKit V1 (`esp32dev`)
- RAM: 47.312 / 327.680 byte – 14,4%
- Flash: 904.368 / 1.310.720 byte – 69,0%
- Không thay đổi firmware trong đợt kiểm thử này.

## Kiểm thử tích hợp Node-RED cô lập

Đã chạy thật Node-RED `5.0.8` với Node.js `22.22.3` trong một userDir tạm và cài đúng `@flowfuse/node-red-dashboard@1.34.0`.

Để không tác động hệ thống đang chạy hoặc broker công khai, fixture kiểm thử đã:

- Disable toàn bộ MQTT in/out, file writer và inject node.
- Đổi broker fixture thành `127.0.0.1:65534` và tắt auto-connect.
- Không import/deploy vào Node-RED của người dùng.

Kết quả:

| Kiểm tra | Kết quả |
|---|---|
| Node-RED nạp flow và báo `Started flows` | PASS |
| `GET /flows` trả HTTP 200 và đủ 89 node | PASS |
| Dashboard `/dashboard/smart-home` trả HTTP 200 | PASS |

Tiến trình Node-RED cô lập đã được dừng sau kiểm thử. Không có dữ liệu được publish lên HiveMQ.

## Lỗi phát hiện và sửa

- Không phát hiện lỗi logic mới trong flow tuần 08 qua các tình huống tự động ở trên.
- Không sửa firmware hoặc logic Node-RED trong đợt kiểm thử này.
- Bộ test được mở rộng với fake clock và mô phỏng message MQTT/ESP32 để kiểm tra các ranh giới và thứ tự sự kiện.

## Giới hạn và mục BLOCKED

| Hạng mục | Kết quả | Lý do |
|---|---|---|
| Wokwi chạy firmware và quan sát relay/cảm biến | BLOCKED | Chưa chạy simulator tương tác trong phiên kiểm thử |
| MQTT E2E qua `broker.hivemq.com` | BLOCKED | Chủ động không phát dữ liệu test lên broker công khai |
| Dashboard trên trình duyệt kết hợp ESP32/Wokwi thật | BLOCKED | Không có phiên mô phỏng/phần cứng thật kết nối đồng thời |

Vì vậy báo cáo không khẳng định E2E thực tế trên Wokwi/broker công khai đã thành công.

## Kết luận

Tuần 08 **đủ điều kiện chốt ở mức code và tích hợp cô lập**: build firmware thành công, state machine và business rules vượt qua toàn bộ test tự động, flow nạp được trong Node-RED thật và Dashboard phục vụ được trang.

Trước khi bàn giao trình diễn cuối cùng, nên thực hiện một phiên smoke test có kiểm soát với Wokwi + MQTT + Dashboard để xác nhận hành vi runtime ngoài môi trường cô lập. Đây là bước xác nhận thực tế còn thiếu, không phải lỗi code đã biết.
