# Dữ liệu ứng dụng và thống kê

Lớp dữ liệu là một phép chiếu trong bộ nhớ của Node-RED, lấy từ telemetry đã kiểm tra và phiên đã xác minh, cùng các sự kiện của Automation + State/CommandTracker. Nó không phát command và không quyết định AUTO. Telemetry retained, không hợp lệ hoặc thuộc phiên đã loại bỏ không được phân phối tới Dashboard, logging hay watchdog. Một phiên mới trước tiên được dùng để yêu cầu sync; các mẫu chỉ được phân phối sau khi phiên đó được xác minh.

## Truy xuất

Runtime Node-RED cung cấp:

- `GET /smart-home/data/snapshot`: snapshot mới nhất.
- `GET /smart-home/data/statistics`: thống kê từ lúc runtime khởi động.
- `GET /smart-home/data/history?group=command&from=2026-01-01T00:00:00Z&to=2026-01-02T00:00:00Z&limit=100`: lịch sử gần đây. `group` là `sensor`, `device`, `command` hoặc `system`; có thể bỏ để lấy tất cả. Khoảng thời gian bao gồm hai đầu, timestamp ISO 8601; `limit` mặc định 100, giới hạn 1–500. Khoảng thời gian sai trả HTTP 400.

Node `Cập nhật snapshot` cũng phát bản cập nhật qua link-out để các node cần dữ liệu kết nối. Runtime bảo vệ endpoint đọc và điều khiển bằng tài khoản Smart Home qua `httpNodeAuth`; website và tài nguyên tĩnh dùng cùng thông tin đăng nhập. Chỉ sử dụng trên localhost, không phơi Node-RED ra LAN hoặc Internet.

## Snapshot

- `timestamp`, `mode` (`AUTO`, `MANUAL` hoặc `null`), `broker` (true, false hoặc null khi chưa biết).
- `device`: `verified`, `sessionId`, `revision`, `statusAt`.
- `sensor`: `value` gồm temperature, humidity, ldr, pir; `receivedAt`; `quality`.
- `devices.light` và `devices.ac`: `desired`, `reported`, `pending`, `lastCommand`, `quality`. Pending gồm command và commandId khi đã biết. `lastCommand` có nguồn, session, kết quả, thời điểm và độ trễ nếu có.
- `alerts`: các cảnh báo đang hoạt động, gồm mã, thời điểm bắt đầu và chi tiết: nhiệt độ cao, có người trong môi trường tối, telemetry sai hoặc mất, timeout command, broker mất kết nối và thiết bị chưa xác minh.

`quality` là `unknown` khi chưa có dữ liệu, `verified` khi phiên và kết nối hiện được xác minh, hoặc `last_known` khi chỉ còn giá trị cũ. Giá trị cảm biến thuộc phiên trước vẫn có thể được xem là `last_known`, không được xem là mẫu của phiên mới. Không suy ra ON/OFF hoặc online khi chưa có dữ liệu. Khi watchdog báo mất telemetry, chất lượng trở về `last_known` và `device.verified` là false; snapshot đồng bộ không thay thế telemetry mới.

Cảnh báo phụ thuộc cảm biến giữ trạng thái cuối khi không có mẫu mới; chỉ mẫu hợp lệ tiếp theo mới có thể xác định điều kiện đã hết. Cảnh báo timeout được giải quyết khi có ACK hợp lệ tương ứng hoặc xác nhận tiếp theo cho thiết bị.

## Lịch sử

Lịch sử chuẩn mới được append ở `SMART_HOME_LOG_DIR` trong các file `v2_sensor_history.jsonl`, `v2_device_history.jsonl`, `v2_command_history.jsonl`, `v2_system_history.jsonl`. Mỗi dòng có `timestamp` ISO 8601 UTC; các sự kiện thiết bị và command mang sessionId khi có. File lịch sử cũ vẫn được giữ, không migrate hoặc ghi đè. Thời điểm `issuedAt` và `confirmedAt` trong command là mili giây Unix do cùng đồng hồ Node-RED ghi; `latencyMs` là hiệu hai thời điểm.

`command_created` được ghi một lần cho mỗi lệnh thiết bị đưa ra MQTT, gồm AUTO hoặc MANUAL; sync không được tính. Các sự kiện sau đó gồm confirmed, timeout, rejected, superseded và late ACK. `recovery` đánh dấu lệnh phục hồi AUTO. Đưa ra MQTT không chứng minh broker hay ESP32 đã nhận; chỉ ACK hợp lệ mới xác nhận. Cảnh báo có sự kiện `alert_activated` và `alert_resolved`; snapshot chỉ chứa cảnh báo còn hoạt động.

Mỗi nhóm giữ tối đa 500 bản ghi gần nhất trong RAM; API history chỉ truy xuất cửa sổ RAM này, không quét lại JSONL. File append là nguồn lưu lâu dài để xử lý ngoài runtime. Thống kê và bộ nhớ gần đây bắt đầu lại khi Node-RED khởi động lại; không nhập lại dữ liệu cũ. Không nên dùng API history như kho lưu trữ đầy đủ. Lỗi ghi file được Node-RED báo qua cơ chế lỗi của node file và không chặn nhánh điều khiển.

## Cách tính thống kê

- `telemetry` là số mẫu hợp lệ thuộc phiên đã xác minh đã được tiếp nhận trong runtime hiện tại.
- `commands` là số commandId thiết bị đã phát; `auto` và `manual` phân theo nguồn. Sync không tính. Thống kê giữ bộ nhận diện tối đa 2.000 commandId gần đây; CommandTracker là bộ đối chiếu và loại ACK trùng chính thức.
- `confirmed` chỉ tính ACK hợp lệ đúng hạn. `timeout`, `rejected`, `superseded`, `lateAck` là các kết quả tương ứng. Một command timeout rồi ACK muộn vẫn là một command, được ghi một timeout và một lateAck. Một command đã timeout rồi bị thay thế không tăng thêm số superseded của lệnh đang pending.
- `confirmationRate = confirmed / commands`. Mẫu số gồm cả pending, timeout, rejected và superseded, nên là tỷ lệ trên toàn bộ lệnh đã phát từ đầu runtime; khi chưa có lệnh trả `null`. Pending chưa được coi là thành công hay thất bại.
- Độ trễ trung bình, nhỏ nhất, lớn nhất tính từ ACK thành công hợp lệ, bao gồm ACK muộn; không có ACK thì các giá trị là `null`.
- `devices.<device>.changes` chỉ đếm thay đổi trạng thái được quan sát liên tục trong cùng phiên đã xác minh. `onMs` và `offMs` cộng theo trạng thái reported khi broker kết nối, thiết bị được xác minh và watchdog chưa báo mất telemetry. Khoảng mất kết nối hoặc chưa xác minh bị loại trừ; không suy diễn thay đổi trong khoảng đó. Khi chưa từng nhận trạng thái hợp lệ, ba giá trị là `null`. Thời gian được quan sát theo các sự kiện Node-RED, không chứng minh relay vật lý hoạt động.

Không có số đo điện năng, công suất hoặc hiệu quả làm lạnh, nên không tính các chỉ số đó.
