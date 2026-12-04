# Hướng dẫn phát triển Smart Home IoT – Nhóm 04

Đề tài điều khiển hai thiết bị `light` và `ac`. ESP32 đọc DHT22, LDR, PIR, publish telemetry, nhận command, điều khiển relay và publish status. Node-RED là nơi duy nhất quyết định AUTO/MANUAL; không đưa AUTO vào ESP32 hoặc mở rộng nghiệp vụ khi chưa được yêu cầu.

## Nguồn chính và tổ chức

- Firmware: `firmware/esp32/src/main.cpp`, `sensors.cpp`, `devices.cpp`, `mqtt_client.cpp`; cấu hình và header module trong `firmware/esp32/include/`.
- Flow triển khai: `node-red/flows.json`; Node-RED và Dashboard dùng dependency cục bộ, runtime ở `node-red/.runtime/`.
- Test: `tests/unit/*.test.js` và `tests/integration/mqtt.test.js`; tài liệu kỹ thuật: `docs/`.
- Snapshot và thống kê là phép chiếu trong `node-red/lib/system-state.js`; hợp đồng và giới hạn truy xuất nằm tại `docs/data-model.md`. Không biến lớp dữ liệu thành nguồn quyết định hoặc command manager thứ hai.
- Các bản firmware và flow lịch sử được bảo toàn trong lịch sử Git, không dùng làm nguồn triển khai.

Giữ ESP32 DevKit V1 và GPIO: DHT22 4, LDR 34, PIR 13, relay đèn 18, relay máy lạnh 19. Broker và namespace lấy từ `config/mqtt.json` cục bộ; ba topic là `<namespace>/telemetry`, `<namespace>/command`, `<namespace>/status`. Giữ hợp đồng JSON, `ON`/`OFF`, `HIGH`/`LOW`; không thay ngưỡng, quy tắc hoặc kiến trúc ngoài yêu cầu. Không commit cấu hình cục bộ.

Dùng tên kỹ thuật rõ nghĩa, UTF-8 và tiếng Việt có dấu cho tài liệu và giao diện. Log Serial firmware dùng ASCII để tương thích terminal. Tránh đổi tên hoặc định dạng hàng loạt không cần thiết.

## Kiểm thử và Git

Trước và sau thay đổi phù hợp, chạy `node --test tests/unit/*.test.js`; build `pio run -d firmware/esp32` khi sửa firmware hoặc cấu hình build. Chạy `npm run test:integration` trong `node-red/` cho kiểm thử MQTT cô lập. Kiểm tra JSON và wiring khi sửa flow. Dùng runtime và broker cô lập để kiểm thử, không tự import/deploy vào instance của người dùng. Chỉ ghi PASS khi đã thực sự chạy và quan sát kết quả; ghi rõ giới hạn Wokwi, MQTT, Dashboard và phần cứng.

Làm việc trên nhánh riêng, xem status và diff trước khi commit; dùng Conventional Commits. Không tự merge hoặc force push. Không commit runtime, build, dependency đã cài, log, số liệu nghiệm thu, báo cáo kiểm thử hay bí mật. Không sửa file lịch sử khi nhiệm vụ chỉ yêu cầu nguồn chính.
