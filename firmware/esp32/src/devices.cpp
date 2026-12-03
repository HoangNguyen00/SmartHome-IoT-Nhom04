#include <Arduino.h>
#include <string.h>
#include "config.h"
#include "devices.h"

namespace {
bool lightState = false;
bool acState = false;
void updateOutputs() {
  digitalWrite(RELAY_LIGHT, lightState ? RELAY_ON_LEVEL : RELAY_OFF_LEVEL);
  digitalWrite(RELAY_AC, acState ? RELAY_ON_LEVEL : RELAY_OFF_LEVEL);
}
}

void devicesBegin() {
  digitalWrite(RELAY_LIGHT, RELAY_OFF_LEVEL);
  digitalWrite(RELAY_AC, RELAY_OFF_LEVEL);
  pinMode(RELAY_LIGHT, OUTPUT);
  pinMode(RELAY_AC, OUTPUT);
  updateOutputs();
}

bool devicesApply(const char* device, const char* command) {
  if (!device || !command || (strcmp(command, "ON") != 0 && strcmp(command, "OFF") != 0)) return false;
  const bool on = strcmp(command, "ON") == 0;
  if (strcmp(device, "light") == 0) lightState = on;
  else if (strcmp(device, "ac") == 0) acState = on;
  else return false;
  updateOutputs();
  return true;
}

bool lightIsOn() { return lightState; }
bool acIsOn() { return acState; }
