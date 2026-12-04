# Website Smart Home

Website chính: `http://localhost:1880/smart-home/`. Chạy `npm ci` lần đầu, sau đó `npm start` tại `node-red/`. Cùng runtime phục vụ HTML/CSS/JS qua `httpStatic` và các API; không frontend server, import, Deploy hoặc build frontend mỗi lần chạy. Runtime giới hạn `127.0.0.1`; không đưa API điều khiển này ra Internet hoặc qua proxy công khai.

## Nguồn và cấu trúc 03B

- `index.html`/`styles.css`: shell, điều hướng hash bốn trang và design tokens sáng/tối. Tái sử dụng các nguyên tắc kiểm soát trạng thái, nhãn chất lượng, lưu theme, API và điều khiển từ bản thử trước; thiết kế lại bố cục và mô hình phòng, không duy trì giao diện thứ hai.
- `pages.js`: Tổng quan, Điều khiển, Thống kê & lịch sử, Hệ thống. `components.js`: icon nét SVG, device card, bộ chọn chế độ, cảnh báo, biểu đồ và bảng dùng chung.
- `room.js`: phép chiếu `p(x,y,z)` duy nhất cho sàn, tường và nội thất; đèn/máy lạnh hỗ trợ click, Enter, Space và khóa thao tác theo cùng readiness/pending. Không dùng ảnh tạo giả làm mô hình.
- `state.js`: một trạng thái UI chung, không command manager thứ hai. `api.js`: truy xuất HTTP và chuẩn hóa bộ lọc thời gian.
- `app.js` khởi tạo Vue trực tiếp trên DOM của website riêng. Vue 3.5.47 đã có trong dependency trước đó, nay khai báo trực tiếp và khóa phiên bản; bản trình duyệt được phục vụ cục bộ, không CDN.
- Một vòng polling snapshot: đợi phản hồi xong rồi đặt hẹn 2 giây tiếp theo, timeout 8 giây; không nhiều request đọc đồng thời. Khoảng 10 giây, cùng vòng này chỉ đọc dữ liệu cần cho trang/tab hiện tại: Tổng quan lấy các sự kiện gần đây; Điều khiển chỉ dùng snapshot; Hệ thống lấy 5 sự kiện; tab Thống kê lấy statistics/sensor/system; tab Hoạt động lấy statistics/device/system; tab Lịch sử chỉ truy xuất theo bộ lọc. Bộ lọc mới được đánh phiên để bỏ phản hồi cũ. Tự phục hồi sau lỗi; rời website thì hủy timer/listener và bỏ phản hồi cũ. Đổi trang không tạo timer riêng. Không tự phát lại POST.
- Loại bỏ ui-template Tổng quan, group/page/link/adapter riêng của nó, script dashboard-sync và prestart đồng bộ. Không duy trì Tổng quan FlowFuse thứ hai.
- Dashboard điều khiển cũ giữ tại `/dashboard/control`, cùng ID và wiring nghiệp vụ. Giao diện mới đã được người dùng chấp nhận; widget/cấu hình/dependency FlowFuse cũ chưa được loại bỏ. Cần đánh giá phần không còn dùng và chạy hồi quy trong nhiệm vụ riêng, không xóa CommandTracker, SystemState hoặc node nghiệp vụ.

Điều hướng chính gồm `#overview`, `#control`, `#analytics`, `#system`; không có liên kết tới Dashboard cũ hoặc mục Sắp triển khai. Tổng quan có cảm biến, phòng tương tác, điều khiển nhanh, cảnh báo và hoạt động gần đây; Điều khiển có công tắc, desired/pending/reported, lệnh gần nhất và quy tắc chỉ đọc. Thống kê có chỉ số backend thực sự hỗ trợ, ba biểu đồ cảm biến tách đơn vị, kết quả lệnh, các mốc reported của thiết bị và lịch sử lọc nhóm/thời gian/giới hạn. Hệ thống tách website–backend, broker và ESP32, cùng chất lượng, cảnh báo và sự kiện.

## Tinh chỉnh trải nghiệm 03B

