// ESP32 đọc cảm biến, thực hiện lệnh MQTT và gửi trạng thái phản hồi.

// 1. THƯ VIỆN: cung cấp các chức năng có sẵn cho chương trình.
#include <Arduino.h>
#include <DHT.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>

// 2. CHÂN NỐI DÂY: phải khớp với sơ đồ mạch trên Wokwi.
#define DHTPIN 4
#define LDRPIN 34
#define PIRPIN 13
#define RELAY_LIGHT 18
#define RELAY_AC 19

// 3. CÁC THÔNG SỐ CẤU HÌNH.
// Theo giả định hiện tại: HIGH kích relay bật, LOW tắt.
const int RELAY_ON_LEVEL = HIGH;
const int RELAY_OFF_LEVEL = LOW;
// Quy ước hiển thị: ADC > 2000 là tối; ADC <= 2000 là sáng.
const int LDR_THRESHOLD_DARK = 2000;
const unsigned long READ_INTERVAL = 3000;
// Broker là máy chủ nhận và chuyển tiếp message MQTT.
// Đây là broker thử nghiệm công khai; các thành viên cần dùng cùng broker.
const char* MQTT_HOST = "broker.hivemq.com";
// Topic là tên kênh. Telemetry gửi cảm biến; status gửi trạng thái thiết bị.
// Giữ đúng tên topic do thành viên số 1 đã thiết kế.
const char* TOPIC_TELEMETRY = "iot/nhom04/telemetry";
const char* TOPIC_STATUS = "iot/nhom04/status";
const char* TOPIC_COMMAND = "iot/nhom04/command";

// 4. KHỞI TẠO ĐỐI TƯỢNG VÀ BIẾN LƯU TRẠNG THÁI.
DHT dht(DHTPIN, DHT22);
WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
// bool chỉ có true/false. true = bật, false = tắt thiết bị.
// Các biến toàn cục giữ lại giá trị giữa các lần loop(), cần cho máy lạnh.
bool lightState = false, acState = false;
// Khi nhận command MQTT, thiết bị tương ứng chuyển sang điều khiển thủ công.
// statusPending: có trạng thái cần gửi lên MQTT nhưng chưa gửi thành công.
// connectAttempted: đã thử kết nối MQTT ít nhất một lần hay chưa.
bool statusPending = true, connectAttempted = false;
// PubSubClient chỉ xác nhận đã ghi gói SUBSCRIBE, không cung cấp kết quả SUBACK.
bool commandSubscribeSent = false;
unsigned long lastSubscribeAttempt = 0;
// Lưu thời điểm đọc cảm biến và thử kết nối gần nhất, đơn vị mili giây.
unsigned long lastReadTime = 0, lastConnectAttempt = 0;
unsigned long sampleNumber = 0;
char clientId[64];
// 5. ĐIỀU KHIỂN RELAY: chuyển trạng thái phần mềm thành tín hiệu GPIO.
// Cú pháp điều_kiện ? A : B nghĩa là: đúng chọn A, sai chọn B.
void updateOutputs() {
  digitalWrite(RELAY_LIGHT, lightState ? RELAY_ON_LEVEL : RELAY_OFF_LEVEL);
  digitalWrite(RELAY_AC, acState ? RELAY_ON_LEVEL : RELAY_OFF_LEVEL);
}

// 6. GỬI MESSAGE MQTT VÀ IN LOG.
// topic: tên kênh; payload: nội dung JSON; retained: broker giữ bản cuối hay không.
// bool trả về cho hàm gọi biết thư viện báo gửi thành công hay thất bại.
// Thành công ở đây chưa xác nhận bên nhận: cần đối chiếu MQTT Web Client.
bool publishMessage(const char* topic, const char* payload, bool retained) {
  bool success = mqtt.publish(topic, payload, retained);
  Serial.println();
  Serial.println("[GỬI DỮ LIỆU MQTT]");
  Serial.printf("Topic    : %s\r\n", topic);
  Serial.printf("Nội dung : %s\r\n", payload);
  Serial.printf("Kết quả  : %s\r\n", success ? "THÀNH CÔNG" : "THẤT BẠI");
  return success;
}

// 7. ĐÓNG GÓI VÀ GỬI TRẠNG THÁI ĐÈN/MÁY LẠNH.
// snprintf ghi nội dung vào mảng ký tự, có giới hạn kích thước để tránh tràn.
// JSON giữ ON/OFF tiếng Anh theo thiết kế nhóm; log hiển thị tiếng Việt.
void publishStatus() {
  char payload[64];
  snprintf(payload, sizeof(payload), "{\"light\":\"%s\",\"ac\":\"%s\"}",
           lightState ? "ON" : "OFF", acState ? "ON" : "OFF");
  if (publishMessage(TOPIC_STATUS, payload, true)) statusPending = false;
}

