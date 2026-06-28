#include "display.h"
#include "config.h"

// Слой дисплея поверх ЗАВОДСКОГО драйвера Waveshare (Display_ST7701 / TCA9554PWR / I2C_Driver),
// скопированного из официального demo ESP32-S3-LCD-2.8C. Драйвер поднимает панель через
// ESP-IDF esp_lcd + полный init ST7701 и управляет подсветкой (GPIO6 PWM) и расширителем.
// Мы лишь декодируем JPEG (JPEGDEC) и выводим блоки на панель.

#if ENABLE_DISPLAY

#include "esp_heap_caps.h"
#include "I2C_Driver.h"
#include "TCA9554PWR.h"
#include "Display_ST7701.h"

#if USE_ESP_NEW_JPEG
#include "esp_jpeg_dec.h" // S3-оптимизированный декодер (vendored esp-adf-libs)
#else
#include <JPEGDEC.h>      // фоллбэк-декодер (bitbank2)
#endif

namespace display {

// Двойная буферизация: панель владеет двумя фреймбуферами (num_fbs=2). Декодируем
// кадр в ЗАДНИЙ (невидимый) буфер, затем draw_bitmap с его указателем = своп без
// копии. Это убирает отдельный draw (~100мс) — ключ к fps на RGB-панели.
static uint16_t *fb[2] = {nullptr, nullptr};
static int backIdx = 1; // в какой буфер сейчас декодируем (изначально не тот, что на экране)

// Scratch во внутренней RAM: декод из internal RAM заметно быстрее, чем из PSRAM.
static uint8_t *jpegScratch = nullptr;
static size_t jpegScratchCap = 0;
// Предел кадра для копии во внутреннюю RAM (крупнее — декод из PSRAM как fallback).
static const size_t INTERNAL_SCRATCH_MAX = 96 * 1024;

// Тайминги последнего кадра, мкс (для измерения fps).
static uint32_t g_decodeUs = 0;
static uint32_t g_drawUs = 0;

#if USE_ESP_NEW_JPEG
// Хэндл декодера esp_new_jpeg (open один раз, переиспользуем на все кадры).
static jpeg_dec_handle_t g_dec = nullptr;

// Декодирует весь JPEG прямо в outbuf (RGB565 LE). outbuf — фреймбуфер (≥16-байт выровнен).
static bool decodeEspNewJpeg(const uint8_t *src, size_t len, uint16_t *outbuf) {
  if (!g_dec) {
    jpeg_dec_config_t cfg = {};
    cfg.output_type = JPEG_PIXEL_FORMAT_RGB565_LE; // если цвета не те — RGB565_BE
    if (jpeg_dec_open(&cfg, &g_dec) != JPEG_ERR_OK || !g_dec) {
      Serial.println("[JPEG] esp_new_jpeg open failed");
      g_dec = nullptr;
      return false;
    }
  }
  jpeg_dec_io_t io = {};
  io.inbuf = const_cast<uint8_t *>(src);
  io.inbuf_len = (int)len;
  jpeg_dec_header_info_t hdr = {};
  if (jpeg_dec_parse_header(g_dec, &io, &hdr) != JPEG_ERR_OK) {
    return false;
  }
  io.outbuf = (uint8_t *)outbuf;
  return jpeg_dec_process(g_dec, &io) == JPEG_ERR_OK;
}
#else
static uint16_t *decodeTarget = nullptr; // цель текущего декода (для onJpegDraw)
static JPEGDEC jpeg;

// Колбэк JPEGDEC: копируем декодированный блок в задний фреймбуфер (decodeTarget).
static int onJpegDraw(JPEGDRAW *block) {
  if (!decodeTarget) return 0;
  const int cols = block->iWidthUsed;
  for (int row = 0; row < block->iHeight; row++) {
    const int y = block->y + row;
    if (y >= ESP_PANEL_LCD_HEIGHT) break;
    const uint16_t *src = block->pPixels + (size_t)row * block->iWidth;
    uint16_t *dst = decodeTarget + (size_t)y * ESP_PANEL_LCD_WIDTH + block->x;
    memcpy(dst, src, (size_t)cols * sizeof(uint16_t));
  }
  return 1; // продолжать
}
#endif

// Получает указатели обоих фреймбуферов панели (после LCD_Init).
static bool ensureFrameBuffers() {
  if (fb[0] && fb[1]) return true;
  const esp_err_t err = esp_lcd_rgb_panel_get_frame_buffer(panel_handle, 2, (void **)&fb[0], (void **)&fb[1]);
  if (err != ESP_OK || !fb[0] || !fb[1]) {
    Serial.printf("[Display] get_frame_buffer failed (err=%d)\n", (int)err);
    return false;
  }
  return true;
}

bool begin() {
  Serial.println("[Display] init (Waveshare ST7701 driver)");
  I2C_Init();                  // Wire.begin(15, 7) — шина расширителя/тача
  delay(120);
  TCA9554PWR_Init(0x00);       // все EXIO в режим выхода
  Set_EXIO(EXIO_PIN8, Low);    // как в заводском Driver_Init
  Backlight_Init();            // подсветка GPIO6 PWM (20 кГц, 10 бит)
  Set_Backlight(100);          // 0..100
  LCD_Init();                  // reset (EXIO1) + полный init ST7701 (CS EXIO3) + esp_lcd RGB-панель
  Serial.println("[Display] ready");
  return true;
}

// Заливка экрана сплошным цветом горизонтальными полосами (без буфера на весь кадр).
void fillScreen(uint16_t color565) {
  const int stripH = 40;
  const size_t pxPerStrip = (size_t)ESP_PANEL_LCD_WIDTH * stripH;
  uint16_t *buf = (uint16_t *)heap_caps_malloc(pxPerStrip * sizeof(uint16_t), MALLOC_CAP_SPIRAM);
  if (!buf) {
    Serial.println("[Display] fillScreen: нет памяти");
    return;
  }
  for (size_t i = 0; i < pxPerStrip; i++) {
    buf[i] = color565;
  }
  for (int y = 0; y < ESP_PANEL_LCD_HEIGHT; y += stripH) {
    const int h = (y + stripH <= ESP_PANEL_LCD_HEIGHT) ? stripH : (ESP_PANEL_LCD_HEIGHT - y);
    LCD_addWindow(0, y, ESP_PANEL_LCD_WIDTH - 1, y + h - 1, (uint8_t *)buf);
  }
  heap_caps_free(buf);
}

void showSplash() {
  // Цветовой тест: RED → GREEN → BLUE → WHITE (если цвета не совпадают — см. README).
  Serial.println("[Splash] color test");
  fillScreen(0xF800); delay(400); // RED
  fillScreen(0x07E0); delay(400); // GREEN
  fillScreen(0x001F); delay(400); // BLUE
  fillScreen(0xFFFF); delay(400); // WHITE
  fillScreen(0x0000);             // BLACK — готов к приёму картинки
  Serial.println("[Splash] done");
}

bool drawJpeg(const uint8_t *data, size_t len) {
  if (!ensureFrameBuffers()) {
    return false;
  }
  uint16_t *out = fb[backIdx]; // декодируем в задний (невидимый) буфер

  // Декодируем из внутренней RAM, если кадр влезает в scratch (быстрее, чем из PSRAM).
  const uint8_t *src = data;
  if (len <= INTERNAL_SCRATCH_MAX) {
    if (jpegScratchCap < len) {
      if (jpegScratch) heap_caps_free(jpegScratch);
      jpegScratch = (uint8_t *)heap_caps_malloc(len, MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT);
      jpegScratchCap = jpegScratch ? len : 0;
    }
    if (jpegScratch) {
      memcpy(jpegScratch, data, len);
      src = jpegScratch;
    }
  }

  const uint32_t t0 = micros();
#if USE_ESP_NEW_JPEG
  const bool ok = decodeEspNewJpeg(src, len, out);
#else
  decodeTarget = out;
  bool ok = false;
  if (jpeg.openRAM(const_cast<uint8_t *>(src), len, onJpegDraw)) {
    jpeg.setPixelType(RGB565_LITTLE_ENDIAN); // BIG↔LITTLE если цвета не те
    ok = (jpeg.decode(0, 0, 0) == 1);
    jpeg.close();
  }
#endif
  const uint32_t t1 = micros();
  // Своп: указатель совпадает с фреймбуфером панели → без копии, ждём vsync.
  esp_lcd_panel_draw_bitmap(panel_handle, 0, 0, ESP_PANEL_LCD_WIDTH, ESP_PANEL_LCD_HEIGHT, out);
  backIdx ^= 1; // следующий кадр — в другой буфер
  const uint32_t t2 = micros();
  g_decodeUs = t1 - t0;
  g_drawUs = t2 - t1;
  return ok;
}

void frameTimingMicros(uint32_t &decodeOut, uint32_t &drawOut) {
  decodeOut = g_decodeUs;
  drawOut = g_drawUs;
}

void setBrightness(uint8_t level) {
  if (level > 100) level = 100;
  Set_Backlight(level); // заводская функция: GPIO6 PWM, 0..100
}

} // namespace display

#else // ENABLE_DISPLAY == 0 — заглушки без драйвера дисплея

namespace display {

bool begin() {
  Serial.println("[Display] disabled by config (ENABLE_DISPLAY=0)");
  return true;
}

void showSplash() {}

void fillScreen(uint16_t /*color565*/) {}

bool drawJpeg(const uint8_t * /*data*/, size_t /*len*/) {
  Serial.println("[Display] disabled — JPEG получен, но не отображён");
  return true;
}

void frameTimingMicros(uint32_t &decodeOut, uint32_t &drawOut) {
  decodeOut = 0;
  drawOut = 0;
}

void setBrightness(uint8_t level) {
  Serial.printf("[Display] disabled — setBrightness(%u) проигнорирован\n", level);
}

} // namespace display

#endif // ENABLE_DISPLAY
