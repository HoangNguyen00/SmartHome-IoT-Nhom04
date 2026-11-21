// CODE TUẦN 4: ESP32 đọc cảm biến, tự điều khiển và gửi dữ liệu lên MQTT.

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
// Theo quy ước tuần 3: ADC > 2000 là tối; ADC <= 2000 là sáng.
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
bool lightManualControl = false;
bool acManualControl = false;
// statusPending: có trạng thái cần gửi lên MQTT nhưng chưa gửi thành công.
// connectAttempted: đã thử kết nối MQTT ít nhất một lần hay chưa.
bool statusPending = true, connectAttempted = false;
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
  Serial.println("  [GỬI DỮ LIỆU MQTT]");
  Serial.printf("  Kênh gửi (topic): %s\n", topic);
  Serial.printf("  Nội dung JSON  : %s\n", payload);
  Serial.printf("  Kết quả        : %s\n", success
                ? "Thư viện báo gửi thành công"
                : "Gửi thất bại");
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
  Serial.println("  [NHẬN COMMAND MQTT]");
  Serial.printf("  Topic           : %s\n", topic);
  // Chỉ xử lý topic command của nhóm.
  if (strcmp(topic, TOPIC_COMMAND) != 0) {
    Serial.println("  Kết quả         : Topic không thuộc command.");
    return;
  }
  // Đọc payload JSON.
  JsonDocument doc;
  DeserializationError error =
    deserializeJson(doc, payload, length);
  if (error) {
    Serial.print("  Kết quả         : JSON không hợp lệ - ");
    Serial.println(error.c_str());
    return;
  }
  const char* device = doc["device"];
  const char* command = doc["command"];
  // Kiểm tra payload có đủ dữ liệu hay không.
  if (device == nullptr || command == nullptr) {
    Serial.println(
      "  Kết quả         : Thiếu device hoặc command."
    );
    return;
  }
  Serial.printf("  Thiết bị        : %s\n", device);
  Serial.printf("  Lệnh            : %s\n", command);
  // Kiểm tra đúng các giá trị đã thống nhất trong nhóm.
  bool validDevice =
    strcmp(device, "light") == 0 ||
    strcmp(device, "ac") == 0;
  bool validCommand =
    strcmp(command, "ON") == 0 ||
    strcmp(command, "OFF") == 0;
  if (!validDevice) {
    Serial.println(
      "  Kết quả         : device không hợp lệ."
    );
    return;
  }
  if (!validCommand) {
    Serial.println(
      "  Kết quả         : command không hợp lệ."
    );
    return;
  }
  // Thực hiện điều khiển thiết bị theo command nhận được.
  if (strcmp(device, "light") == 0) {
    lightManualControl = true;

    if (strcmp(command, "ON") == 0) {
      lightState = true;
    } else {
      lightState = false;
    }

    Serial.printf(
      "  Điều khiển      : Đèn %s\n",
      lightState ? "BẬT" : "TẮT"
    );
  }

  else if (strcmp(device, "ac") == 0) {
    acManualControl = true;

    if (strcmp(command, "ON") == 0) {
      acState = true;
    } else {
      acState = false;
    }

    Serial.printf(
      "  Điều khiển      : Máy lạnh %s\n",
      acState ? "BẬT" : "TẮT"
    );
  }

  // Cập nhật relay sau khi nhận command.
  updateOutputs();

  // Báo có thay đổi trạng thái để publish lên topic status.
  statusPending = true;
  Serial.println(
    "  Kết quả         : ESP32 đã nhận command hợp lệ."
  );
}

