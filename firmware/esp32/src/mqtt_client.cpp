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
char sessionId[33] = {};
uint32_t revision = 0;
struct CommandRecord {
  char id[65];
  char device[6];
  char command[4];
  uint32_t revision;
  bool light;
  bool ac;
};
CommandRecord recentCommands[16] = {};
size_t nextCommand = 0;

bool validId(const char* value) {
  if (!value || !*value || strlen(value) > 64) return false;
  for (const char* c = value; *c; ++c)
    if (!((*c >= 'a' && *c <= 'z') || (*c >= 'A' && *c <= 'Z') ||
          (*c >= '0' && *c <= '9') || *c == '-' || *c == '_')) return false;
  return true;
}

bool validString(JsonDocument& doc, const char* key) {
  const char* value = doc[key];
  return value && doc[key].as<JsonString>().size() == strlen(value);
}

void newSession() {
  snprintf(sessionId, sizeof(sessionId), "%08lx%08lx%08lx%08lx",
           (unsigned long)esp_random(), (unsigned long)esp_random(),
           (unsigned long)esp_random(), (unsigned long)esp_random());
  revision = 0;
  memset(recentCommands, 0, sizeof(recentCommands));
  nextCommand = 0;
}

bool publishMessage(const char* topic, const char* payload, bool retained) {
  const bool success = mqtt.publish(topic, payload, retained);
  Serial.printf("[MQTT] Gửi %s: %s | %s\r\n", topic, payload, success ? "THÀNH CÔNG" : "THẤT BẠI");
  return success;
}

void publishStatus(const char* requestId = nullptr) {
  char payload[320];
  if (requestId) {
    snprintf(payload, sizeof(payload), "{\"type\":\"snapshot\",\"requestId\":\"%s\",\"sessionId\":\"%s\",\"revision\":%lu,\"light\":\"%s\",\"ac\":\"%s\"}",
             requestId, sessionId, (unsigned long)revision, lightIsOn() ? "ON" : "OFF", acIsOn() ? "ON" : "OFF");
    publishMessage(TOPIC_STATUS, payload, false);
  } else {
    snprintf(payload, sizeof(payload), "{\"type\":\"snapshot\",\"sessionId\":\"%s\",\"revision\":%lu,\"light\":\"%s\",\"ac\":\"%s\"}",
             sessionId, (unsigned long)revision, lightIsOn() ? "ON" : "OFF", acIsOn() ? "ON" : "OFF");
    if (publishMessage(TOPIC_STATUS, payload, true)) statusPending = false;
  }
}

void publishAck(const char* id, const char* device, const char* command,
                const char* result, uint32_t stateRevision, bool light, bool ac) {
  char ack[384];
  snprintf(ack, sizeof(ack), "{\"type\":\"ack\",\"commandId\":\"%s\",\"sessionId\":\"%s\",\"device\":\"%s\",\"command\":\"%s\",\"result\":\"%s\",\"revision\":%lu,\"light\":\"%s\",\"ac\":\"%s\"}",
           id, sessionId, device, command, result, (unsigned long)stateRevision,
           light ? "ON" : "OFF", ac ? "ON" : "OFF");
  publishMessage(TOPIC_STATUS, ack, false);
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  if (strcmp(topic, TOPIC_COMMAND) != 0) return;
  JsonDocument doc;
  const DeserializationError error = deserializeJson(doc, payload, length);
  if (error) { Serial.printf("[MQTT] JSON không hợp lệ: %s\r\n", error.c_str()); return; }
  const char* type = doc["type"];
  if (type && strcmp(type, "sync") == 0) {
    if (validString(doc, "requestId") && validId(doc["requestId"])) publishStatus(doc["requestId"]);
    return;
  }
  if (!validString(doc, "sessionId") || strcmp(doc["sessionId"], sessionId) != 0) return;
  const char* device = doc["device"];
  const char* command = doc["command"];
  const char* commandId = doc["commandId"];
  if (!validString(doc, "device") || !validString(doc, "command") ||
      !validString(doc, "commandId") || !validId(commandId) ||
      (strcmp(device, "light") != 0 && strcmp(device, "ac") != 0) ||
      (strcmp(command, "ON") != 0 && strcmp(command, "OFF") != 0)) return;
  for (const auto& record : recentCommands) {
    if (strcmp(record.id, commandId) == 0) {
      if (strcmp(record.device, device) == 0 && strcmp(record.command, command) == 0)
        publishAck(commandId, device, command, "applied", record.revision, record.light, record.ac);
      else publishAck(commandId, device, command, "rejected", revision, lightIsOn(), acIsOn());
      return;
    }
  }
  if (!devicesApply(device, command)) { Serial.println("[MQTT] Thiết bị hoặc lệnh không hợp lệ."); return; }
  ++revision;
  CommandRecord& record = recentCommands[nextCommand++ % 16];
  snprintf(record.id, sizeof(record.id), "%s", commandId);
  snprintf(record.device, sizeof(record.device), "%s", device);
  snprintf(record.command, sizeof(record.command), "%s", command);
  record.revision = revision;
  record.light = lightIsOn();
  record.ac = acIsOn();
  publishAck(record.id, record.device, record.command, "applied", record.revision, record.light, record.ac);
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
  if (!mqtt.setBufferSize(768)) Serial.println("[LỖI] Không thể cấp phát bộ đệm MQTT.");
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
      newSession();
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
  char payload[256];
  snprintf(payload, sizeof(payload), "{\"temperature\":%.1f,\"humidity\":%.1f,\"ldr\":%d,\"pir\":\"%s\",\"sessionId\":\"%s\",\"revision\":%lu}",
           sample.temperature, sample.humidity, sample.ldr, sample.motion ? "HIGH" : "LOW",
           sessionId, (unsigned long)revision);
  publishMessage(TOPIC_TELEMETRY, payload, false);
}
