# Phần cứng và mô phỏng

Board Wokwi `wokwi-esp32-devkit-v1` dùng project PlatformIO `esp32dev` và framework Arduino. Sơ đồ là `firmware/esp32/diagram.json`.

| Linh kiện | GPIO |
| --- | --- |
| DHT22 | 4 |
| LDR (AO) | 34 |
| PIR (OUT) | 13 |
| Relay đèn | 18 |
| Relay máy lạnh | 19 |

Hai LED biểu thị tải qua relay trong sơ đồ mô phỏng. Cảm biến được đọc theo chu kỳ 3 giây. Xem `wokwi.toml` cùng thư mục để biết vị trí artifact; build trước khi chạy Wokwi VS Code.

Firmware khởi tạo relay ở mức OFF, mức ON hiện hành là HIGH. `sensors.cpp` đọc và kiểm tra mẫu, `devices.cpp` quản lý hai relay; `mqtt_client.cpp` trao đổi MQTT và `main.cpp` điều phối.
