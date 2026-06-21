#include "display.h"
#include "config.h"

// ВАЖНО: при ENABLE_DISPLAY=0 весь код Arduino_GFX (включая глобальные объекты,
// которые конструируются ещё до setup()) полностью исключается из сборки.
// Это нужно для отладки BLE без поднятого дисплея.

#if ENABLE_DISPLAY

#include <Wire.h>
#include <Arduino_GFX_Library.h> // библиотека "GFX Library for Arduino" (moononournation)
#include <JPEGDEC.h>             // декодер JPEG (bitbank2)

namespace display {

// ─────────────── PCA9554: управление CS/RST дисплея по I2C ───────────────
// На этой плате chip-select и reset ST7701 заведены не на GPIO, а на пины
// расширителя PCA9554. Держим теневой байт выходов и пишем его в регистр 0x01.
static uint8_t pcaShadow = 0xFF;

static void pcaWriteReg(uint8_t reg, uint8_t value) {
  Wire.beginTransmission(PCA9554_ADDR);
  Wire.write(reg);
  Wire.write(value);
  Wire.endTransmission();
}

static void pcaSet(uint8_t bit, bool high) {
  if (high) pcaShadow |= (1 << bit);
  else      pcaShadow &= ~(1 << bit);
  pcaWriteReg(0x01 /* output port */, pcaShadow);
}

// ─────────────── Объекты Arduino_GFX ───────────────
// Программный SPI для init-команд ST7701. CS=-1: его держим вручную через PCA9554
// (на время init опускаем CS в LOW; после init RGB-поток идёт по своей шине).
static Arduino_DataBus *bus = new Arduino_SWSPI(
    GFX_NOT_DEFINED /* dc */, GFX_NOT_DEFINED /* cs */, PIN_SPI_SCK, PIN_SPI_SDA);

// RGB-панель: тайминги ниже — типовые для Waveshare ST7701 480x480.
// Если изображение «плывёт»/смещено — подстроить порчи и частоту PCLK (см. README).
static Arduino_ESP32RGBPanel *rgbpanel = new Arduino_ESP32RGBPanel(
    PIN_DE, PIN_VSYNC, PIN_HSYNC, PIN_PCLK,
    PINS_R, PINS_G, PINS_B,
    1 /* hsync_polarity */, 10 /* hsync_front_porch */, 8 /* hsync_pulse_width */, 50 /* hsync_back_porch */,
    1 /* vsync_polarity */, 10 /* vsync_front_porch */, 8 /* vsync_pulse_width */, 20 /* vsync_back_porch */,
    1 /* pclk_active_neg */, 16000000 /* prefer_speed, Гц */, true /* useBigEndian */);

// Дисплей ST7701 поверх RGB-панели. rst=-1 — reset делаем вручную через PCA9554.
// st7701_type1_init_operations — встроенная init-таблица Arduino_GFX (если экран
// чёрный — попробовать type2..type9, см. README).
static Arduino_RGB_Display *gfx = new Arduino_RGB_Display(
    LCD_WIDTH, LCD_HEIGHT, rgbpanel, 0 /* rotation */, true /* auto_flush */,
    bus, GFX_NOT_DEFINED /* rst */, st7701_type1_init_operations, sizeof(st7701_type1_init_operations));

// ─────────────── JPEG ───────────────
static JPEGDEC jpeg;

// Колбэк JPEGDEC: отдаёт декодированные блоки, рисуем их на дисплей.
static int onJpegDraw(JPEGDRAW *block) {
  gfx->draw16bitRGBBitmap(
      block->x,
      block->y,
      block->pPixels,
      block->iWidthUsed,
      block->iHeight);
  return 1; // продолжать
}

// ─────────────── API ───────────────
bool begin() {
  Serial.println("[Display] begin");

  // I2C для PCA9554.
  Serial.println("[Display] i2c begin");
  Wire.begin(I2C_SDA, I2C_SCL);
  pcaWriteReg(0x03 /* config: 0 = выход */, 0x00);
  pcaShadow = 0xFF;
  pcaWriteReg(0x01, pcaShadow);

  // Аппаратный reset дисплея: high → low → high.
  Serial.println("[Display] reset sequence");
  pcaSet(PCA_BIT_LCD_RST, true);  delay(10);
  pcaSet(PCA_BIT_LCD_RST, false); delay(10);
  pcaSet(PCA_BIT_LCD_RST, true);  delay(120);

  // Опускаем CS на всё время работы (init-команды + дальше RGB по своей шине).
  Serial.println("[Display] cs low");
  pcaSet(PCA_BIT_LCD_CS, false);

  Serial.println("[Display] gfx begin");
  if (!gfx->begin()) {
    Serial.println("[Display] gfx begin failed");
    return false;
  }

  // Подсветка.
  Serial.println("[Display] backlight on");
  pinMode(PIN_BL, OUTPUT);
  digitalWrite(PIN_BL, HIGH);

  gfx->fillScreen(RGB565_BLACK);
  Serial.println("[Display] ready");
  return true;
}

void showSplash() {
  // 1) Цветовой тест — проверяем панель и порядок цветов (R/G/B должны совпасть с названием).
  const uint16_t colors[] = {RGB565_RED, RGB565_GREEN, RGB565_BLUE, RGB565_WHITE};
  const char *names[] = {"RED", "GREEN", "BLUE", "WHITE"};
  for (int i = 0; i < 4; i++) {
    Serial.printf("[Splash] color test: %s\n", names[i]);
    gfx->fillScreen(colors[i]);
    delay(500);
  }

  // 2) Заставка «эмблемы»: концентрические круги + текст по центру круглого экрана.
  const int cx = LCD_WIDTH / 2;
  const int cy = LCD_HEIGHT / 2;
  gfx->fillScreen(RGB565_BLACK);
  gfx->drawCircle(cx, cy, 235, RGB565_WHITE);
  gfx->drawCircle(cx, cy, 215, RGB565_BLUE);

  gfx->setTextSize(4);
  gfx->setTextColor(RGB565_WHITE);
  gfx->setCursor(cx - 144, cy - 28); // ~12 символов * 6px * size4 / 2
  gfx->print("SMART EMBLEM");

  gfx->setTextSize(2);
  gfx->setTextColor(RGB565_GREEN);
  gfx->setCursor(cx - 54, cy + 24);
  gfx->print("BLE ready");

  Serial.println("[Splash] done");
}

void fillScreen(uint16_t color565) {
  gfx->fillScreen(color565);
}

bool drawJpeg(const uint8_t *data, size_t len) {
  // openRAM принимает неконстантный указатель — данные не модифицируются.
  if (!jpeg.openRAM(const_cast<uint8_t *>(data), len, onJpegDraw)) {
    return false;
  }
  jpeg.setPixelType(RGB565_BIG_ENDIAN); // если цвета инвертированы — RGB565_LITTLE_ENDIAN
  const int ok = jpeg.decode(0, 0, 0);
  jpeg.close();
  return ok == 1;
}

} // namespace display

#else // ENABLE_DISPLAY == 0 — заглушки без GFX

namespace display {

bool begin() {
  Serial.println("[Display] disabled by config (ENABLE_DISPLAY=0)");
  return true;
}

void showSplash() {}

void fillScreen(uint16_t /*color565*/) {}

bool drawJpeg(const uint8_t * /*data*/, size_t /*len*/) {
  // Дисплей выключен: считаем приём успешным, чтобы проверить BLE-флоу и ACK.
  Serial.println("[Display] disabled — JPEG получен, но не отображён");
  return true;
}

} // namespace display

#endif // ENABLE_DISPLAY