// 9. DUY TRÌ KẾT NỐI MQTT, được gọi trong mỗi lượt loop().
// return kết thúc lần gọi hàm hiện tại, không dừng cả chương trình.
void serviceMqtt() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (mqtt.connected()) {
    mqtt.loop();
    return;
  }
  unsigned long now = millis();
  if (connectAttempted && now - lastConnectAttempt < 5000) return;
  connectAttempted = true;
  lastConnectAttempt = now;
  Serial.printf("\n[KẾT NỐI] Đang kết nối MQTT: %s:1883...\n", MQTT_HOST);
  // Đăng ký phiên kết nối với broker bằng tên clientId của ESP32.
  if (mqtt.connect(clientId)) {
    Serial.println("[KẾT NỐI] Wi-Fi đã kết nối.");
    Serial.println("[KẾT NỐI] MQTT đã kết nối thành công!");
    // Sau mỗi lần kết nối hoặc reconnect,
    // ESP32 phải đăng ký lại topic command.
    if (mqtt.subscribe(TOPIC_COMMAND)) {
      Serial.printf(
        "[SUBSCRIBE] Đã đăng ký topic: %s\n",
        TOPIC_COMMAND
      );
    } else {
      Serial.printf(
        "[SUBSCRIBE] Đăng ký topic thất bại: %s\n",
        TOPIC_COMMAND
      );
    }
    statusPending = true;
  } else {
    Serial.printf("[KẾT NỐI] MQTT thất bại (mã %d). Thử lại sau 5 giây.\n", mqtt.state());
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
  if (!mqtt.setBufferSize(512)) Serial.println("[LỖI] Không cấp được bộ đệm MQTT.");
  lastReadTime = millis();
  Serial.println("\n==================================================");
  Serial.println("       NHÀ THÔNG MINH - NHÓM 04 - TUẦN 4");
  Serial.println("==================================================");
  Serial.println("[KHỞI ĐỘNG] Đọc cảm biến và gửi dữ liệu mỗi 3 giây.");
  Serial.println("[KẾT NỐI] Đang kết nối Wi-Fi Wokwi-GUEST...");
  Serial.println("[LƯU Ý] Kiểm tra MQTT client để xác nhận đã nhận JSON.");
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
  // B. LƯU TRẠNG THÁI CŨ để biết đầu ra có thay đổi sau xử lý hay không.
  //bool previousLight = lightState, previousAc = acState;
  // C. LOGIC TUẦN 3: && nghĩa là cả hai điều kiện đều đúng.
  //if (!lightManualControl) {
  //  lightState = hasPerson && ldrValue > LDR_THRESHOLD_DARK;
  //}
  //if (!acManualControl) {
  //  if (!hasPerson || isnan(temperature)) acState = false;
  //  else if (temperature > 30.0) acState = true;
  //  else if (temperature <= 26.0) acState = false;
  //}
  //updateOutputs();
  //if (previousLight != lightState || previousAc != acState) statusPending = true;
  // TUAN 7: Node-RED xu ly logic AUTO.
  // ESP32 chi doc cam bien, nhan MQTT Command,
  // dieu khien relay va gui MQTT Status.
  Serial.println("\n==================================================");
  Serial.printf("  LẦN ĐỌC %lu | Thời gian chạy: %.1f giây\n", ++sampleNumber, now / 1000.0);
  Serial.println("--------------------------------------------------");
  // D. HIỂN THỊ: Serial chỉ in lên màn hình Wokwi, không gửi lên MQTT.
  Serial.println("  [DỮ LIỆU CẢM BIẾN]");
  if (isnan(temperature)) Serial.println("  Nhiệt độ       : Lỗi đọc DHT22");
  else Serial.printf("  Nhiệt độ       : %.1f °C\n", temperature);
  if (isnan(humidity)) Serial.println("  Độ ẩm          : Lỗi đọc DHT22");
  else Serial.printf("  Độ ẩm          : %.1f %%\n", humidity);
  Serial.printf("  Ánh sáng (ADC) : %d - %s\n", ldrValue,
                ldrValue > LDR_THRESHOLD_DARK ? "TỐI" : "SÁNG");
  Serial.printf("  Chuyển động    : %s\n", hasPerson
                ? "CÓ CHUYỂN ĐỘNG (HIGH)" : "KHÔNG CÓ CHUYỂN ĐỘNG (LOW)");
  Serial.println();
  Serial.println("  [TRẠNG THÁI ĐIỀU KHIỂN]");
  Serial.printf("  Đèn            : %s\n", lightState ? "BẬT" : "TẮT");
  Serial.printf("  Máy lạnh       : %s\n", acState ? "BẬT" : "TẮT");
  Serial.printf("  Kết nối MQTT   : %s\n", mqtt.connected() ? "ĐÃ KẾT NỐI" : "CHƯA KẾT NỐI");
  // E. PUBLISH: đóng gói số đo thành JSON rồi gửi lên broker.
  if (!mqtt.connected()) {
    Serial.println("  [MQTT] Chưa gửi dữ liệu vì mất kết nối.");
  } else {
    if (!isnan(temperature) && !isnan(humidity)) {
      char payload[160];
      snprintf(payload, sizeof(payload),
               "{\"temperature\":%.1f,\"humidity\":%.1f,\"ldr\":%d,\"pir\":\"%s\"}",
               temperature, humidity, ldrValue, hasPerson ? "HIGH" : "LOW");
      publishMessage(TOPIC_TELEMETRY, payload, false);
    } else Serial.println("  [MQTT] Bỏ qua dữ liệu cảm biến vì DHT22 đọc lỗi.");
    if (statusPending) publishStatus();
  }
  Serial.println("==================================================");
}
