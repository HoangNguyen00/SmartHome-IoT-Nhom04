#include <Arduino.h>
#include "config.h"
#include "devices.h"
#include "mqtt_client.h"
#include "sensors.h"
#include "diagnostics.h"

bool monitorHeaderNeeded = true;
namespace { unsigned long lastReadTime = 0; unsigned long sampleNumber = 0; }

void setup() {
  Serial.begin(115200);
  Serial.println();
#if SMART_HOME_DEBUG
  Serial.println("SMART HOME IOT - NHOM 04 | DEBUG");
#else
  Serial.println("SMART HOME IOT - NHOM 04 | NORMAL");
#endif
  Serial.println("ESP32 DevKit V1 | DHT22 / LDR / PIR");
  devicesBegin();
  sensorsBegin();
  mqttBegin();
  lastReadTime = millis();
  LOG_NORMAL("SYSTEM", "Sensors and relays initialized");
}

void loop() {
  mqttService();
  const unsigned long now = millis();
  if (now - lastReadTime < READ_INTERVAL) return;
  lastReadTime = now;
  const SensorSample sample = sensorsRead();
  if (monitorHeaderNeeded || sampleNumber % 30 == 0) {
    Serial.println();
    Serial.println("TIME       | TEMP   | HUM    | LDR  | PIR  | LIGHT | AC");
    Serial.println("-----------+--------+--------+------+------+-------+----");
    monitorHeaderNeeded = false;
  }
  ++sampleNumber;
  char time[24], temperature[12], humidity[12];
  formatUptime(time, sizeof(time));
  if (sample.valid) {
    snprintf(temperature, sizeof(temperature), "%.1fC", sample.temperature);
    snprintf(humidity, sizeof(humidity), "%.1f%%", sample.humidity);
  } else {
    snprintf(temperature, sizeof(temperature), "ERR");
    snprintf(humidity, sizeof(humidity), "ERR");
  }
  Serial.printf("%-10s | %6s | %6s | %4d | %-4s | %-5s | %s\r\n",
                time, temperature, humidity, sample.ldr, sample.motion ? "HIGH" : "LOW",
                lightIsOn() ? "ON" : "OFF", acIsOn() ? "ON" : "OFF");
  mqttPublishTelemetry(sample);
}
