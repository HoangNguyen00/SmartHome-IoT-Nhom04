# Changelog

## Chưa phát hành

- Giai đoạn 04: trợ lý nổi dùng nhận diện tiếng Việt của trình duyệt, nhập chữ, giữ để nói, truy vấn và API điều khiển sẵn có; microphone trong chat chỉ điền bản nháp, không tự gửi. HTTP 202 không phải ACK. Người dùng đã trực tiếp kiểm tra microphone trên Edge và chấp nhận phiên bản trợ lý cuối cùng; các trường hợp E2E chưa có bằng chứng đầy đủ được chuyển sang giai đoạn 06.

- 03B: thay timeline tràn bằng danh sách hoạt động gọn; chi tiết lịch sử mở hộp thoại độc lập; bộ lọc nhanh chỉ xác nhận sau khi tải thành công; chỉ báo kết nối theo trạng thái thực, hỗ trợ reduced motion. Người dùng đã trực tiếp kiểm tra và chấp nhận giao diện; E2E Wokwi–MQTT–Website còn thực hiện tại giai đoạn 06. Loại 03C điều chỉnh môi trường khỏi phiên bản hiện tại; lưu thiết kế cũ để rà soát tài liệu.

- Final polish 03B: toast tự ẩn theo sự kiện, unknown switch trung tính, ba tab analytics và tải theo nhu cầu, System 5 sự kiện, tooltip trên toàn plot; bỏ ngưỡng ngắt đường 6 giây sai với tốc độ Wokwi. Lưu thiết kế đầu vào thử nghiệm ngoài phạm vi phiên bản hiện tại, không mở rộng firmware/MQTT.

- Tinh chỉnh 03B hướng người dùng: sửa custom element HTML tự đóng làm mất chữ, hợp nhất responsive/tokens sáng tối, công tắc bốn trạng thái, thông báo theo xác nhận thực tế, SVG giữ hoạt ảnh qua polling, biểu đồ ngắt khoảng gián đoạn và lịch sử phân trang 10 dòng giữ trang đang xem.

- Xây dựng website Smart Home riêng bốn trang, hệ thiết kế sáng/tối và responsive, phòng axonometric tương tác, công tắc thiết bị chung, biểu đồ SVG và bộ lọc lịch sử. Một vòng đọc API tuần tự, HTTP điều khiển qua bộ điều phối đã có; không đổi IoT Core. Bỏ ui-template Tổng quan và script đồng bộ; Dashboard cũ vẫn giữ tại `/dashboard/control` để đối chiếu, chưa loại bỏ dependency.

- Tinh gọn giao diện kỹ thuật: sơ đồ Wokwi, bố trí Node-RED theo kết nối và log Serial ASCII dạng bảng với hai mức NORMAL/DEBUG.

- Dọn nguồn lịch sử đã bảo toàn trong Git; đồng bộ chất lượng trạng thái khi mất telemetry.

- Bổ sung snapshot ứng dụng, lịch sử JSONL phiên bản mới và thống kê theo sự kiện đã đối chiếu; lọc telemetry phiên cũ trước hiển thị, logging và watchdog.

- Đồng bộ session và revision giữa Node-RED và ESP32; đối chiếu ACK, giới hạn lệnh trùng và phục hồi AUTO sau timeout có điều kiện.

- Tách firmware thành module cảm biến, relay, MQTT và điều phối; dùng một cấu hình MQTT cục bộ cho firmware và Node-RED.
- Tổ chức lại project PlatformIO/Wokwi, flow Node-RED và bộ test; giữ nguyên firmware và nội dung flow tuần 08.
- Bổ sung runtime Node-RED cục bộ với dependency khóa phiên bản và tài liệu nền tảng.
- Lưu báo cáo tuần 08 ngoài cây mã nguồn; lịch sử Git vẫn bảo toàn phiên bản cũ.
