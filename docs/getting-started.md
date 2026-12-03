# Cài đặt và chạy

Môi trường đã kiểm tra: Windows PowerShell 5.1, Node.js 22.22.3, npm 10.9.8, PlatformIO Core 6.2.0. VS Code có PlatformIO IDE 3.3.4 và Wokwi Simulator 4.1.0. Cài các công cụ tương ứng nếu chưa có; lần đầu có thể cần mạng để tải package.

Tại thư mục gốc repository:

```powershell
pio run -d firmware/esp32
node --test tests/unit/flow.test.js
cd node-red
npm ci
npm start
```

Nếu PowerShell không tìm thấy `pio`, mở terminal PlatformIO trong VS Code hoặc đưa PlatformIO Core vào PATH. Mở `http://localhost:1880/dashboard/smart-home`; editor ở cổng 1880. Dừng runtime bằng Ctrl+C. Không khởi chạy song song nhiều instance với cùng broker/topic khi có thiết bị đang hoạt động.

Để mô phỏng, mở thư mục `firmware/esp32` trong VS Code, build rồi chạy **Wokwi: Start Simulator**. Wokwi Web dùng `src/sketch.ino`, `diagram.json` và `libraries.txt` trong cùng project. Kết nối mạng và khả năng chạy mô phỏng phụ thuộc môi trường Wokwi hiện có.
