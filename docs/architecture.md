# Kiến trúc

Hệ thống gồm bốn tầng: cảm biến và relay mô phỏng bằng Wokwi; ESP32 kết nối Wi-Fi/MQTT; broker và Node-RED tiếp nhận dữ liệu, quản lý trạng thái và automation; website riêng hiển thị và nhận thao tác qua HTTP API.

Website `dashboard/` được cùng runtime Node-RED phục vụ bằng `httpStatic` tại `/smart-home/`, dùng Vue bản trình duyệt cục bộ, HTML/CSS/SVG; không nhúng ui-template, không thêm server hoặc build frontend. Một vòng polling snapshot tuần tự cập nhật tự động sau mỗi phản hồi + 2 giây, không chồng request. POST điều khiển chỉ đi qua adapter xác thực rồi tới bộ điều phối MANUAL/mode hiện có; không retry lệnh khi lỗi hoặc phục hồi mạng. Runtime giới hạn localhost. Xem [Dashboard](dashboard.md) về API và giới hạn nghiệm thu.

`index.html`/`styles.css` là shell và hệ thiết kế chung. `pages.js` chứa bốn trang, `components.js` chứa device card, chế độ, biểu đồ, cảnh báo và bảng; `room.js` dùng một phép chiếu axonometric chung. `state.js` giữ phép chiếu dữ liệu UI duy nhất, `api.js` là lớp HTTP. Không có polling riêng cho component: cùng một vòng đọc snapshot và, khi đến hạn khoảng 10 giây, lần lượt đọc thống kê/các nhóm lịch sử. Mỗi phản hồi lịch sử được đối chiếu phiên bộ lọc; đổi trang không tạo thêm timer. Không biến lớp frontend thành command manager.

FlowFuse Dashboard cũ vẫn giữ tại `/dashboard/control` để đối chiếu. Giao diện website 03B đã được người dùng chấp nhận; widget, cấu hình và dependency cũ chưa được loại bỏ. Việc đánh giá và loại bỏ phần không còn dùng cần nhiệm vụ riêng cùng hồi quy, không xóa các node nghiệp vụ.

ESP32 publish telemetry và status. Node-RED nhận hai luồng này, quyết định AUTO/MANUAL, gửi command; ESP32 thực thi và phản hồi status. Dashboard ưu tiên trạng thái ESP32 báo về. Node-RED theo dõi desired, pending và reported, timeout 10 giây và watchdog telemetry. Không coi việc publish là xác nhận relay.

AUTO dùng PIR và LDR để quyết định đèn với BR1 6 giây; dùng PIR và nhiệt độ cho máy lạnh với hysteresis 26–30°C và BR2 10 giây. MANUAL không bị rule AUTO ghi đè. Luồng cụ thể nằm trong `node-red/flows.json`.
