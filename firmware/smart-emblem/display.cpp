#include "display.h"
#include "config.h"

// Слой дисплея поверх ЗАВОДСКОГО драйвера Waveshare (Display_ST7701 / TCA9554PWR / I2C_Driver),
// скопированного из официального demo ESP32-S3-LCD-2.8C. Драйвер поднимает панель через
// ESP-IDF esp_lcd + полный init ST7701 и управляет подсветкой (GPIO6 PWM) и расширителем.
// Мы лишь декодируем JPEG (JPEGDEC) и выводим блоки на панель.

#if ENABLE_DISPLAY

#include <JPEGDEC.h>
#include "esp_heap_caps.h"
#include "I2C_Driver.h"
#include "TCA9554PWR.h"
#include "Display_ST7701.h"

namespace display {

static JPEGDEC jpeg;

// Колбэк JPEGDEC: каждый декодированный блок отправляем на панель.
// LCD_addWindow внутри делает Xend/Yend эксклюзивными (+1), поэтому передаём правый/нижний край -1.
static int onJpegDraw(JPEGDRAW *block) {
  LCD_addWindow(block->x, block->y,
                block->x + block->iWidthUsed - 1,
                block->y + block->iHeight - 1,
                (uint8_t *)block->pPixels);
  return 1; // продолжать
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
  if (!jpeg.openRAM(const_cast<uint8_t *>(data), len, onJpegDraw)) {
    return false;
  }
  jpeg.setPixelType(RGB565_LITTLE_ENDIAN); // порядок байт RGB565 (BIG↔LITTLE если цвета не те)
  const int ok = jpeg.decode(0, 0, 0);
  jpeg.close();
  return ok == 1;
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

void setBrightness(uint8_t level) {
  Serial.printf("[Display] disabled — setBrightness(%u) проигнорирован\n", level);
}

} // namespace display

#endif // ENABLE_DISPLAY
