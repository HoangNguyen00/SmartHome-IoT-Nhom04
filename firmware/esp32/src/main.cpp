#include <Arduino.h>
#include "config.h"
#include "devices.h"
#include "mqtt_client.h"
#include "sensors.h"
#include "diagnostics.h"

namespace { unsigned long lastReadTime = 0; unsigned long sampleNumber = 0; }

void setup() {
  Serial.begin(115200);
  LOG_NORMAL("KHỞI ĐỘNG", "Nhà thông minh IoT - Nhóm 04");
  devicesBegin();
  sensorsBegin();
  mqttBegin();
  lastReadTime = millis();
  LOG_NORMAL("KHỞI ĐỘNG", "Cảm biến và relay đã khởi tạo");
}

void loop() {
  mqttService();
  const unsigned long now = millis();
  if (now - lastReadTime < READ_INTERVAL) return;
  lastReadTime = now;
  const SensorSample sample = sensorsRead();
  LOG_NORMAL("CẢM BIẾN", "Mẫu %lu | %.1f °C | Độ ẩm %.1f %%",
                ++sampleNumber, sample.temperature, sample.humidity);
  LOG_NORMAL("CẢM BIẾN", "LDR ADC %d | PIR %s", sample.ldr, sample.motion ? "HIGH" : "LOW");
  LOG_NORMAL("THIẾT BỊ", "Đèn %s | Máy lạnh %s", lightIsOn() ? "ON" : "OFF", acIsOn() ? "ON" : "OFF");
  mqttPublishTelemetry(sample);
}
