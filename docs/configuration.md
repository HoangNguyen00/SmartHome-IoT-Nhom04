# Cấu hình MQTT

Tại thư mục gốc repository, chạy `node scripts/mqtt-config.js init` một lần. Lệnh tạo `config/mqtt.json` từ mẫu `config/mqtt.example.json`, với namespace ngẫu nhiên ổn định; không ghi đè cấu hình đã có. File cục bộ được Git bỏ qua.

Chỉnh `host`, `port` và `namespace` trong file cục bộ. Host dùng tên DNS hoặc IPv4, port 1–65535; namespace gồm các cấp phân cách `/`, mỗi cấp chứa chữ ASCII, chữ số, `_` hoặc `-`. Không dùng wildcard, cấp rỗng, giá trị mẫu hoặc namespace lịch sử `iot/nhom04`; topic telemetry dài tối đa 128 byte. Namespace riêng giúp tránh xung đột, không phải xác thực hay bảo mật.

Chạy `pio run -d firmware/esp32` sau mỗi thay đổi; bước pre-build đọc cấu hình và sinh header trong `.pio/build/esp32dev/generated/`. Node-RED đọc cùng file khi khởi chạy: khởi động lại `npm start` sau khi thay đổi. `node scripts/mqtt-config.js check` đối chiếu cấu hình với header và artifact build cục bộ, không xác minh firmware đang chạy trong Wokwi hay trên thiết bị.

Có thể đặt `SMART_HOME_MQTT_CONFIG` thành đường dẫn tới file JSON khác cho cả quá trình build và Node-RED, ví dụ khi kiểm thử cô lập. Không có fallback sang namespace dùng chung: file thiếu hoặc sai khiến build/khởi chạy dừng với lỗi. Không commit cấu hình cá nhân hay thông tin bí mật.
