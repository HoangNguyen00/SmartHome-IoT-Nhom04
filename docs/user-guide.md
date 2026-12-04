# Sử dụng Smart Home

Sau khi [cài đặt](getting-started.md), chạy `Start.bat`, đăng nhập website bằng tài khoản Smart Home và tự mở Wokwi trong VS Code. Chờ trạng thái kết nối thiết bị sẵn sàng; website kết nối không có nghĩa ESP32 đã kết nối. Dữ liệu cũ hoặc chưa xác minh được ghi rõ, không coi là trạng thái hiện tại.

## Giám sát và điều khiển

- **Tổng quan** hiển thị nhiệt độ °C, độ ẩm %, ánh sáng ADC (không phải lux), chuyển động, mô hình phòng, cảnh báo và điều khiển nhanh. Trong Wokwi nhấn DHT22, LDR hoặc PIR để thay đổi giá trị, sau đó chờ telemetry cập nhật.
- Dùng công tắc đèn/máy lạnh ở trang **Điều khiển** hoặc nhấn thiết bị trong mô hình phòng. Thao tác thủ công chuyển hệ thống sang **MANUAL**. Nếu nút khóa, kiểm tra kết nối và trạng thái chờ lệnh. Chọn **AUTO** để hệ thống tiếp tục tự động theo mẫu mới.
- AUTO bật đèn khi PIR HIGH và LDR > 2000, tắt khi PIR LOW hoặc LDR ≤ 2000; điều kiện đổi đèn phải ổn định 6 giây. AC bật khi PIR HIGH và nhiệt độ > 30°C; tắt khi nhiệt độ ≤ 26°C hoặc PIR LOW. Khoảng trên 26 đến 30°C giữ trạng thái trước; AC có giới hạn đảo trạng thái 10 giây. Xem [quy tắc](automation-rules.md).
- Một thông báo đã gửi hoặc HTTP 202 chỉ nói yêu cầu được tiếp nhận, không xác nhận relay đã thực hiện. Theo dõi trạng thái thiết bị, chỉ báo đang chờ, kết quả và lịch sử; chỉ ACK phù hợp mới xác nhận. Trợ lý không thể gắn chắc chắn ACK với yêu cầu vừa gửi.
- **Thống kê & lịch sử** có các tab Thống kê, Hoạt động và Lịch sử. Chọn nhóm, khoảng thời gian, giới hạn rồi áp dụng bộ lọc; dùng các nút phân trang để xem trong tập dữ liệu đã tải. **Hệ thống** hiển thị kết nối, cảnh báo và sự kiện. Chọn nút giao diện sáng/tối trên thanh điều hướng để đổi chủ đề.

## Trợ lý

Nhấn robot góc dưới bên phải để mở chat; nhập một câu và nhấn biểu tượng gửi hoặc Enter. Ví dụ: “Bật đèn”, “Tắt máy lạnh”, “Chuyển sang chế độ AUTO”, “Chế độ MANUAL”, “Nhiệt độ hiện tại”, “Kiểm tra kết nối”. Câu phủ định, mơ hồ hoặc nhiều yêu cầu có thể bị từ chối.

Nhấn microphone **trong chat** để điền văn bản, xem/chỉnh sửa rồi nhấn gửi; nhận diện không tự gửi. Để nói nhanh, **nhấn giữ robot**, nói rồi thả để xử lý. Cấp quyền microphone khi được hỏi; Escape hủy nhận diện. Biểu tượng loa bật đọc phản hồi khi trình duyệt có giọng tiếng Việt. Âm thanh có thể được dịch vụ nhận diện của trình duyệt xử lý qua Internet. Chi tiết: [trợ lý](assistant.md).

## Mất kết nối và dừng

Khi telemetry mất, website cảnh báo, trạng thái cũ không còn được xem là đã xác minh và nút điều khiển có thể bị khóa. Khởi động lại Wokwi và chờ phiên/telemetry được xác minh; hệ thống không tự phát lại lệnh thủ công cũ. Dừng Simulator bằng nút Stop trong Wokwi; sau đó chạy `Stop.bat` để dừng Node-RED. Hướng dẫn [xử lý sự cố](troubleshooting.md).
