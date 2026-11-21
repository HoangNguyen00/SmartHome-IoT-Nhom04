# Smart Home IoT – Nhóm 04

Đồ án môn IoT xây dựng mô hình nhà thông minh dùng ESP32 để đọc cảm biến và điều khiển đèn, máy lạnh qua MQTT. Node-RED tiếp nhận telemetry, xử lý chế độ AUTO/MANUAL, gửi command và cung cấp Dashboard theo dõi hệ thống.

## Kiến trúc

```text
DHT22 / LDR / PIR
        │
        ▼
      ESP32 ── telemetry/status ──► MQTT ──► Node-RED ──► Dashboard
        ▲                              ◄──── command ───────┘
        │
  Relay Light / AC
```

ESP32 không tự quyết định AUTO. Node-RED là thành phần duy nhất xử lý AUTO/MANUAL; ESP32 chỉ đọc cảm biến, trao đổi MQTT và điều khiển relay theo command.

## Cấu trúc thư mục

```text
DoAn_IoT/
├── SmartHome-IoT-Nhom04/       # Project PlatformIO và firmware chính
│   ├── src/sketch.ino           # Firmware chính
│   ├── diagram.json             # Sơ đồ Wokwi
│   ├── platformio.ini           # Board, framework và thư viện
│   └── wokwi.toml               # Đường dẫn firmware cho Wokwi VS Code
├── node-red/
│   ├── Nhom04_Tuan08_Integrated.json           # Flow Node-RED chính từ tuần 08
│   └── Nhom04_Tuan07_Integrated_Improved.json  # Bản lịch sử tuần 07
├── esp32/                       # Bản Wokwi cũ, chỉ lưu lịch sử
├── backups/                     # Các bản sao lưu lịch sử
├── tests/                       # Tài nguyên kiểm thử của đồ án
├── docs/                        # Tài liệu bàn giao
├── AGENTS.md                    # Quy ước phát triển
└── README.md
```

Không dùng `esp32/sketch.ino` để phát triển hoặc build firmware hiện hành.

## Build firmware bằng PlatformIO

Yêu cầu: VS Code, extension PlatformIO IDE và kết nối Internet trong lần tải dependency đầu tiên.

Mở terminal tại thư mục project:

```powershell
cd SmartHome-IoT-Nhom04
pio run
```

Trong VS Code cũng có thể chọn **PlatformIO: Build**. Khi thành công, artifact được tạo tại:

```text
SmartHome-IoT-Nhom04/.pio/build/esp32dev/firmware.bin
SmartHome-IoT-Nhom04/.pio/build/esp32dev/firmware.elf
```

Thư mục `.pio/` là dữ liệu build cục bộ và không được đưa vào Git.

## Chạy Wokwi

### Wokwi Simulator trong VS Code

1. Mở thư mục `SmartHome-IoT-Nhom04` bằng VS Code.
2. Cài extension PlatformIO IDE và Wokwi Simulator.
3. Chạy **PlatformIO: Build** để tạo `firmware.bin` và `firmware.elf`.
4. Mở Command Palette bằng `Ctrl+Shift+P`.
5. Chọn **Wokwi: Start Simulator**.

`wokwi.toml` đã trỏ tới artifact của môi trường `esp32dev`, còn `diagram.json` chứa sơ đồ và GPIO của mô hình.

### Wokwi Web

Khi sử dụng Wokwi Web, dùng nội dung trong project PlatformIO hiện hành, đặc biệt là `SmartHome-IoT-Nhom04/src/sketch.ino` và `SmartHome-IoT-Nhom04/diagram.json`. Không lấy firmware từ thư mục `esp32/` vì đó là bản lịch sử.

## Chạy Node-RED và Dashboard

Yêu cầu: Node.js, Node-RED và package Dashboard 2.0 `@flowfuse/node-red-dashboard`.

Khởi động Node-RED:

```powershell
node-red
```

Sau đó:

1. Mở Node-RED Editor tại `http://localhost:1880`.
2. Cài `@flowfuse/node-red-dashboard` trong **Manage palette** nếu môi trường chưa có.
3. Import file `node-red/Nhom04_Tuan08_Integrated.json`.
4. Kiểm tra broker, topic và các node trước khi chọn **Deploy**.
5. Mở Dashboard tại `http://localhost:1880/dashboard/smart-home`.

Việc import/deploy có thể thay đổi môi trường Node-RED đang chạy. Chỉ thực hiện khi đã chọn đúng instance và đã sao lưu flow cần thiết.

Kiểm tra tĩnh flow tuần 08 và state machine mà không import/deploy Node-RED:

```powershell
node --test tests/week08-flow.test.js
```

## MQTT

- Broker: `broker.hivemq.com`
- Port: `1883`

| Topic | Chiều dữ liệu | Mục đích |
|---|---|---|
| `iot/nhom04/telemetry` | ESP32 → Node-RED | Nhiệt độ, độ ẩm, LDR và PIR |
| `iot/nhom04/status` | ESP32 → Node-RED | Trạng thái thực tế của `light` và `ac` |
| `iot/nhom04/command` | Node-RED → ESP32 | Lệnh `ON`/`OFF` cho `light` hoặc `ac` |

Đây là broker công khai. Không đưa mật khẩu, token hoặc thông tin nhạy cảm vào source code hay flow được commit.

## Quy trình phát triển tuần 08–10

1. Bắt đầu từ nhánh `main` sạch và đồng bộ với `origin/main`.
2. Tạo nhánh riêng cho nội dung của từng tuần hoặc từng thay đổi.
3. Chỉ sửa firmware chính và flow Node-RED chính; không phát triển trên các bản lịch sử.
4. Giữ nguyên kiến trúc, GPIO, MQTT topic và giao ước payload trừ khi yêu cầu môn học thay đổi rõ ràng.
5. Build PlatformIO khi có thay đổi firmware; kiểm tra JSON và flow khi có thay đổi Node-RED.
6. Chạy Wokwi, MQTT và Dashboard khi bài tập yêu cầu kiểm thử tích hợp.
7. Ghi rõ phần nào đã kiểm thử thực tế và phần nào chưa kiểm chứng.
8. Kiểm tra `git diff`, thông tin nhạy cảm và file sinh tự động trước khi commit.
9. Commit theo nội dung nhỏ, có thông điệp rõ ràng; tạo mốc bàn giao cho từng tuần.
10. Chỉ merge hoặc push lên `main` sau khi thay đổi đã được rà soát và không có xung đột.

## Nguyên tắc bàn giao

- Giữ tài liệu và thông báo tiếng Việt có dấu, mã hóa UTF-8.
- Không commit `.pio/`, firmware build, log, cache, `node_modules/` hoặc file bí mật.
- Không tuyên bố mô phỏng, MQTT hay Dashboard hoạt động thành công nếu chưa chạy thực tế.
