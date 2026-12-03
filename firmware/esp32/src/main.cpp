#include <Arduino.h>
#include "config.h"
#include "devices.h"
#include "mqtt_client.h"
#include "sensors.h"

namespace { unsigned long lastReadTime = 0; unsigned long sampleNumber = 0; }

void setup() {
  Serial.begin(115200);
  devicesBegin();
  sensorsBegin();
  mqttBegin();
  lastReadTime = millis();
  Serial.println("[KHỞI ĐỘNG] Nhà thông minh IoT - Nhóm 04");
}

void loop() {
  mqttService();
  const unsigned long now = millis();
  if (now - lastReadTime < READ_INTERVAL) return;
  lastReadTime = now;
  const SensorSample sample = sensorsRead();
  Serial.printf("[CẢM BIẾN] Mẫu %lu | Nhiệt độ: %.1f °C | Độ ẩm: %.1f %% | LDR: %d | PIR: %s\r\n",
                ++sampleNumber, sample.temperature, sample.humidity, sample.ldr, sample.motion ? "HIGH" : "LOW");
  Serial.printf("[THIẾT BỊ] Đèn: %s | Máy lạnh: %s | MQTT: %s\r\n",
                lightIsOn() ? "BẬT" : "TẮT", acIsOn() ? "BẬT" : "TẮT", mqttIsConnected() ? "KẾT NỐI" : "MẤT KẾT NỐI");
  mqttPublishTelemetry(sample);
}