// 8. NHẬN COMMAND TỪ MQTT.
// Hàm này tự chạy khi có message gửi tới topic mà ESP32 đã subscribe.
void mqttCallback(char* topic, byte* payload, unsigned int length) {
  Serial.println();
  Serial.println("[NHẬN LỆNH MQTT]");
  Serial.printf("Topic      : %s\r\n", topic);
  // Chỉ xử lý topic command của nhóm.
  if (strcmp(topic, TOPIC_COMMAND) != 0) {
    Serial.println("Lỗi        : Topic không phải topic nhận lệnh.");
    return;
  }
  // Đọc payload JSON.
  JsonDocument doc;
  DeserializationError error =
    deserializeJson(doc, payload, length);
  if (error) {
    Serial.print("Lỗi        : JSON không hợp lệ - ");
    Serial.println(error.c_str());
    return;
  }
  const char* device = doc["device"];
  const char* command = doc["command"];
  // Kiểm tra payload có đủ dữ liệu hay không.
  if (device == nullptr || command == nullptr) {
    Serial.println(
      "Lỗi        : Thiếu trường device hoặc command."
    );
    return;
  }
  Serial.printf("Thiết bị   : %s\r\n", device);
  Serial.printf("Lệnh       : %s\r\n", command);
  // Kiểm tra đúng các giá trị đã thống nhất trong nhóm.
  bool validDevice =
    strcmp(device, "light") == 0 ||
    strcmp(device, "ac") == 0;
  bool validCommand =
    strcmp(command, "ON") == 0 ||
    strcmp(command, "OFF") == 0;
  if (!validDevice) {
    Serial.println(
      "Lỗi        : Thiết bị không hợp lệ."
    );
    return;
  }
  if (!validCommand) {
    Serial.println(
      "Lỗi        : Lệnh không hợp lệ."
    );
    return;
  }
  // Thực hiện điều khiển thiết bị theo command nhận được.
  if (strcmp(device, "light") == 0) {
    if (strcmp(command, "ON") == 0) {
      lightState = true;
    } else {
      lightState = false;
    }

    Serial.printf(
      "Điều khiển : Đèn %s\r\n",
      lightState ? "BẬT" : "TẮT"
    );
  }

  else if (strcmp(device, "ac") == 0) {
    if (strcmp(command, "ON") == 0) {
      acState = true;
    } else {
      acState = false;
    }

    Serial.printf(
      "Điều khiển : Máy lạnh %s\r\n",
      acState ? "BẬT" : "TẮT"
    );
  }

  // Cập nhật relay sau khi nhận command.
  updateOutputs();

  // Báo có thay đổi trạng thái để publish lên topic status.
  statusPending = true;
  Serial.println(
    "Kết quả    : Đã nhận lệnh hợp lệ."
  );
}

// 9. DUY TRÌ KẾT NỐI MQTT, được gọi trong mỗi lượt loop().
// return kết thúc lần gọi hàm hiện tại, không dừng cả chương trình.
void serviceMqtt() {
  if (WiFi.status() != WL_CONNECTED) {
    commandSubscribeSent = false;
    return;
  }
  if (mqtt.connected()) {
    mqtt.loop();
    unsigned long now = millis();
    if (!commandSubscribeSent && now - lastSubscribeAttempt >= 5000) {
      lastSubscribeAttempt = now;
      commandSubscribeSent = mqtt.subscribe(TOPIC_COMMAND);
      Serial.printf("Đăng ký command: %s\r\n", commandSubscribeSent ? "ĐÃ GỬI SUBSCRIBE" : "GỬI THẤT BẠI, sẽ thử lại");
      if (commandSubscribeSent) statusPending = true;
    }
    return;
  }
  commandSubscribeSent = false;
  unsigned long now = millis();
  if (connectAttempted && now - lastConnectAttempt < 5000) return;
  connectAttempted = true;
  lastConnectAttempt = now;
  Serial.println();
  Serial.println("[KẾT NỐI MQTT]");
  Serial.printf("Broker     : %s:1883\r\n", MQTT_HOST);
  Serial.println("Trạng thái : Đang kết nối...");
  // Đăng ký phiên kết nối với broker bằng tên clientId của ESP32.
  if (mqtt.connect(clientId)) {
    Serial.println("Wi-Fi      : ĐÃ KẾT NỐI");
    Serial.println("MQTT       : ĐÃ KẾT NỐI");
    // Sau mỗi lần kết nối hoặc reconnect,
    // ESP32 phải đăng ký lại topic command.
    lastSubscribeAttempt = now;
    commandSubscribeSent = mqtt.subscribe(TOPIC_COMMAND);
    if (commandSubscribeSent) {
      Serial.printf(
        "Đăng ký    : ĐÃ GỬI SUBSCRIBE - %s\r\n",
        TOPIC_COMMAND
      );
    } else {
      Serial.printf(
        "Đăng ký    : GỬI THẤT BẠI, SẼ THỬ LẠI - %s\r\n",
        TOPIC_COMMAND
      );
    }
    statusPending = true;
  } else {
    Serial.printf("MQTT       : THẤT BẠI (mã %d)\r\n", mqtt.state());
    Serial.println("Thử lại    : Sau 5 giây");
  }
}

