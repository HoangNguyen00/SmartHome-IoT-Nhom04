# Cài đặt và chạy

Môi trường đã kiểm tra: Windows PowerShell 5.1, Node.js 22.22.3, npm 10.9.8, PlatformIO Core 6.2.0. VS Code có PlatformIO IDE 3.3.4 và Wokwi Simulator 4.1.0. Cài các công cụ tương ứng nếu chưa có; lần đầu có thể cần mạng để tải package.

Node-RED yêu cầu Node.js từ 22.9 trở lên; dùng bản LTS tương thích. Cài [Node.js](https://nodejs.org/) và [VS Code](https://code.visualstudio.com/), mở VS Code, nhấn **Ctrl+Shift+X** và cài [PlatformIO IDE](https://marketplace.visualstudio.com/items?itemName=platformio.platformio-ide) cùng [Wokwi Simulator](https://marketplace.visualstudio.com/items?itemName=Wokwi.wokwi-vscode). Chờ PlatformIO chuẩn bị xong, rồi khởi động lại VS Code nếu cần. Hướng dẫn chính thức của [PlatformIO](https://platformio.org/install/ide?install=vscode). [Edge](https://www.microsoft.com/edge/download) được khuyến nghị cho giọng nói; [Git](https://git-scm.com/downloads) chỉ cần nếu chọn clone.

### Kích hoạt Wokwi trong VS Code

1. Nhấn **F1** hoặc **Ctrl+Shift+P**, chọn **Wokwi: Request a new License** và cho phép mở trang Wokwi.
2. Nhấn **GET YOUR LICENSE**; đăng nhập hoặc tạo tài khoản nếu được yêu cầu. Xác nhận chuyển giấy phép từ trình duyệt sang VS Code; có thể phải xác nhận ở cả hai nơi.
3. VS Code thông báo **License activated for ...** khi thành công. Giấy phép này không phải API Token của Wokwi CLI: dự án không yêu cầu token, CLI hay mua gói. Không chia sẻ giấy phép hoặc thông tin tài khoản.

Quy trình theo [tài liệu Wokwi](https://docs.wokwi.com/vscode/getting-started); nếu trang hoặc thông báo thay đổi, làm theo hướng dẫn chính thức đang hiển thị.

### Tải mã nguồn

Repository [GitHub](https://github.com/HoangNguyen00/SmartHome-IoT-Nhom04) hiện là private: cần đăng nhập và được chủ repository cấp quyền. Chọn nhánh `feat/final-release`, **Code → Download ZIP**, rồi giải nén. Hoặc, nếu đã cài Git và xác thực tài khoản được cấp quyền, mở terminal tại thư mục muốn chứa dự án và chạy `git clone -b feat/final-release https://github.com/HoangNguyen00/SmartHome-IoT-Nhom04.git`. Mở **File → Open Folder** trong VS Code và chọn thư mục vừa giải nén/clone, nơi có `Setup.bat`, `firmware` và `node-red`.

## Cài đặt lần đầu trên Windows

1. Cài [Node.js LTS](https://nodejs.org/) và [Visual Studio Code](https://code.visualstudio.com/). Trong VS Code, mở Extensions và cài **PlatformIO IDE** và **Wokwi Simulator**. Khởi động lại VS Code nếu PlatformIO chưa sẵn sàng. Cần kết nối Internet khi tải thư viện lần đầu.
2. Mở thư mục dự án, nhấn đúp `Setup.bat` và chờ cài đặt, build. Tạo tên và mật khẩu riêng cho quản trị Node-RED và cho người dùng Smart Home theo hướng dẫn. Mật khẩu tối thiểu 10 ký tự; hai tài khoản và mật khẩu phải khác nhau. Không dùng mật khẩu chung. Nếu cài đặt bị gián đoạn, chạy lại `Setup.bat`; cấu hình có sẵn không bị ghi đè.
3. Nhấn đúp `Start.bat`. Mở `http://localhost:1880/smart-home/` nếu trình duyệt chưa tự mở và đăng nhập bằng tài khoản Smart Home. Website và API dùng cùng tài khoản. Editor tại `http://localhost:1880/` dùng tài khoản quản trị riêng. Mở website không chứng minh MQTT hay ESP32 đã kết nối.
4. Chọn mở VS Code khi được hỏi. Chạy Wokwi theo hướng dẫn bên dưới. Khi kết thúc, nhấn `Stop.bat` và dừng Wokwi bằng nút Stop. `Stop.bat` chỉ dừng runtime do công cụ này quản lý, không tắt Node-RED chạy riêng.

Setup kiểm tra công cụ và mạng khi cần, cài dependency bằng `npm ci` nếu chưa sẵn sàng, tạo cấu hình MQTT riêng nếu chưa có và build firmware nếu cần. Khi hỏi, có thể dùng ví dụ tên quản trị `admin_demo`, tên người dùng `user_demo`; đây chỉ là ví dụ, không phải tài khoản mặc định. Tự đặt hai mật khẩu khác nhau, mỗi mật khẩu ít nhất 10 ký tự và tối đa 72 byte UTF-8, rồi nhập lại để xác nhận. Ký tự được che khi nhập là bình thường; nếu nhập sai, làm theo thông báo để nhập lại. Lưu tài khoản ở nơi an toàn.

Nếu cổng 1880 đang bận, dừng đúng chương trình đang dùng cổng rồi chạy lại Start; công cụ không tự tắt chương trình khác. Nếu thiếu công cụ, đọc thông báo và cài từ địa chỉ chính thức. Nếu không tải được thư viện, kiểm tra Internet và chạy lại Setup. Nếu đổi MQTT, chạy lại Setup để build firmware; xem [cấu hình](configuration.md).

Mật khẩu được lưu dưới dạng hash trong `config/security.json` cục bộ, không commit. Thiếu cấu hình này thì runtime từ chối khởi động. Bảo vệ file cục bộ và tài khoản Windows; HTTP Basic không mã hóa, chỉ dùng trên localhost. LAN và Internet không được hỗ trợ; broker công khai cũng không có xác thực hoặc mã hóa. Không dùng dữ liệu nhạy cảm.

Node-RED phục vụ website trực tiếp, không cần import, Deploy hoặc build frontend. Bốn trang vẫn mở khi chưa bật Wokwi và thể hiện dữ liệu chưa xác minh. Dashboard FlowFuse cũ đã loại bỏ; xem [Dashboard](dashboard.md).

Để mô phỏng từ workspace gốc `DoAn_IoT`, build firmware; trong VS Code chọn **Wokwi: Select Config File**, chọn `firmware/esp32/wokwi.toml`, rồi chạy **Wokwi: Start Simulator**. Bản firmware có nhiều module C++ và header được sinh khi build; chưa xác minh cách đưa trực tiếp project này lên Wokwi Web.

Trong Simulator, nhấn cảm biến để đổi giá trị, quan sát relay/LED và Serial Terminal. Nhấn nút Stop để dừng; chạy lại bằng **Wokwi: Start Simulator**. `platformio.ini` khai báo board, thư viện và môi trường build; `diagram.json` mô tả mạch; `wokwi.toml` trỏ tới `firmware.bin` (chương trình đã build) và `firmware.elf` (thông tin chương trình phục vụ debug), tương đối từ thư mục `firmware/esp32/`. Xem [cấu hình Wokwi](https://docs.wokwi.com/vscode/project-config) và [PlatformIO với Wokwi](https://docs.wokwi.com/vscode/platformio).

Mở website `http://localhost:1880/smart-home/` bằng tài khoản Smart Home. Editor `http://localhost:1880/` dùng tài khoản quản trị, chỉ cần khi nghiên cứu flow; không cần import hay Deploy để sử dụng và không sửa/Deploy tùy tiện. Mở Editor, đăng nhập và chọn tab flow để xem node và dây nối. Chỉ khi website và thiết bị báo sẵn sàng mới điều khiển; mở website không chứng minh ESP32 đã kết nối.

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
