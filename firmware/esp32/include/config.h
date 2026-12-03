#pragma once
#include <Arduino.h>
#include <mqtt_config.h>

#define DHTPIN 4
#define LDRPIN 34
#define PIRPIN 13
#define RELAY_LIGHT 18
#define RELAY_AC 19
constexpr int RELAY_ON_LEVEL = HIGH;
constexpr int RELAY_OFF_LEVEL = LOW;
constexpr unsigned long READ_INTERVAL = 3000;
constexpr unsigned long MQTT_RETRY_INTERVAL = 5000;
