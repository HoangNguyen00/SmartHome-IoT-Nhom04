#include <Arduino.h>
#include <DHT.h>
#include <math.h>
#include "config.h"
#include "sensors.h"

namespace { DHT dht(DHTPIN, DHT22); }

void sensorsBegin() {
  pinMode(LDRPIN, INPUT);
  pinMode(PIRPIN, INPUT);
  dht.begin();
}

SensorSample sensorsRead() {
  SensorSample sample;
  sample.temperature = dht.readTemperature();
  sample.humidity = dht.readHumidity();
  sample.ldr = analogRead(LDRPIN);
  sample.motion = digitalRead(PIRPIN) == HIGH;
  sample.valid = isfinite(sample.temperature) && sample.temperature >= -40 && sample.temperature <= 80 &&
                 isfinite(sample.humidity) && sample.humidity >= 0 && sample.humidity <= 100;
  return sample;
}
