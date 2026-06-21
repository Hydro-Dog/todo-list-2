// CRC32 (IEEE 802.3, полином 0xEDB88320) — побитовая реализация.
// Должна давать тот же результат, что src/shared/utils/crc32.ts в приложении:
// устройство сверяет CRC всей полезной нагрузки из пакета START.
#pragma once
#include <Arduino.h>

inline uint32_t crc32_ieee(const uint8_t *data, size_t len) {
  uint32_t crc = 0xFFFFFFFFu;
  for (size_t i = 0; i < len; i++) {
    crc ^= data[i];
    for (int bit = 0; bit < 8; bit++) {
      crc = (crc & 1u) ? (crc >> 1) ^ 0xEDB88320u : (crc >> 1);
    }
  }
  return crc ^ 0xFFFFFFFFu;
}
