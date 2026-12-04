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
4. **Application:** Website riêng giám sát và điều khiển qua HTTP API của Node-RED.

```text
Cảm biến → ESP32 → MQTT → Node-RED → Dashboard
             ↑        ← command ←     │
             └────── relay ───────────┘
```

Project dùng PlatformIO/Arduino, Wokwi, Node.js, Node-RED và website HTML/CSS/SVG/Vue cục bộ. Dashboard FlowFuse cũ đã được loại bỏ. Broker mẫu là `broker.hivemq.com:1883`; ba topic được tạo từ namespace riêng trong cấu hình MQTT.

Lệnh AUTO và MANUAL có `commandId` và `sessionId`; ESP32 trả ACK không retain sau khi thực hiện relay. Node-RED xác minh phiên bằng sync và requestId, kiểm tra revision, chỉ xác nhận ACK khớp lệnh và phục hồi AUTO có giới hạn. Xem [giao thức MQTT](docs/mqtt-protocol.md) để cập nhật đồng thời firmware và flow.

## Cấu trúc

```text
firmware/esp32/  Project PlatformIO, firmware, sơ đồ và cấu hình Wokwi
node-red/        flows.json, cấu hình và dependency runtime cục bộ
dashboard/       Website riêng HTML/CSS/SVG/Vue, Node-RED phục vụ httpStatic
config/          Mẫu cấu hình MQTT; cấu hình riêng được tạo cục bộ
scripts/         Công cụ cấu hình và vận hành
tests/unit/      Kiểm thử flow và hợp đồng firmware
docs/            Tài liệu kỹ thuật
tests/integration/ Kiểm thử MQTT với broker cô lập
Setup.bat        Cài đặt và cấu hình lần đầu
Start.bat        Khởi chạy Node-RED và mở website
Stop.bat         Dừng Node-RED do công cụ quản lý
```

`node-red/flows.json` là flow triển khai duy nhất. Các bản lịch sử được bảo toàn trong lịch sử Git. Firmware chính gồm `main.cpp`, `sensors.cpp`, `devices.cpp` và `mqtt_client.cpp` trong `firmware/esp32/src/`.

## Bắt đầu

