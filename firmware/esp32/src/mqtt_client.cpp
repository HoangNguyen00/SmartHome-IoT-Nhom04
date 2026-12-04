#include <Arduino.h>
#include <ArduinoJson.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <string.h>
#include "config.h"
#include "devices.h"
#include "mqtt_client.h"
#include "diagnostics.h"

namespace {
WiFiClient wifiClient;
PubSubClient mqtt(wifiClient);
bool statusPending = true;
bool connectAttempted = false;
bool wifiWasConnected = false;
bool mqttWasConnected = false;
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
  LOG_DEBUG("MQTT DEBUG", "Publish %s: %s", topic, payload);
  if (!success) LOG_NORMAL("LỖI", "MQTT không gửi được tới %s", topic);
  return success;
}

void publishStatus(const char* requestId = nullptr) {
  char payload[320];
  if (requestId) {
    snprintf(payload, sizeof(payload), "{\"type\":\"snapshot\",\"requestId\":\"%s\",\"sessionId\":\"%s\",\"revision\":%lu,\"light\":\"%s\",\"ac\":\"%s\"}",
             requestId, sessionId, (unsigned long)revision, lightIsOn() ? "ON" : "OFF", acIsOn() ? "ON" : "OFF");
    const bool sent = publishMessage(TOPIC_STATUS, payload, false);
    LOG_NORMAL("ĐỒNG BỘ", "Gửi snapshot: %s | revision %lu", sent ? "đã gửi" : "thất bại", (unsigned long)revision);
    LOG_DEBUG("MQTT DEBUG", "requestId=%s sessionId=%s", requestId, sessionId);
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
  const bool sent = publishMessage(TOPIC_STATUS, ack, false);
  LOG_NORMAL("ACK", "%s %s: %s | revision %lu", device, command, result, (unsigned long)stateRevision);
  LOG_NORMAL("ACK", "Gửi MQTT: %s", sent ? "đã gửi" : "thất bại");
  LOG_DEBUG("MQTT DEBUG", "commandId=%s sessionId=%s revision=%lu", id, sessionId, (unsigned long)stateRevision);
}

void mqttCallback(char* topic, byte* payload, unsigned int length) {
  if (strcmp(topic, TOPIC_COMMAND) != 0) return;
  LOG_DEBUG("MQTT DEBUG", "Nhận %s: %.*s", topic, (int)length, (const char*)payload);
  JsonDocument doc;
  const DeserializationError error = deserializeJson(doc, payload, length);
  if (error) { LOG_NORMAL("LỖI", "JSON MQTT không hợp lệ: %s", error.c_str()); return; }
  const char* type = doc["type"];
  if (type && strcmp(type, "sync") == 0) {
    if (validString(doc, "requestId") && validId(doc["requestId"])) {
      LOG_NORMAL("ĐỒNG BỘ", "Nhận yêu cầu sync");
      publishStatus(doc["requestId"]);
    } else LOG_NORMAL("LỖI", "Yêu cầu sync không hợp lệ");
    return;
  }
  if (!validString(doc, "sessionId") || strcmp(doc["sessionId"], sessionId) != 0) {
    LOG_NORMAL("LỖI", "Bỏ qua lệnh sai phiên");
    return;
  }
  const char* device = doc["device"];
  const char* command = doc["command"];
  const char* commandId = doc["commandId"];
  if (!validString(doc, "device") || !validString(doc, "command") ||
      !validString(doc, "commandId") || !validId(commandId) ||
      (strcmp(device, "light") != 0 && strcmp(device, "ac") != 0) ||
      (strcmp(command, "ON") != 0 && strcmp(command, "OFF") != 0)) {
    LOG_NORMAL("LỖI", "Lệnh hoặc dữ liệu thiết bị không hợp lệ");
    return;
  }
  LOG_NORMAL("LỆNH", "Nhận %s %s", device, command);
  LOG_DEBUG("MQTT DEBUG", "commandId=%s sessionId=%s revision=%lu", commandId, sessionId, (unsigned long)revision);
  for (const auto& record : recentCommands) {
    if (strcmp(record.id, commandId) == 0) {
      if (strcmp(record.device, device) == 0 && strcmp(record.command, command) == 0)
        publishAck(commandId, device, command, "applied", record.revision, record.light, record.ac);
      else publishAck(commandId, device, command, "rejected", revision, lightIsOn(), acIsOn());
      return;
    }
  }
  if (!devicesApply(device, command)) { LOG_NORMAL("LỖI", "Không thực thi được lệnh thiết bị"); return; }
  ++revision;
  CommandRecord& record = recentCommands[nextCommand++ % 16];
  snprintf(record.id, sizeof(record.id), "%s", commandId);
  snprintf(record.device, sizeof(record.device), "%s", device);
  snprintf(record.command, sizeof(record.command), "%s", command);
  record.revision = revision;
  record.light = lightIsOn();
  record.ac = acIsOn();
  publishAck(record.id, record.device, record.command, "applied", record.revision, record.light, record.ac);
  LOG_NORMAL("THIẾT BỊ", "Đèn %s | Máy lạnh %s", lightIsOn() ? "ON" : "OFF", acIsOn() ? "ON" : "OFF");
  statusPending = true;
}
}

