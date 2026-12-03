#pragma once

struct SensorSample {
  float temperature;
  float humidity;
  int ldr;
  bool motion;
  bool valid;
};

void sensorsBegin();
SensorSample sensorsRead();
