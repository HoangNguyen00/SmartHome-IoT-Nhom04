#pragma once
#include <Arduino.h>
#include <esp_timer.h>
#include <stdarg.h>

// Có thể bật khi build bằng -DSMART_HOME_DEBUG=1.
#ifndef SMART_HOME_DEBUG
#define SMART_HOME_DEBUG 0
#endif

extern bool monitorHeaderNeeded;

inline void formatUptime(char* output, size_t size) {
  const uint64_t seconds = static_cast<uint64_t>(esp_timer_get_time()) / 1000000ULL;
  snprintf(output, size, "%02llu:%02u:%02u", static_cast<unsigned long long>(seconds / 3600),
           static_cast<unsigned>((seconds / 60) % 60), static_cast<unsigned>(seconds % 60));
}

inline void logEvent(const char* tag, const char* format, ...) {
  char time[24];
  formatUptime(time, sizeof(time));
  Serial.printf("[%s] %-5s | ", time, tag);
  va_list args;
  va_start(args, format);
  Serial.vprintf(format, args);
  va_end(args);
  Serial.println();
  monitorHeaderNeeded = true;
}

#define LOG_NORMAL(tag, format, ...) logEvent(tag, format, ##__VA_ARGS__)

#if SMART_HOME_DEBUG
#define LOG_DEBUG(tag, format, ...) LOG_NORMAL(tag, format, ##__VA_ARGS__)
#else
#define LOG_DEBUG(tag, format, ...) do { } while (0)
#endif