// 10. SETUP: chạy đúng một lần khi bật hoặc reset ESP32.
void setup() {
  Serial.begin(115200);
  pinMode(LDRPIN, INPUT);
  pinMode(PIRPIN, INPUT);
  digitalWrite(RELAY_LIGHT, RELAY_OFF_LEVEL);
  digitalWrite(RELAY_AC, RELAY_OFF_LEVEL);
  pinMode(RELAY_LIGHT, OUTPUT);
  pinMode(RELAY_AC, OUTPUT);
  updateOutputs();
  dht.begin();
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin("Wokwi-GUEST", "", 6);
  snprintf(clientId, sizeof(clientId), "nhom04-%012llX-%08lX",
           (unsigned long long)ESP.getEfuseMac(), (unsigned long)esp_random());
  mqtt.setServer(MQTT_HOST, 1883);
  // Khi có message MQTT gửi về,
  // PubSubClient sẽ gọi mqttCallback().
  mqtt.setCallback(mqttCallback);
  mqtt.setSocketTimeout(2);
  if (!mqtt.setBufferSize(512)) Serial.println("[LỖI] Không thể cấp phát bộ đệm MQTT.");
  lastReadTime = millis();
  Serial.println();
  Serial.println("==================================================");
  Serial.println(" NHÀ THÔNG MINH IOT - NHÓM 04");
  Serial.println("==================================================");
  Serial.println("[KHỞI ĐỘNG HỆ THỐNG]");
  Serial.println("Cảm biến : DHT22, LDR, PIR");
  Serial.println("Thiết bị : Đèn, máy lạnh");
  Serial.println("Chu kỳ   : 3 giây");
  Serial.println("Wi-Fi    : Đang kết nối Wokwi-GUEST...");
}

// 11. LOOP: lặp lại liên tục sau setup().
// Mỗi lượt chăm sóc MQTT; mỗi 3 giây mới đọc cảm biến và gửi telemetry.
void loop() {
  serviceMqtt();
  if (mqtt.connected() && statusPending) publishStatus();
  unsigned long now = millis();
  if (now - lastReadTime < READ_INTERVAL) return;
  lastReadTime = now;
  // A. ĐỌC CẢM BIẾN: float chứa số thập phân, int chứa số nguyên.
  float temperature = dht.readTemperature();
  float humidity = dht.readHumidity();
  int ldrValue = analogRead(LDRPIN);
  bool hasPerson = digitalRead(PIRPIN) == HIGH;
  // Node-RED xu ly toan bo logic AUTO.
  // ESP32 chi doc cam bien, nhan MQTT Command,
  // dieu khien relay va gui MQTT Status.
  Serial.println();
  Serial.println("==================================================");
  Serial.printf("LẦN ĐỌC %lu | Thời gian chạy: %.1f giây\r\n", ++sampleNumber, now / 1000.0);
  Serial.println("--------------------------------------------------");
  // D. HIỂN THỊ: Serial chỉ in lên màn hình Wokwi, không gửi lên MQTT.
  Serial.println("[DỮ LIỆU CẢM BIẾN]");
  if (isnan(temperature)) Serial.println("Nhiệt độ DHT22 : LỖI ĐỌC");
  else Serial.printf("Nhiệt độ DHT22 : %.1f °C\r\n", temperature);
  if (isnan(humidity)) Serial.println("Độ ẩm DHT22    : LỖI ĐỌC");
  else Serial.printf("Độ ẩm DHT22    : %.1f %%\r\n", humidity);
  Serial.printf("Ánh sáng LDR   : %d (%s)\r\n", ldrValue,
                ldrValue > LDR_THRESHOLD_DARK ? "TỐI" : "SÁNG");
  Serial.printf("Chuyển động PIR: %s\r\n", hasPerson
                ? "CÓ CHUYỂN ĐỘNG (HIGH)" : "KHÔNG CÓ CHUYỂN ĐỘNG (LOW)");
  Serial.println();
  Serial.println("[TRẠNG THÁI THIẾT BỊ]");
  Serial.printf("Đèn      : %s\r\n", lightState ? "BẬT" : "TẮT");
  Serial.printf("Máy lạnh : %s\r\n", acState ? "BẬT" : "TẮT");
  Serial.printf("MQTT     : %s\r\n", mqtt.connected() ? "ĐÃ KẾT NỐI" : "MẤT KẾT NỐI");
  // E. PUBLISH: đóng gói số đo thành JSON rồi gửi lên broker.
  if (!mqtt.connected()) {
    Serial.println("[MQTT] Bỏ qua telemetry vì mất kết nối.");
  } else {
    if (isfinite(temperature) && temperature >= -40 && temperature <= 80 &&
        isfinite(humidity) && humidity >= 0 && humidity <= 100) {
      char payload[160];
      snprintf(payload, sizeof(payload),
               "{\"temperature\":%.1f,\"humidity\":%.1f,\"ldr\":%d,\"pir\":\"%s\"}",
               temperature, humidity, ldrValue, hasPerson ? "HIGH" : "LOW");
      publishMessage(TOPIC_TELEMETRY, payload, false);
    } else Serial.println("[MQTT] Bỏ qua telemetry vì DHT22 đọc lỗi.");
    if (statusPending) publishStatus();
  }
  Serial.println("==================================================");
}
