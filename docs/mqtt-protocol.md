# Giao thức MQTT

Broker `broker.hivemq.com`, cổng `1883`, MQTT không TLS. Các topic và payload hiện hành:

| Topic | Publisher → Subscriber | Payload ví dụ |
| --- | --- | --- |
| `iot/nhom04/telemetry` | ESP32 → Node-RED | `{"temperature":31.0,"humidity":40.0,"ldr":2771,"pir":"HIGH"}` |
| `iot/nhom04/command` | Node-RED → ESP32 | `{"device":"light","command":"ON"}` |
| `iot/nhom04/status` | ESP32 → Node-RED | `{"light":"ON","ac":"OFF"}` |

`device` là `light` hoặc `ac`; command và status dùng `ON`/`OFF`, PIR dùng `HIGH`/`LOW`. ESP32 dùng PubSubClient QoS 0; telemetry không retain, status retain. Node-RED subscribe telemetry/status QoS 0 và publish command QoS 0, không retain. Retained status không được coi là ACK mới cho lệnh đang chờ. Broker là công khai, không gửi bí mật; dùng broker cô lập khi kiểm thử.
