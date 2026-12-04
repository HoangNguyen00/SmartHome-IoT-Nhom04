# Trợ lý Smart Home

Trợ lý trong website `/smart-home/` hỗ trợ những câu lệnh cố định cho đèn, máy lạnh, chế độ và trạng thái cảm biến. Đây không phải trợ lý trả lời mọi câu hỏi. Không có LLM hay máy chủ nhận diện riêng.

## Cách sử dụng

- Nhấn nút robot ở góc phải dưới để mở hoặc thu gọn hộp trò chuyện; thao tác này không bật microphone. Nhập câu lệnh và nhấn **Gửi**, hoặc nhấn một câu gợi ý.
- Trong hộp trò chuyện nhấn biểu tượng microphone và nói; nội dung xuất hiện trong ô nhập, không tự gửi. Sau khi nhận diện kết thúc, chỉnh sửa nếu cần rồi nhấn biểu tượng gửi hoặc Enter. Chữ đã nhập trước đó được giữ lại. Nhấn microphone lần nữa để dừng; Escape hủy phần nhận diện. Cho phép microphone của trình duyệt khi được hỏi.
- Để nói nhanh, giữ nút robot khoảng nửa giây, nói và thả nút. Chỉ văn bản cuối cùng mới được xử lý. Hủy bằng Escape, hủy thao tác chạm hoặc rời trang; microphone có giới hạn 30 giây.
- Có thể bật hoặc tắt biểu tượng loa nếu trình duyệt có giọng `vi-VN`; nếu không, câu trả lời vẫn hiện bằng văn bản. Nút thông tin trên header giải thích quyền riêng tư và cách dùng. Không tự khởi động lại microphone sau khi đọc.

Ví dụ: “Bật đèn”, “Mở đèn”, “Tắt máy lạnh”, “Bật điều hòa”, “Chuyển sang chế độ AUTO”, “Chế độ MANUAL”, “Đèn đang bật hay tắt?”, “Máy lạnh đang bật hay tắt?”, “Nhiệt độ hiện tại”, “Độ ẩm hiện tại”, “Ánh sáng hiện tại”, “Có phát hiện chuyển động không?”, “Kiểm tra kết nối”, “Đang ở chế độ nào?”.

Mỗi câu chỉ chứa một yêu cầu. Câu phủ định, mơ hồ, câu hỏi không được hỗ trợ hoặc nhiều lệnh bị từ chối để tránh điều khiển ngoài ý muốn. Các câu gợi ý, văn bản và giọng nói dùng cùng bộ phân tích.

## Dữ liệu và xác nhận

Trợ lý dùng cùng snapshot, readiness, khóa điều khiển và API của website. Lệnh thiết bị vẫn đi qua điều phối MANUAL hiện có. Khi mất kết nối hoặc thiết bị chưa sẵn sàng, không gửi lệnh và không phát lại sau phục hồi. HTTP 202 chỉ xác nhận tiếp nhận; API hiện tại không trả commandId để trợ lý liên kết chắc chắn ACK với yêu cầu vừa gửi, nên trợ lý không tuyên bố relay đã thực hiện thành công. Xem trạng thái thực trên thẻ thiết bị, mô hình hoặc lịch sử. Chuyển chế độ được theo dõi bằng snapshot, không suy ra từ HTTP 202.

Truy vấn cảm biến và thiết bị phân biệt dữ liệu hiện tại, lần cuối đã biết và chưa có dữ liệu. Hội thoại chỉ lưu trong bộ nhớ trang (tối đa 60 tin), không lưu âm thanh hoặc transcript lâu dài. Microphone chỉ khởi động khi người dùng thao tác và có thể gửi âm thanh tới dịch vụ nhận diện của trình duyệt qua Internet.

## Kiểm tra thực tế

1. Chạy `Start.bat` sau khi đã thiết lập bằng `Setup.bat`; tránh khởi chạy instance thứ hai trên cổng 1880. Mở `http://localhost:1880/smart-home/` trong Edge và đăng nhập bằng tài khoản Smart Home.
2. Từ workspace gốc VS Code, chọn **Wokwi: Select Config File** → `firmware/esp32/wokwi.toml`, rồi **Wokwi: Start Simulator**. Chờ website báo thiết bị sẵn sàng. Điều chỉnh cảm biến trực tiếp trên Wokwi.
3. Kiểm tra nút robot, nhập chữ và các câu gợi ý; hỏi cảm biến và trạng thái của cả hai thiết bị. Kiểm tra bốn trang và sáng/tối.
4. Cho phép microphone, thử lần lượt các câu bật/tắt đèn, bật/tắt máy lạnh, AUTO/MANUAL; kiểm tra cả biểu tượng microphone trong chat và giữ/thả nút robot. Đối chiếu relay Wokwi, trạng thái, pending, lịch sử và ACK thực tế; không coi thông báo tiếp nhận là ACK.
5. Thử hủy bằng Escape, buông trước khi microphone sẵn sàng và rời tab; xác minh microphone dừng. Thử khi thiết bị chưa sẵn sàng, mất kết nối và phục hồi; không tự phát lại lệnh.
6. Nếu có giọng tiếng Việt, bật đọc phản hồi và kiểm tra không đọc chồng hoặc tự nghe lại. Nếu không có giọng phù hợp, ghi nhận giới hạn và tiếp tục bằng văn bản.

Người dùng đã báo kiểm thử microphone độc lập thành công trên Microsoft Edge với tiếng Việt và AUTO/MANUAL, sau đó trực tiếp kiểm tra và chấp nhận phiên bản trợ lý cuối cùng. Việc chấp nhận này không xác nhận từng trường hợp E2E ở trên đã được kiểm chứng đầy đủ. Tại giai đoạn 06, thực hiện và ghi nhận riêng các trường hợp còn thiếu: nhận diện từng câu thực tế; hai chế độ microphone, hủy và chống gửi lặp; Wokwi relay/AUTO/MANUAL/command/ACK và timeout; ngắt/phục hồi không replay; giọng đọc và các tổ hợp trình duyệt/kích thước chưa được xác minh.
