# Kiến trúc

Hệ thống gồm bốn tầng: cảm biến và relay mô phỏng bằng Wokwi; ESP32 kết nối Wi-Fi/MQTT; broker và Node-RED tiếp nhận dữ liệu, quản lý trạng thái và automation; FlowFuse Dashboard hiển thị và nhận thao tác.

ESP32 publish telemetry và status. Node-RED nhận hai luồng này, quyết định AUTO/MANUAL, gửi command; ESP32 thực thi và phản hồi status. Dashboard ưu tiên trạng thái ESP32 báo về. Node-RED theo dõi desired, pending và reported, timeout 10 giây và watchdog telemetry. Không coi việc publish là xác nhận relay.

AUTO dùng PIR và LDR để quyết định đèn với BR1 6 giây; dùng PIR và nhiệt độ cho máy lạnh với hysteresis 26–30°C và BR2 10 giây. MANUAL không bị rule AUTO ghi đè. Luồng cụ thể nằm trong `node-red/flows.json`.
