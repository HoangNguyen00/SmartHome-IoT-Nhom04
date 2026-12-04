# Changelog

## Chưa phát hành

- Tinh gọn giao diện kỹ thuật: sơ đồ Wokwi, bố trí Node-RED theo kết nối và log Serial ASCII dạng bảng với hai mức NORMAL/DEBUG.

- Dọn nguồn lịch sử đã bảo toàn trong Git; đồng bộ chất lượng trạng thái khi mất telemetry.

- Bổ sung snapshot ứng dụng, lịch sử JSONL phiên bản mới và thống kê theo sự kiện đã đối chiếu; lọc telemetry phiên cũ trước hiển thị, logging và watchdog.

- Đồng bộ session và revision giữa Node-RED và ESP32; đối chiếu ACK, giới hạn lệnh trùng và phục hồi AUTO sau timeout có điều kiện.

- Tách firmware thành module cảm biến, relay, MQTT và điều phối; dùng một cấu hình MQTT cục bộ cho firmware và Node-RED.
- Tổ chức lại project PlatformIO/Wokwi, flow Node-RED và bộ test; giữ nguyên firmware và nội dung flow tuần 08.
- Bổ sung runtime Node-RED cục bộ với dependency khóa phiên bản và tài liệu nền tảng.
- Lưu báo cáo tuần 08 ngoài cây mã nguồn; lịch sử Git vẫn bảo toàn phiên bản cũ.