- Sửa nguyên nhân mất nhãn: trong HTML DOM ban đầu, custom element như `<app-icon />` không tự đóng theo cú pháp HTML. HTML parser có thể đưa phần chữ theo sau vào slot của icon, rồi mất khi component không render slot. `index.html` dùng thẻ đóng tường minh; test qua parse5 rồi Vue render để không chỉ kiểm tra chuỗi template. Component template JavaScript được Vue biên dịch trực tiếp, không đi qua bước DOM ban đầu này.
- Một stylesheet dùng chung với token màu đầy đủ cho sáng/tối; sidebar desktop/tablet luôn có tên, màn hình nhỏ chuyển sang drawer, không có rail ẩn chữ ngầm. Cặp màu token chính được kiểm tra tương phản 4,5:1; điều đó không thay thế đo style/layout thực tế trong trình duyệt.
- Mỗi thiết bị có một công tắc chính: on/off theo reported, spinner khi đang gửi/chờ, dấu ngang trung tính ở giữa khi chưa rõ; unknown không dùng ARIA switch false giả làm OFF. Kết quả lệnh trước, desired, mã lệnh và độ trễ đặt trong chi tiết có thể mở. Không dùng ACK cũ như trạng thái hiện tại.
- Toast nổi không chiếm chiều cao nội dung: thành công/thông tin tự ẩn sau 3,5 giây, cảnh báo 6 giây, lỗi 8 giây; có fade/slide và nút đóng. Kết nối lần đầu/phục hồi/mất kết nối chỉ báo khi đổi trạng thái; không có banner offline lặp, header luôn có chỉ báo nhỏ và spinner khi request thực sự đang chạy. Thông báo chung phân loại đang xử lý/thành công/lỗi/kết nối, chỉ báo thành công từ kết quả confirmed/late_ack mới ở phiên đang xác minh. Không lặp theo polling. Đóng thông báo không sửa cảnh báo SystemState; cảnh báo môi trường last_known có nhãn rõ.
- SVG giữ nguyên node ánh sáng, gió và chuyển động khi polling: thay class/state thay vì tạo lại node liên tục. Đèn có fade/glow, gió chuyển động theo dash, cánh gió mở, chỉ báo chuyển động pulse; `prefers-reduced-motion` tắt hoạt ảnh. Minh họa sáng môi trường chỉ theo LDR hợp lệ, không phải phép đo Lux hoặc mô phỏng nhiệt độ.
- Biểu đồ tách đoạn khi đổi session, có mẫu sai hoặc sự kiện gián đoạn/watchdog trong lịch sử trả về; không lấy 3 giây mô phỏng làm khoảng thực và không ngắt máy móc ở 6 giây. Dữ liệu lịch sử quan sát trong lần rà soát có khoảng mẫu thực 7,9–13,9 giây. Không tự suy ra liên tục ngoài phạm vi bằng chứng có trong lịch sử RAM. Marker chỉ ở mẫu đang tương tác; toàn vùng plot chọn mẫu gần nhất theo thời gian, có crosshair, chuột/chạm và phím trái/phải. Dữ liệu không đổi giữ nguyên đường phẳng.
- Thống kê & lịch sử có ba tab chỉ render nội dung đang chọn. Hoạt động thiết bị hiển thị tối đa sáu mốc đã ghi nhận, chọn tất cả/đèn/máy lạnh; khoảng gián đoạn hiển thị trước mốc tiếp theo, không giả định thời điểm bắt đầu hoặc trạng thái liên tục. Xem tất cả chuyển sang lịch sử nhóm Thiết bị. Hai chỉ số thời gian bật có chiều rộng bằng nhau.
- Lịch sử phân trang mặc định 10 bản ghi (chọn 10/20/50), trong tập bản ghi API trả về. Lọc nhanh 1 giờ/24 giờ chỉ được đánh dấu sau khi dữ liệu đúng khoảng được tải thành công; lỗi giữ kết quả trước. Khi xem trang cũ, giữ snapshot danh sách; có cập nhật mới thì hiện nút xem mới nhất. Chi tiết sự kiện mở hộp thoại riêng, giữ dữ liệu trong lúc polling, đóng bằng Escape và trả focus. Hệ thống chỉ hiện 5 sự kiện, Xem tất cả mở lịch sử nhóm Hệ thống. Lọc mặc định Sự kiện quan trọng gộp device/command/system; không sửa lịch sử gốc.
- Các mảng lịch sử không đổi giữ nguyên reference, tránh cập nhật đồ thị/bảng không cần thiết. Không bổ sung timer hoặc polling cho component.

## Điều chỉnh cảm biến từ website

