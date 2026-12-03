# Phát triển và kiểm thử

Firmware chính: `firmware/esp32/src/sketch.ino`; flow chính: `node-red/flows.json`. Các bản trong `esp32/`, `backups/` và flow tuần 07 là lịch sử. Không phát triển trực tiếp trên chúng.

```powershell
node --test tests/unit/flow.test.js
pio run -d firmware/esp32
cd node-red
npm ci
npm test
```

Test dùng Node.js built-in test runner và mô phỏng Function node/fake clock; kiểm tra JSON, ID, wiring, contract, rule, mode, pending và watchdog. Test này không chứng minh E2E phần cứng hoặc Wokwi. Kiểm thử Node-RED/MQTT phải dùng runtime và broker cô lập, không gửi command thử nghiệm tới topic công khai.

Node-RED 5.0.8 và FlowFuse Dashboard 1.34.0 được khóa trong `package-lock.json`. `npm start` dùng `settings.js`, flow trong repository và thư mục `.runtime` riêng; không phụ thuộc `~/.node-red`. Dashboard hiện tại chưa được thiết kế lại. Xem `AGENTS.md` về phạm vi, kiểm thử và Git.

PlatformIO đã được build với Espressif 32 8.0.0, Arduino ESP32 3.3.12, DHT 1.4.7, PubSubClient 2.8.0 và ArduinoJson 7.4.3; DHT kéo theo Adafruit Unified Sensor 1.1.15. Platform và thư viện trực tiếp được ghim trong `platformio.ini`; dependency gián tiếp vẫn do PlatformIO giải quyết.
