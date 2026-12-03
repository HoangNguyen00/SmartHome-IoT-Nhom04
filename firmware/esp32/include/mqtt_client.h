#pragma once
#include "sensors.h"

void mqttBegin();
void mqttService();
bool mqttIsConnected();
void mqttPublishTelemetry(const SensorSample& sample);
