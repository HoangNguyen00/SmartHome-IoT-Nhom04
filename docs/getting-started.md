# Cài đặt và chạy

Môi trường đã kiểm tra: Windows PowerShell 5.1, Node.js 22.22.3, npm 10.9.8, PlatformIO Core 6.2.0. VS Code có PlatformIO IDE 3.3.4 và Wokwi Simulator 4.1.0. Cài các công cụ tương ứng nếu chưa có; lần đầu có thể cần mạng để tải package.

## Cài đặt lần đầu trên Windows

1. Cài [Node.js LTS](https://nodejs.org/) và [Visual Studio Code](https://code.visualstudio.com/). Trong VS Code, mở Extensions và cài **PlatformIO IDE** và **Wokwi Simulator**. Khởi động lại VS Code nếu PlatformIO chưa sẵn sàng. Cần kết nối Internet khi tải thư viện lần đầu.
2. Mở thư mục dự án, nhấn đúp `Setup.bat` và chờ cài đặt, build. Tạo tên và mật khẩu riêng cho quản trị Node-RED và cho người dùng Smart Home theo hướng dẫn. Mật khẩu tối thiểu 10 ký tự; hai tài khoản và mật khẩu phải khác nhau. Không dùng mật khẩu chung. Nếu cài đặt bị gián đoạn, chạy lại `Setup.bat`; cấu hình có sẵn không bị ghi đè.
3. Nhấn đúp `Start.bat`. Mở `http://localhost:1880/smart-home/` nếu trình duyệt chưa tự mở và đăng nhập bằng tài khoản Smart Home. Website và API dùng cùng tài khoản. Editor tại `http://localhost:1880/` dùng tài khoản quản trị riêng. Mở website không chứng minh MQTT hay ESP32 đã kết nối.
4. Chọn mở VS Code khi được hỏi. Chạy Wokwi theo hướng dẫn bên dưới. Khi kết thúc, nhấn `Stop.bat` và dừng Wokwi bằng nút Stop. `Stop.bat` chỉ dừng runtime do công cụ này quản lý, không tắt Node-RED chạy riêng.

Nếu cổng 1880 đang bận, dừng đúng chương trình đang dùng cổng rồi chạy lại Start; công cụ không tự tắt chương trình khác. Nếu thiếu công cụ, đọc thông báo và cài từ địa chỉ chính thức. Nếu không tải được thư viện, kiểm tra Internet và chạy lại Setup. Nếu đổi MQTT, chạy lại Setup để build firmware; xem [cấu hình](configuration.md).

Mật khẩu được lưu dưới dạng hash trong `config/security.json` cục bộ, không commit. Thiếu cấu hình này thì runtime từ chối khởi động. Bảo vệ file cục bộ và tài khoản Windows; HTTP Basic không mã hóa, chỉ dùng trên localhost. LAN và Internet không được hỗ trợ; broker công khai cũng không có xác thực hoặc mã hóa. Không dùng dữ liệu nhạy cảm.

Node-RED phục vụ website trực tiếp, không cần import, Deploy hoặc build frontend. Bốn trang vẫn mở khi chưa bật Wokwi và thể hiện dữ liệu chưa xác minh. Dashboard FlowFuse cũ đã loại bỏ; xem [Dashboard](dashboard.md).

Để mô phỏng từ workspace gốc `DoAn_IoT`, build firmware; trong VS Code chọn **Wokwi: Select Config File**, chọn `firmware/esp32/wokwi.toml`, rồi chạy **Wokwi: Start Simulator**. Bản firmware có nhiều module C++ và header được sinh khi build; chưa xác minh cách đưa trực tiếp project này lên Wokwi Web.

Wokwi không tự khởi chạy hoặc tự dừng theo `Start.bat` và `Stop.bat`: hãy dùng lệnh Start Simulator và nút Stop trong VS Code. Người dùng đã trực tiếp nghiệm thu quy trình Setup, Start, Stop, đăng nhập website và kết nối Wokwi; những tình huống E2E chưa xác minh vẫn cần kiểm tra ở giai đoạn 06.

Khi `diagram.json` thay đổi, dừng và đóng tab mô phỏng cũ, lưu file, chọn lại `firmware/esp32/wokwi.toml` và khởi chạy simulator. Nếu vẫn thấy sơ đồ cũ, dùng **Developer: Reload Window**, chọn lại cấu hình rồi chạy lại. Build firmware chỉ cập nhật binary, không chứng minh tab simulator đã nạp sơ đồ mới. Kiểm tra đúng file `firmware/esp32/diagram.json` nằm cạnh `wokwi.toml`; chưa xác định nguyên nhân phiên trước hiển thị sơ đồ cũ.

## Serial NORMAL và DEBUG

Mặc định firmware build ở mức NORMAL, tốc độ Serial 115200 baud. Timestamp dạng `HH:MM:SS` là thời gian từ lúc khởi động; số giờ tự mở rộng khi chạy lâu. Mỗi mẫu có một dòng, tiêu đề bảng lặp sau 30 mẫu hoặc sau sự kiện. NORMAL giữ thông báo ngắn; topic, payload và định danh đầy đủ nằm trong DEBUG. Log dùng ASCII để giảm lỗi font. `sent` chỉ phản ánh kết quả gửi qua client MQTT, không chứng minh bên nhận đã xử lý.

Để build DEBUG trong PowerShell, tại gốc repository:

```powershell
$env:PLATFORMIO_BUILD_FLAGS = '-DSMART_HOME_DEBUG=1'
pio run -d firmware/esp32
Remove-Item Env:PLATFORMIO_BUILD_FLAGS
```

DEBUG bổ sung payload và định danh MQTT. Sau khi bỏ biến môi trường, build lại bằng `pio run -d firmware/esp32` để trở về NORMAL. Hai mức dùng chung mã nguồn và không thay đổi payload MQTT; kiểm tra `node scripts/mqtt-config.js check` trước khi chạy.