void mqttBegin() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  LOG_NORMAL("WI-FI", "Đang kết nối Wokwi-GUEST");
  WiFi.begin("Wokwi-GUEST", "", 6);
  snprintf(clientId, sizeof(clientId), "nhom04-%012llX-%08lX",
           (unsigned long long)ESP.getEfuseMac(), (unsigned long)esp_random());
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(mqttCallback);
  mqtt.setSocketTimeout(2);
  if (!mqtt.setBufferSize(768)) LOG_NORMAL("LỖI", "Không thể cấp phát bộ đệm MQTT");
  LOG_NORMAL("MQTT", "Broker %s:%u", MQTT_HOST, MQTT_PORT);
}

void mqttService() {
  if (WiFi.status() != WL_CONNECTED) {
    if (wifiWasConnected) LOG_NORMAL("WI-FI", "Mất kết nối; đang phục hồi");
    wifiWasConnected = false;
    if (mqttWasConnected) LOG_NORMAL("MQTT", "Mất kết nối");
    mqttWasConnected = false;
    commandSubscribeSent = false;
    return;
  }
  if (!wifiWasConnected) LOG_NORMAL("WI-FI", "Đã kết nối");
  wifiWasConnected = true;
  if (mqtt.connected()) {
    mqtt.loop();
    const unsigned long now = millis();
    if (!commandSubscribeSent && now - lastSubscribeAttempt >= MQTT_RETRY_INTERVAL) {
      lastSubscribeAttempt = now;
      commandSubscribeSent = mqtt.subscribe(TOPIC_COMMAND);
      LOG_NORMAL("MQTT", "SUBSCRIBE %s: %s", TOPIC_COMMAND, commandSubscribeSent ? "đã gửi" : "thất bại, sẽ thử lại");
      if (commandSubscribeSent) statusPending = true;
    }
  } else {
    if (mqttWasConnected) LOG_NORMAL("MQTT", "Mất kết nối; đang thử lại");
    mqttWasConnected = false;
    commandSubscribeSent = false;
    const unsigned long now = millis();
    if (connectAttempted && now - lastConnectAttempt < MQTT_RETRY_INTERVAL) return;
    connectAttempted = true;
    lastConnectAttempt = now;
    if (mqtt.connect(clientId)) {
      newSession();
      lastSubscribeAttempt = now;
      commandSubscribeSent = mqtt.subscribe(TOPIC_COMMAND);
      mqttWasConnected = true;
      LOG_NORMAL("MQTT", "Đã kết nối");
      LOG_NORMAL("MQTT", "SUBSCRIBE %s: %s", TOPIC_COMMAND, commandSubscribeSent ? "đã gửi" : "thất bại, sẽ thử lại");
      LOG_DEBUG("MQTT DEBUG", "sessionId=%s revision=%lu", sessionId, (unsigned long)revision);
      statusPending = true;
    } else LOG_NORMAL("LỖI", "MQTT kết nối thất bại (mã %d)", mqtt.state());
  }
  if (mqtt.connected() && statusPending) publishStatus();
}

bool mqttIsConnected() { return mqtt.connected(); }

void mqttPublishTelemetry(const SensorSample& sample) {
  if (!mqtt.connected()) { LOG_NORMAL("MQTT", "Bỏ qua telemetry: mất kết nối"); return; }
  if (!sample.valid) { LOG_NORMAL("LỖI", "Bỏ qua telemetry: DHT22 không hợp lệ"); return; }
  char payload[256];
  snprintf(payload, sizeof(payload), "{\"temperature\":%.1f,\"humidity\":%.1f,\"ldr\":%d,\"pir\":\"%s\",\"sessionId\":\"%s\",\"revision\":%lu}",
           sample.temperature, sample.humidity, sample.ldr, sample.motion ? "HIGH" : "LOW",
           sessionId, (unsigned long)revision);
  publishMessage(TOPIC_TELEMETRY, payload, false);
}
