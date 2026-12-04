# Đề xuất điều chỉnh môi trường từ website

Trạng thái: **LƯU ĐỂ RÀ SOÁT TÀI LIỆU — KHÔNG THUỘC PHIÊN BẢN NỘP ĐỒ ÁN**. 03C điều chỉnh môi trường từ website đã bỏ khỏi kế hoạch hiện tại. Nội dung bên dưới là phương án lịch sử, không phải công việc sắp triển khai; tiếp tục điều chỉnh cảm biến trực tiếp trên Wokwi.

## Khả năng Wokwi hiện tại

Đã kiểm tra manifest extension Wokwi VS Code 4.1.0 đang cài: có start, pause, resume, restart, stop và chọn config; không thấy command công khai đặt giá trị cảm biến. Tài liệu [VS Code](https://docs.wokwi.com/vscode/getting-started) không công bố cầu nối HTTP điều khiển cảm biến của phiên đang chạy. [Automation Scenarios](https://docs.wokwi.com/wokwi-ci/automation-scenarios) hỗ trợ `set-control` qua CLI `--scenario`, không phải bằng chứng có thể thao tác phiên VS Code hiện tại từ website.

Chưa xác minh được một cơ chế chính thức phù hợp với phiên đang mở mà không thêm môi trường/token. Không cài CLI, không dùng API nội bộ của extension hoặc yêu cầu token mới. Nếu Wokwi công bố cầu nối phù hợp, cần đánh giá lại trước khi chọn giải pháp dưới đây.

## Phương án đề xuất

Website → HTTP localhost Node-RED → yêu cầu đầu vào thử nghiệm có xác thực → ESP32 đang mô phỏng → telemetry do chính ESP32 phát → kiểm tra telemetry hiện có → AUTO tại Node-RED → command relay hiện có → ACK thực từ firmware.

Đây là **thay nguồn đọc cảm biến trong firmware thử nghiệm**, không thay đổi linh kiện ảo trong diagram. DHT22/LDR/PIR hiển thị trong Wokwi có thể khác giá trị thử nghiệm, vì vậy phải có nhãn nguồn rõ ràng. Không được gọi đây là kiểm thử đọc cảm biến vật lý hoặc điều khiển cảm biến Wokwi qua API. Node-RED không tự tạo telemetry thay ESP32.

### Kích hoạt, truy cập và thời hạn

- Firmware production mặc định tắt tính năng bằng cờ build `ENABLE_TEST_INPUTS=0`. Bản thử nghiệm opt-in vẫn là cùng nguồn firmware, không tạo bản firmware nguồn thứ hai. Node-RED cũng cần cấu hình cục bộ opt-in.
- HTTP điều chỉnh chỉ bind localhost, kiểm tra Host/Origin/content-type và payload nghiêm ngặt như API điều khiển hiện có. Hiện nút chỉ khi firmware công bố capability và phiên đã được xác minh.
- Broker hiện không được coi là môi trường tin cậy. Namespace/sessionId/nonce không phải mật khẩu. Đề xuất khóa ngẫu nhiên dùng riêng cho thử nghiệm trong cấu hình cục bộ bị gitignore; ký HMAC-SHA256 bằng Node crypto và ESP32 mbedTLS có sẵn. Không gửi khóa trong MQTT, URL, log, UI hoặc lịch sử. Thiếu khóa hợp lệ phải từ chối. Cần rà soát rủi ro trước khi triển khai; không phải thiết kế bảo mật để mở Internet.
- Bấm Áp dụng cần xác nhận việc chuyển sang nguồn thử nghiệm, không tự kích hoạt khi mở trang. TTL đề xuất mặc định 30 giây, tối đa 60 giây, đếm bằng millis trên ESP32; không phụ thuộc đồng hồ hệ thống hay NTP.
- Hết TTL, reboot, mất MQTT, đổi session hoặc yêu cầu Thoát: hủy toàn bộ đầu vào thử nghiệm và quay lại đọc cảm biến trực tiếp. Không tự khôi phục từ retained message, localStorage, polling hoặc reconnect; cần thao tác xác nhận mới.
- Thoát không gửi relay OFF hoặc đổi mode ngầm. AUTO chỉ xử lý mẫu trực tiếp hợp lệ mới theo rule cũ; MANUAL giữ trạng thái yêu cầu hiện tại. Cảm biến trực tiếp lỗi phải đi theo validation/watchdog đang có, không tái dùng dữ liệu thử nghiệm hết hạn.

### Giao thức cần phê duyệt

Giữ ba topic hiện có; đề xuất mở rộng có phiên bản trên command/status và thêm nguồn cho telemetry, chưa sửa hợp đồng hiện hành:

- Sync snapshot công bố capability `testInputsV1`, nonce dùng một lần và trạng thái nguồn, chỉ khi build opt-in. Nonce gắn session; sau mỗi yêu cầu hợp lệ firmware đổi nonce để chặn replay. Nonce có thể quan sát công khai, HMAC mới là cơ chế xác thực.
- Command loại riêng `test_inputs`, phiên bản 1: requestId, sessionId, nonce, seq tăng dần, action `apply`/`exit`, ttlMs, values và chữ ký. Canonical signing phải được chốt byte-for-byte, bao gồm mọi trường và namespace; kiểm tra nonce/seq/session/HMAC trước khi tác động. Không dùng retained; không xếp hàng/retry qua reconnect.
- Values đầy đủ: temperature hữu hạn −40…80 °C, humidity 0…100 %, ldr nguyên 0…4095 ADC, pir đúng HIGH/LOW. Backend và firmware đều kiểm tra; không clamp âm thầm, không nhận NaN, Infinity, trường thừa hoặc payload thiếu.
- Status loại riêng `test_inputs_result`, requestId/sessionId/seq, accepted/rejected, lý do, nguồn và thời hạn còn lại. Đây là xác nhận nguồn đầu vào, **không phải ACK relay**; không chuyển vào CommandTracker của light/ac. Chờ telemetry có nguồn test mới mới hiển thị bộ giá trị đã áp dụng; HTTP 202 chỉ tiếp nhận.
- Telemetry thêm metadata có phiên bản `source: direct|test`, testRequestId nếu test; log/history bảo toàn nguồn và thời điểm chuyển. Lịch sử cũ không có metadata phải hiện “không ghi nhận nguồn”, không tự gán direct. SystemState chỉ chiếu dữ liệu, không quyết định AUTO lần hai.
- Xác nhận chi tiết schema, giới hạn kích thước MQTT, ký số, expiry/replay và khả năng tương thích test cũ trước khi viết code. Không để message thử nghiệm rơi vào nhánh MANUAL hoặc ACK thiết bị.

## Giao diện dự kiến sau khi được duyệt

Tổng quan có nút “Điều chỉnh môi trường”, mở drawer responsive: chọn “Cảm biến trực tiếp”/“Đầu vào thử nghiệm”, slider nhiệt độ/độ ẩm/LDR, lựa chọn chuyển động, bộ giá trị kịch bản nhanh và nút Áp dụng. Thay slider chỉ sửa draft, không publish. Kịch bản chỉ điền draft, không tự chạy chuỗi lệnh.

Hiện nguồn đang dùng, thời hạn còn lại từ firmware, trạng thái chờ xác nhận, và nút “Trở về cảm biến”. Khi mất kết nối khóa Áp dụng; không gửi lại draft sau phục hồi. Chỉ báo “đã áp dụng” sau kết quả đúng phiên và telemetry đối chiếu. LDR dùng ADC, không giả đơn vị Lux. Kịch bản hỗ trợ kiểm tra ngưỡng 2000/2001, 26/30/31 °C và PIR, không thay BR1/BR2 hoặc tăng tốc timing nghiệp vụ.

## File dự kiến thay đổi trong nhiệm vụ được phê duyệt

- `firmware/esp32/include/` và `platformio.ini`: cờ opt-in, schema/cấu hình khóa cục bộ; không commit khóa hoặc build artifact.
- `firmware/esp32/src/sensors.cpp`: chọn nguồn đầu vào, validation và TTL; `mqtt_client.cpp`: capability, xác thực, chống replay, phản hồi; `main.cpp`: phối hợp vòng đời, không thêm AUTO hoặc delay.
- `node-red/lib/` và `node-red/flows.json`: adapter HTTP riêng, ký yêu cầu, phân luồng status; không viết lại CommandTracker. `settings.js` chỉ nạp cấu hình cục bộ.
- `node-red/lib/system-state.js`, logging và `docs/data-model.md`: metadata nguồn, snapshot/history tương thích lịch sử cũ; không đổi cách tính nghiệp vụ.
- `dashboard/api.js`, `state.js`, `pages.js`, component drawer/CSS: draft, xác nhận, capability, expiry và nhãn nguồn; vẫn một vòng polling.
- Test unit/integration hiện có; tài liệu firmware, MQTT và vận hành. Không sửa GPIO/diagram chỉ để triển khai test inputs.

## Kiểm thử bắt buộc trước nghiệm thu chức năng này

1. Mặc định tắt; thiếu capability/khóa hoặc nguồn HTTP sai bị chặn; chữ ký sai/thiếu bị từ chối.
2. Mỗi biên giá trị, kiểu dữ liệu, trường thiếu/thừa; backend và firmware cho kết quả tương ứng.
3. Retained, replay nonce/seq, sai session, sai requestId, reconnect/reboot, request cũ không được kích hoạt.
4. TTL trước/đúng/sau ngưỡng bằng fake clock; millis wrap; mất MQTT và exit trở về direct mà không replay.
5. HTTP 202 không được coi là áp dụng; ACK nguồn không xác nhận relay; telemetry test đúng metadata/nguồn và lịch sử cũ không bị gán nguồn giả.
6. R1–R5, hysteresis, BR1 6 giây, BR2 10 giây, MANUAL giữ nguyên; đầu vào thử nghiệm không tự chuyển MANUAL.
7. MQTT integration Aedes cô lập cho protocol mới, cleanup đầy đủ; hồi quy toàn bộ test và PlatformIO NORMAL build.
8. Cuối cùng chạy Wokwi thật: bật thử nghiệm từ website, quan sát telemetry firmware, relay/ACK đúng commandId/session, rồi TTL/exit/reconnect. Chỉ nghiệm thu phần cứng mô phỏng khi đã thực sự chạy; không thay bằng client ESP32 giả lập.
