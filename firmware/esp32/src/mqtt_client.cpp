#include <Arduino.h>
#include <ArduinoJson.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <string.h>
#include "config.h"
#include "devices.h"
#include "mqtt_client.h"

namespace {
WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
bool statusPending = true;
bool connectAttempted = false;
bool commandSubscribeSent = false;
unsigned long lastSubscribeAttempt = 0;
unsigned long lastConnectAttempt = 0;
char clientId[64];

bool publishMessage(const char* topic, const char* payload, bool retained) {
  const bool success = mqtt.publish(topic, payload, retained);
  Serial.printf("[MQTT] Gửi %s: %s | %s\r\n", topic, payload, success ? "THÀNH CÔNG" : "THẤT BẠI");
  return success;
}

void publishStatus() {
  char payload[80];
  snprintf(payload, sizeof(payload), "{\"type\":\"snapshot\",\"light\":\"%s\",\"ac\":\"%s\"}",
           lightIsOn() ? "ON" : "OFF", acIsOn() ? "ON" : "OFF");
  if (publishMessage(TOPIC_STATUS, payload, true)) statusPending = false;
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  if (strcmp(topic, TOPIC_COMMAND) != 0) return;
  JsonDocument doc;
  const DeserializationError error = deserializeJson(doc, payload, length);
  if (error) { Serial.printf("[MQTT] JSON không hợp lệ: %s\r\n", error.c_str()); return; }
  const char* device = doc["device"];
  const char* command = doc["command"];
  const char* commandId = doc["commandId"];
  if (!device || !command || !commandId ||
      doc["device"].as<JsonString>().size() != strlen(device) ||
      doc["command"].as<JsonString>().size() != strlen(command) ||
      doc["commandId"].as<JsonString>().size() != strlen(commandId) ||
      strlen(commandId) == 0 || strlen(commandId) > 64) {
    Serial.println("[MQTT] Command ID không hợp lệ."); return;
  }
  for (const char* c = commandId; *c; ++c) {
    if (!((*c >= 'a' && *c <= 'z') || (*c >= 'A' && *c <= 'Z') ||
          (*c >= '0' && *c <= '9') || *c == '-' || *c == '_')) {
      Serial.println("[MQTT] Command ID không hợp lệ."); return;
    }
  }
  if (!devicesApply(device, command)) { Serial.println("[MQTT] Thiết bị hoặc lệnh không hợp lệ."); return; }
  char ack[256];
  snprintf(ack, sizeof(ack), "{\"type\":\"ack\",\"commandId\":\"%s\",\"device\":\"%s\",\"command\":\"%s\",\"result\":\"applied\",\"light\":\"%s\",\"ac\":\"%s\"}",
           commandId, device, command, lightIsOn() ? "ON" : "OFF", acIsOn() ? "ON" : "OFF");
  publishMessage(TOPIC_STATUS, ack, false);
  Serial.printf("[MQTT] Lệnh: %s %s\r\n", device, command);
  statusPending = true;
}
}

void mqttBegin() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  Serial.println("[Wi-Fi] Đang kết nối Wokwi-GUEST...");
  WiFi.begin("Wokwi-GUEST", "", 6);
  snprintf(clientId, sizeof(clientId), "nhom04-%012llX-%08lX",
           (unsigned long long)ESP.getEfuseMac(), (unsigned long)esp_random());
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(mqttCallback);
  mqtt.setSocketTimeout(2);
  if (!mqtt.setBufferSize(512)) Serial.println("[LỖI] Không thể cấp phát bộ đệm MQTT.");
  Serial.printf("[MQTT] Broker: %s:%u\r\n", MQTT_HOST, MQTT_PORT);
}

void mqttService() {
  if (WiFi.status() != WL_CONNECTED) { commandSubscribeSent = false; return; }
  if (mqtt.connected()) {
    mqtt.loop();
    const unsigned long now = millis();
    if (!commandSubscribeSent && now - lastSubscribeAttempt >= MQTT_RETRY_INTERVAL) {
      lastSubscribeAttempt = now;
      commandSubscribeSent = mqtt.subscribe(TOPIC_COMMAND);
      Serial.printf("[MQTT] SUBSCRIBE: %s\r\n", commandSubscribeSent ? "ĐÃ GỬI" : "THẤT BẠI, sẽ thử lại");
      if (commandSubscribeSent) statusPending = true;
    }
  } else {
    commandSubscribeSent = false;
    const unsigned long now = millis();
    if (connectAttempted && now - lastConnectAttempt < MQTT_RETRY_INTERVAL) return;
    connectAttempted = true;
    lastConnectAttempt = now;
    if (mqtt.connect(clientId)) {
      lastSubscribeAttempt = now;
      commandSubscribeSent = mqtt.subscribe(TOPIC_COMMAND);
      Serial.printf("[MQTT] Đã kết nối; SUBSCRIBE: %s\r\n", commandSubscribeSent ? "ĐÃ GỬI" : "THẤT BẠI, sẽ thử lại");
      statusPending = true;
    } else Serial.printf("[MQTT] Kết nối thất bại (mã %d)\r\n", mqtt.state());
  }
  if (mqtt.connected() && statusPending) publishStatus();
}

bool mqttIsConnected() { return mqtt.connected(); }

void mqttPublishTelemetry(const SensorSample& sample) {
  if (!mqtt.connected()) { Serial.println("[MQTT] Bỏ qua telemetry vì mất kết nối."); return; }
  if (!sample.valid) { Serial.println("[MQTT] Bỏ qua telemetry vì DHT22 không hợp lệ."); return; }
  char payload[160];
  snprintf(payload, sizeof(payload), "{\"temperature\":%.1f,\"humidity\":%.1f,\"ldr\":%d,\"pir\":\"%s\"}",
           sample.temperature, sample.humidity, sample.ldr, sample.motion ? "HIGH" : "LOW");
  publishMessage(TOPIC_TELEMETRY, payload, false);
}
