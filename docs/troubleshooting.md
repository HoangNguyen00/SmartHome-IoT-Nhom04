# Xử lý sự cố

Các bước dưới đây không yêu cầu quyền quản trị Windows. Không gửi mật khẩu, `config/security.json`, `config/mqtt.json` hoặc giấy phép Wokwi cho người khác.

| Dấu hiệu | Nguyên nhân và cách kiểm tra | Cách khắc phục |
|---|---|---|
| Setup báo thiếu Node.js/npm | Chưa cài hoặc terminal chưa nhận PATH | Cài [Node.js LTS](https://nodejs.org/), đóng và mở lại terminal rồi chạy lại Setup. |
| PlatformIO chưa sẵn sàng | Extension chưa cài xong hoặc chưa khởi tạo | Cài PlatformIO IDE trong VS Code, đợi hoàn tất, khởi động lại VS Code rồi chạy Setup. |
| Tải thư viện thất bại hoặc Setup bị gián đoạn | Mạng, registry hoặc dung lượng | Kiểm tra mạng và dung lượng, chạy lại Setup; công cụ giữ cấu hình hiện có và chỉ cài/build khi cần. |
| Không tạo được tài khoản | Tên sai quy tắc, mật khẩu ngắn/trùng hoặc xác nhận không khớp | Đọc thông báo và nhập lại tại chỗ; mật khẩu 10 ký tự trở lên, tối đa 72 byte UTF-8. Nếu lỗi ghi file, kiểm tra quyền ghi thư mục và chạy lại. |
| Quên mật khẩu | Chỉ hash được lưu, không thể đọc lại mật khẩu | Dừng Node-RED và làm theo mục đặt lại tài khoản bên dưới. Hai tài khoản sẽ được tạo lại; không sửa MQTT hay lịch sử. |
| Trình duyệt từ chối đăng nhập | Nhầm tài khoản Editor với tài khoản website, hoặc mật khẩu sai | Website dùng tài khoản Smart Home, Editor dùng tài khoản quản trị; nhập lại đúng, thử cửa sổ riêng tư nếu trình duyệt lưu thông tin cũ. |
| Start báo cổng 1880 bận | Chương trình khác đang nghe cổng | Kiểm tra ứng dụng đang dùng cổng, dừng đúng ứng dụng nếu phù hợp rồi chạy Start; công cụ không tự tắt tiến trình khác. |
| Wokwi yêu cầu giấy phép | Extension chưa kích hoạt | Làm theo mục kích hoạt trong [cài đặt](getting-started.md); không cần CLI token. |
| Không tìm thấy `wokwi.toml` | Mở sai thư mục hoặc chưa chọn config | Mở thư mục gốc có `Setup.bat`, F1 → Wokwi: Select Config File → `firmware/esp32/wokwi.toml`. |
| Thiếu firmware hoặc build lỗi | Chưa chạy Setup, cấu hình thay đổi hoặc lỗi tải thư viện | Chạy lại Setup, đọc lỗi PlatformIO và kiểm tra mạng; `wokwi.toml` trỏ tới `.pio/build/esp32dev/` bên trong `firmware/esp32`. |
| Sơ đồ Wokwi cũ | Tab mô phỏng chưa nạp lại | Dừng và đóng tab, chọn lại config; nếu cần chạy Developer: Reload Window rồi khởi động lại. |
| Website không có dữ liệu / MQTT hoặc ESP32 chưa kết nối | Wokwi chưa chạy, broker hoặc mạng mất, phiên chưa xác minh | Kiểm tra Serial Terminal và trang Hệ thống, giữ Wokwi chạy và chờ đồng bộ; kiểm tra mạng và cấu hình MQTT. Không coi trạng thái cũ là hiện tại. |
| Công tắc bị khóa | Thiết bị chưa xác minh, mất telemetry hoặc đang chờ ACK | Chờ trạng thái sẵn sàng hoặc kiểm tra cảnh báo/Serial; không gửi lặp liên tục. |
| Microphone không nghe tiếng Việt | Thiếu quyền, thiết bị đầu vào, mạng hoặc hỗ trợ trình duyệt | Cho phép microphone trong Windows và trình duyệt, chọn đúng thiết bị, thử Edge và kiểm tra mạng; có thể nhập văn bản. |
| Stop.bat không dừng Wokwi | Simulator chạy trong VS Code, không do Stop.bat quản lý | Nhấn Stop trong tab Wokwi. Stop.bat chỉ dừng runtime được công cụ xác minh. |

## Đặt lại hai tài khoản

Đã kiểm thử quy trình trên bản sao dự án Windows với đường dẫn bảo mật mặc định: cấu hình MQTT giữ nguyên, website nhận tài khoản mới và từ chối tài khoản cũ. Nếu tự đặt biến `SMART_HOME_SECURITY_CONFIG`, hãy nhờ người quản trị xác định cấu hình đang dùng trước; không áp dụng máy móc các bước dưới. Hãy giữ bản sao dự phòng ở nơi riêng tư; file chứa hash mật khẩu, không gửi hoặc đưa lên Git.

1. Dừng Node-RED bằng `Stop.bat`; nếu runtime được khởi chạy theo cách khác, dừng đúng runtime đó. Dừng Wokwi thủ công nếu đang chạy.
2. Mở thư mục `config` của dự án. Di chuyển `security.json` đến một thư mục sao lưu an toàn **ngoài repository**; không xóa hoặc sửa `mqtt.json` và không động đến `node-red/.runtime/logs`. Nếu chưa thấy đuôi file trong Windows Explorer, bật **View → File name extensions** để tránh chọn nhầm.
3. Chạy `Setup.bat`, tạo lại cả tài khoản quản trị lẫn Smart Home. Nếu Setup báo lỗi, giữ file sao lưu và xử lý lỗi trước khi tiếp tục.
4. Chạy `Start.bat`; thử đăng nhập website bằng tài khoản Smart Home mới và Editor bằng tài khoản quản trị mới. Đóng trình duyệt hoặc dùng cửa sổ riêng tư nếu trình duyệt vẫn tự điền tài khoản cũ.
5. Giữ bản sao lưu bảo mật cho đến khi xác nhận thành công. Nếu cần khôi phục, dừng runtime, di chuyển file `security.json` mới sang nơi an toàn khác, đưa bản sao cũ về đúng `config/security.json`, rồi chạy `Start.bat`. Không gửi các file này cho người khác.
