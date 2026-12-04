# Changelog

## v1.0.0

- Phát hành firmware ESP32 đọc DHT22/LDR/PIR và điều khiển hai relay qua MQTT; Node-RED xử lý AUTO/MANUAL, hysteresis, BR1/BR2, session, commandId và ACK.
- Cung cấp website bốn trang, điều khiển và theo dõi trạng thái, lịch sử, thống kê, cảnh báo và trợ lý tiếng Việt bằng văn bản hoặc giọng nói.
- Cung cấp công cụ Setup/Start/Stop cho Windows, xác thực tách biệt Editor và website/API, hướng dẫn sử dụng và mô phỏng Wokwi.
- Kiểm thử đã thực hiện: 154 unit, 4 integration MQTT cô lập, build PlatformIO và 27 thao tác do người dùng nghiệm thu; số liệu và giới hạn xem README.

## Lịch sử phát triển

- Loại bỏ Dashboard FlowFuse cũ; giữ website riêng và các luồng nghiệp vụ.
- Bổ sung Setup/Start/Stop trên Windows và cấu hình xác thực cục bộ riêng cho quản trị và website/API. Người dùng đã trực tiếp nghiệm thu Setup, Start, Stop, đăng nhập website và kết nối Wokwi; Wokwi vẫn được khởi chạy và dừng thủ công. Chỉ hỗ trợ localhost; chưa nghiệm thu toàn bộ E2E thực tế.
- `npm audit` ngày 04/12/2026 báo 37 cảnh báo (24 moderate, 13 high); cần đánh giá và xử lý phù hợp, không tự nâng cấp hàng loạt.

- Trợ lý nổi dùng nhận diện tiếng Việt của trình duyệt, nhập chữ, giữ để nói, truy vấn và API điều khiển sẵn có; microphone trong chat chỉ điền bản nháp, không tự gửi. HTTP 202 không phải ACK.

- Cải thiện danh sách hoạt động, hộp thoại lịch sử, bộ lọc nhanh và chỉ báo kết nối; hỗ trợ reduced motion.

- Bổ sung toast theo sự kiện, trạng thái unknown trung tính, ba tab thống kê và tải theo nhu cầu; biểu đồ thể hiện gián đoạn theo dữ liệu thực tế.

- Tinh chỉnh 03B hướng người dùng: sửa custom element HTML tự đóng làm mất chữ, hợp nhất responsive/tokens sáng tối, công tắc bốn trạng thái, thông báo theo xác nhận thực tế, SVG giữ hoạt ảnh qua polling, biểu đồ ngắt khoảng gián đoạn và lịch sử phân trang 10 dòng giữ trang đang xem.

- Xây dựng website Smart Home riêng bốn trang, hệ thiết kế sáng/tối và responsive, phòng axonometric tương tác, công tắc thiết bị chung, biểu đồ SVG và bộ lọc lịch sử. Một vòng đọc API tuần tự, HTTP điều khiển qua bộ điều phối đã có.

- Tinh gọn giao diện kỹ thuật: sơ đồ Wokwi, bố trí Node-RED theo kết nối và log Serial ASCII dạng bảng với hai mức NORMAL/DEBUG.

- Dọn nguồn lịch sử đã bảo toàn trong Git; đồng bộ chất lượng trạng thái khi mất telemetry.

- Bổ sung snapshot ứng dụng, lịch sử JSONL phiên bản mới và thống kê theo sự kiện đã đối chiếu; lọc telemetry phiên cũ trước hiển thị, logging và watchdog.

- Đồng bộ session và revision giữa Node-RED và ESP32; đối chiếu ACK, giới hạn lệnh trùng và phục hồi AUTO sau timeout có điều kiện.

- Tách firmware thành module cảm biến, relay, MQTT và điều phối; dùng một cấu hình MQTT cục bộ cho firmware và Node-RED.
- Tổ chức lại project PlatformIO/Wokwi, flow Node-RED và bộ test; giữ nguyên firmware và nội dung flow tuần 08.
- Bổ sung runtime Node-RED cục bộ với dependency khóa phiên bản và tài liệu nền tảng.
- Lưu báo cáo tuần 08 ngoài cây mã nguồn; lịch sử Git vẫn bảo toàn phiên bản cũ.