Đã đối chiếu extension Wokwi VS Code 4.1.0 trên máy: các command công khai gồm start/pause/resume/restart/stop, không có command đặt trực tiếp nhiệt độ/độ ẩm/LDR/PIR từ HTTP website. Tài liệu [Automation Scenarios](https://docs.wokwi.com/wokwi-ci/automation-scenarios) có `set-control` qua Wokwi CLI; đây không phải API đã xác minh điều khiển instance VS Code hiện đang mở. Chưa có cầu nối được kiểm thử giữa website và cảm biến của instance đó.

Chức năng điều chỉnh môi trường từ website và 03C không thuộc phiên bản nộp đồ án. Tiếp tục thay cảm biến trực tiếp trong Wokwi. [Thiết kế đầu vào thử nghiệm ESP32](environment-test-input-design.md) được giữ để rà soát tài liệu, không triển khai firmware/MQTT hay cài thêm công cụ cho chức năng này. Người dùng đã chấp nhận trợ lý giọng nói giai đoạn 04; xem [hướng dẫn trợ lý](assistant.md) và các trường hợp E2E còn cần kiểm tra ở giai đoạn 06.

Biểu đồ chỉ dùng lịch sử RAM trả về; không điền dữ liệu giả. Dòng thời gian không nội suy trạng thái giữa các mốc hoặc nối qua mất xác minh. Thống kê timeout và ACK muộn có thể cùng đếm một command, nên biểu đồ kết quả không giả làm phân chia toàn bộ các lệnh độc lập. Không báo điện năng hoặc tiết kiệm điện.

## Dữ liệu và điều khiển

Snapshot `/smart-home/data/snapshot` là nguồn duy nhất cho dữ liệu hiển thị. `unknown` không thay bằng 0; `last_known` có nhãn riêng, không bật mô hình như trạng thái hiện tại. Mô hình bật đèn/gió chỉ theo reported đã xác minh. LDR là ADC, PIR là phát hiện chuyển động; không mô phỏng vật lý hoặc sinh dữ liệu.

POST JSON cùng nguồn:

- `/smart-home/control/device`: `{ "device": "light", "command": "ON" }`, chỉ `light`/`ac`, `ON`/`OFF`.
- `/smart-home/control/mode`: `{ "mode": "MANUAL" }`, chỉ `AUTO`/`MANUAL`.

Adapter `node-red/lib/control-api.js` kiểm tra cấu trúc, localhost Host/Origin, content type, readiness và pending; sau đó chuyển tới `Lệnh thủ công → MANUAL` hoặc `Quản lý chế độ AUTO / MANUAL`. Không publish MQTT trực tiếp, không quản lý ACK hoặc quyết định AUTO lần thứ hai.

HTTP 202 `{accepted:true,confirmed:false}` chỉ là backend tiếp nhận, không phải xác nhận relay. HTTP 400: payload sai; 403: nguồn/Host không phù hợp; 415: không JSON; 409: thiết bị chưa xác minh hoặc đang pending. JSON hỏng bị HTTP parser từ chối. Không dùng Cookie/xác thực riêng trong môi trường phát triển localhost; kiểm tra nguồn không thay thế bảo mật khi triển khai qua Internet.

UI không đổi reported/mode ngay khi bấm. Nó tiếp tục đọc snapshot để hiển thị desired, pending, reported, lastCommand và timeout/rejected/ACK muộn. POST lỗi không retry: người dùng được báo chưa biết yêu cầu đã tới hay chưa, phải đối chiếu trạng thái. Nút khóa khi chưa kết nối/xác minh, đang gửi hoặc thiết bị pending. Thông tin kết nối backend, MQTT, ESP32 và chất lượng dữ liệu tách biệt.

## Kiểm tra và nghiệm thu

Từ workspace: `node --test tests/unit/*.test.js`; tại `node-red/`: `npm run test:integration`. Test giữ các kiểm tra unknown/last_known/reported/pending/kết quả lệnh/sáng tối, kiểm tra polling không chồng request, phục hồi không replay, API validation và render Vue của cả bốn trang. Các test dữ liệu kiểm tra lọc thời gian, phản hồi bộ lọc cũ, đọc tuần tự, biểu đồ không đổi đơn vị/không bịa giá trị, phép chiếu phòng và keyboard binding. Test tích hợp dùng Node-RED, HTTP thật, Aedes loopback và client ESP32 giả lập; không gửi thử nghiệm tới broker công khai.

Người dùng đã trực tiếp kiểm tra và chấp nhận giao diện 03B sau các sửa lỗi cuối. HTTP 200, render phía server và integration dùng client giả lập không chứng minh Wokwi E2E. Tại giai đoạn 06, kiểm tra thực tế telemetry, AUTO/MANUAL, điều khiển hai relay và ACK, pending/timeout, gián đoạn telemetry/MQTT và phục hồi phiên không replay, cùng cảnh báo/lịch sử/thống kê. Xác minh riêng các trường hợp trình duyệt, console, focus, theme và kích thước chưa có bằng chứng; không suy rộng việc chấp nhận giao diện thành PASS cho mọi kịch bản.

## Khởi chạy và kiểm tra thực tế

1. Tại `node-red/`, sau khi đã `npm ci`, chạy `npm start`. Giữ terminal này chạy; không khởi động instance thứ hai nếu cổng 1880 đã được runtime dự án sử dụng.
2. Mở `http://localhost:1880/smart-home/`. Website vẫn có đủ bốn trang khi không có thiết bị. “Website đã kết nối” không đồng nghĩa ESP32 đã xác minh.
3. Trong VS Code workspace gốc `DoAn_IoT`, chọn **Wokwi: Select Config File** → `firmware/esp32/wokwi.toml`, rồi **Wokwi: Start Simulator**. Chỉ build lại nếu artifact thiếu hoặc đổi firmware/cấu hình; checkpoint giao diện không thay firmware.
4. Giữ Node-RED và Wokwi chạy. Khi snapshot đã xác minh, website tự mở khóa điều khiển. Kiểm tra thay đổi cảm biến, bật/tắt bằng card và mô hình, mode, ACK/pending và chuyển trang; không F5 để đồng bộ.
5. Dừng Wokwi để kiểm tra watchdog rồi chạy lại, quan sát dữ liệu cuối đã biết và phục hồi. Không suy ra Wokwi đã dừng chỉ vì telemetry mất; trạng thái tiến trình simulator cần kiểm tra riêng.

Khi cập nhật website chỉ cần tải lại trình duyệt để lấy mã mới; không import/Deploy hoặc build frontend. Setup/Start/Stop của giai đoạn sau có thể dùng cùng `npm ci`/`npm start`; chưa bổ sung bộ script cài đặt riêng.
