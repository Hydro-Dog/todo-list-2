// Слой дисплея: инициализация круглого ST7701 480x480 (через PCA9554) и
// вывод полученного JPEG на экран. Декодирование — библиотекой JPEGDEC.
//
// ВНИМАНИЕ: это самая «железо-зависимая» часть прошивки. BLE/протокол/JPEG
// отлажены логически, а параметры дисплея (init-таблица ST7701, тайминги RGB,
// порядок цветовых пинов) могут потребовать подстройки на конкретной плате —
// см. README, раздел «Если экран чёрный/искажён».
#pragma once
#include <Arduino.h>

namespace display {

// Инициализирует PCA9554, дисплей ST7701 и подсветку.
// Возвращает false, если дисплей не удалось поднять.
bool begin();

// Стартовая заставка: цветовой тест (RED/GREEN/BLUE/WHITE) + «эмблема» с текстом.
// Нужна как первая проверка, что панель и порядок цветов работают.
void showSplash();

// Заливает экран сплошным цветом RGB565 (для индикации статуса).
void fillScreen(uint16_t color565);

// Декодирует JPEG из памяти и выводит на экран.
// Возвращает false при ошибке декодирования.
bool drawJpeg(const uint8_t *data, size_t len);

// Декодирует split-кадр: две половины 480x240 (top/bottom) ПАРАЛЛЕЛЬНО на двух ядрах S3
// в общий задний фреймбуфер (строки 0..239 и 240..479), затем своп. Ради 25 fps на 480x480.
// Возвращает false, если хотя бы одна половина не декодировалась.
bool drawJpegSplit(const uint8_t *top, size_t topLen, const uint8_t *bottom, size_t botLen);

// Возвращает тайминги последнего drawJpeg в микросекундах (для измерения fps).
void frameTimingMicros(uint32_t &decodeOut, uint32_t &drawOut);

// Возвращает детальные тайминги последнего drawJpeg: open/header, очистка, JPEG decode/copy, swap.
void frameTimingDetailsMicros(
    uint32_t &openOut,
    uint32_t &clearOut,
    uint32_t &jpegOut,
    uint32_t &drawOut);

// Устанавливает яркость подсветки, 0..100 (значения вне диапазона клемпятся).
void setBrightness(uint8_t level);

} // namespace display