Cần Windows, [Node.js LTS](https://nodejs.org/), [VS Code](https://code.visualstudio.com/), extension [PlatformIO IDE](https://marketplace.visualstudio.com/items?itemName=platformio.platformio-ide) và [Wokwi Simulator](https://marketplace.visualstudio.com/items?itemName=Wokwi.wokwi-vscode). [Microsoft Edge](https://www.microsoft.com/edge/download) được khuyến nghị cho giọng nói; [Git](https://git-scm.com/downloads) là tùy chọn nếu tải bằng ZIP. Không cần cài Node-RED toàn cục hoặc server frontend.

Repository [GitHub](https://github.com/HoangNguyen00/SmartHome-IoT-Nhom04) hiện là private: cần đăng nhập tài khoản đã được cấp quyền. Chọn nhánh `feat/final-release`, **Code → Download ZIP**, rồi giải nén; hoặc dùng `git clone -b feat/final-release https://github.com/HoangNguyen00/SmartHome-IoT-Nhom04.git` với Git đã xác thực. Mở thư mục có `Setup.bat` trong VS Code. Xem [cài đặt từ đầu và kích hoạt Wokwi](docs/getting-started.md), [hướng dẫn sử dụng](docs/user-guide.md) và [xử lý sự cố](docs/troubleshooting.md).

Trên Windows, nhấn đúp `Setup.bat` để cài đặt và tạo hai tài khoản riêng, rồi `Start.bat` để khởi chạy. Dùng `Stop.bat` để dừng runtime do công cụ quản lý. Các bước chi tiết và xử lý lỗi nằm trong [hướng dẫn cài đặt](docs/getting-started.md).

Người dùng đã trực tiếp nghiệm thu Setup, Start, Stop, đăng nhập website và kết nối Wokwi. Việc khởi chạy và dừng Wokwi vẫn thực hiện thủ công trong VS Code.

Lệnh `init` chỉ tạo cấu hình một lần và không ghi đè file đã có. Node-RED đọc cùng cấu hình khi khởi chạy; firmware đọc khi build. Sau khi đổi cấu hình, phải build lại firmware và khởi động lại Node-RED. Xem [cấu hình MQTT](docs/configuration.md).

Mở Node-RED tại `http://localhost:1880`, website tại `http://localhost:1880/smart-home/`. Đăng nhập website bằng tài khoản Smart Home; Editor dùng tài khoản quản trị riêng. Runtime chỉ lắng nghe `127.0.0.1`, dùng `node-red/.runtime/`, không dùng flow của `~/.node-red`. HTTP Basic chỉ phù hợp localhost, không hỗ trợ LAN hay Internet. Broker công khai không được mã hóa hoặc xác thực; namespace riêng không phải bảo mật.

Website có bốn trang: Tổng quan với phòng axonometric tương tác; Điều khiển hai thiết bị và chế độ; Thống kê & lịch sử với biểu đồ/bộ lọc; Hệ thống với kết nối/cảnh báo. Tất cả dùng chung SystemState và HTTP API tới bộ điều phối hiện có. Node-RED phục vụ website trực tiếp, không cần import, Deploy hay build frontend. Xem [Dashboard](docs/dashboard.md).

Trợ lý nổi hỗ trợ nhập hoặc nói câu lệnh tiếng Việt, truy vấn trạng thái và chuyển AUTO/MANUAL; xem [hướng dẫn trợ lý](docs/assistant.md). Microphone trên Edge và phiên bản trợ lý cuối cùng đã được người dùng trực tiếp kiểm tra, chấp nhận.

Công tắc phân biệt đang xử lý và chưa rõ trạng thái, không hiển thị dữ liệu cũ như trạng thái hiện tại. Lịch sử mặc định 10 dòng/trang (chọn 10/20/50), trong tập bản ghi đã tải. Điều chỉnh cảm biến trực tiếp tại Wokwi, không phải trên website.

Để chạy Wokwi từ workspace gốc `DoAn_IoT`, build firmware, chọn **Wokwi: Select Config File** và chọn `firmware/esp32/wokwi.toml`, sau đó chạy **Wokwi: Start Simulator**. Khi thay đổi sơ đồ, đóng simulator cũ và chọn lại cấu hình; nếu vẫn thấy sơ đồ cũ, reload cửa sổ VS Code. `wokwi.toml` trỏ tới firmware build tại `.pio/build/esp32dev/`. Chi tiết và cách bật log DEBUG ở [hướng dẫn cài đặt](docs/getting-started.md).

## Tài liệu và giới hạn

- [Kiến trúc](docs/architecture.md), [quy tắc tự động hóa](docs/automation-rules.md), [phần cứng](docs/hardware.md), [giao thức MQTT](docs/mqtt-protocol.md), [mô hình dữ liệu](docs/data-model.md), [phát triển và kiểm thử](docs/development.md).
- Nghiệm thu giai đoạn 06 bao gồm website–Node-RED–MQTT–ESP32 Wokwi theo xác nhận của người dùng; log đối chiếu được telemetry, một số lệnh/ACK và phục hồi, không chứng minh độc lập mọi thao tác. Các trường hợp pending/timeout thực tế, trình duyệt và thiết bị chưa thử vẫn cần kiểm tra riêng. Không dùng MQTT client giả lập để kết luận Wokwi E2E thành công.
- Trợ lý và điều khiển giọng nói đã được người dùng chấp nhận, bao gồm hai cơ chế microphone trong 27 thao tác giai đoạn 06. Log hiện có không xác minh độc lập nguồn giọng nói hoặc từng trường hợp hủy, timeout, không replay, giọng đọc và các trình duyệt hoặc kích thước chưa thử.
- Giai đoạn 06 chưa kiểm tra cài đặt trên máy Windows mới, mất mạng hoặc thiếu công cụ. Thử WebSocket upgrade đường dẫn Dashboard cũ trên runtime cô lập không nhận HTTP 101 trong 1,5 giây. `npm audit` ngày 04/12/2026 báo 37 cảnh báo dependency: 24 moderate và 13 high; cần đánh giá, xử lý và hồi quy phù hợp.
- Giai đoạn 06: người dùng xác nhận 27 thao tác nghiệm thu Wokwi và website hoạt động bình thường; kiểm thử tự động và log được đối chiếu riêng, không thay thế quan sát người dùng. MQTT công khai và cảnh báo dependency vẫn là giới hạn bảo mật; chưa kiểm thử vận hành dài hạn hoặc mọi trình duyệt và thiết bị.
- Kết quả kiểm thử đã chạy: 154/154 unit, 4/4 integration MQTT với broker cô lập và ESP32 giả lập; PlatformIO Build thành công, RAM 48.688 byte (14,9%), Flash 905.480 byte (69,1%). Trong mẫu Wokwi thực tế, 6 lệnh có 6 ACK đúng hạn, độ trễ 529–833 ms, trung bình 661,5 ms. Cảnh báo mất telemetry sau 30,012 giây từ mẫu cuối, phục hồi sau 42,714 giây từ cảnh báo; không phải thời gian từ khi khởi động lại Wokwi. Cỡ mẫu nhỏ không chứng minh độ tin cậy dài hạn.
- Chưa hỗ trợ truy cập LAN.
- Broker công khai không phù hợp để gửi dữ liệu nhạy cảm. Project là đồ án môn học, chưa phải hệ thống thương mại.

Nhóm thực hiện: Nhóm 04.
