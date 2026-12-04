#pragma once
#include <Arduino.h>

// Có thể bật khi build bằng -DSMART_HOME_DEBUG=1.
#ifndef SMART_HOME_DEBUG
#define SMART_HOME_DEBUG 0
#endif

#define LOG_NORMAL(tag, format, ...) do { \
  Serial.printf("[%10lu ms] [%s] " format "\r\n", millis(), tag, ##__VA_ARGS__); \
} while (0)

#if SMART_HOME_DEBUG
#define LOG_DEBUG(tag, format, ...) LOG_NORMAL(tag, format, ##__VA_ARGS__)
#else
#define LOG_DEBUG(tag, format, ...) do { } while (0)
#endif
