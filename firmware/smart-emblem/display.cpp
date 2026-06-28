#include "display.h"
#include "config.h"

// Слой дисплея поверх ЗАВОДСКОГО драйвера Waveshare (Display_ST7701 / TCA9554PWR / I2C_Driver),
// скопированного из официального demo ESP32-S3-LCD-2.8C. Драйвер поднимает панель через
// ESP-IDF esp_lcd + полный init ST7701 и управляет подсветкой (GPIO6 PWM) и расширителем.
// Мы лишь декодируем JPEG (JPEGDEC) и выводим блоки на панель.

#if ENABLE_DISPLAY

#include "esp_heap_caps.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#if __has_include("esp_cache.h")
#include "esp_cache.h"
#define HAS_ESP_CACHE 1
#endif
#include "I2C_Driver.h"
#include "TCA9554PWR.h"
#include "Display_ST7701.h"
#include <JPEGDEC.h>

// Сбрасывает кэш данных в PSRAM (cache→memory) для региона фреймбуфера. Нужно при
// параллельном split-декоде: ядро-писатель должно вытолкнуть свои строки в PSRAM,
// иначе RGB-DMA сканирует устаревшие данные (видимое «ломание» половины кадра).
static inline void flushFramebufferCache(void *addr, size_t bytes) {
#if HAS_ESP_CACHE
  esp_cache_msync(addr, bytes, ESP_CACHE_MSYNC_FLAG_DIR_C2M | ESP_CACHE_MSYNC_FLAG_UNALIGNED);
#else
  (void)addr;
  (void)bytes;
#endif
}

namespace display {

// Двойная буферизация: панель владеет двумя фреймбуферами (num_fbs=2). Декодируем
// кадр в ЗАДНИЙ (невидимый) буфер, затем draw_bitmap с его указателем = своп без
// копии. Это убирает отдельный draw (~100мс) — ключ к fps на RGB-панели.
static uint16_t *fb[2] = {nullptr, nullptr};
static int backIdx = 1;

// Scratch во внутренней RAM: декод из internal RAM заметно быстрее, чем из PSRAM.
// Два независимых буфера: верхнюю половину готовит главный таск, нижнюю — воркер на
// втором ядре, поэтому копии не должны пересекаться.
static uint8_t *jpegScratch = nullptr;       // верхняя/одиночная половина
static size_t jpegScratchCap = 0;
static uint8_t *jpegScratchBot = nullptr;    // нижняя половина (воркер)
static size_t jpegScratchBotCap = 0;
static const size_t INTERNAL_SCRATCH_MAX = 96 * 1024;

static uint32_t g_openUs = 0;
static uint32_t g_clearUs = 0;
static uint32_t g_jpegUs = 0;
static uint32_t g_decodeUs = 0; // backward-compatible: open + clear + jpeg
static uint32_t g_drawUs = 0;

// Контекст одного декода (передаётся в onJpegDraw через JPEGDRAW::pUser, чтобы два
// декодера могли работать параллельно без общих глобалов).
struct DecodeCtx {
  uint16_t *target;    // задний фреймбуфер 480x480 (общий для обеих половин)
  int offsetX;         // смещение по X в активной области (для 480 == 0)
  int offsetY;         // смещение по Y в активной области: 0 для верха, 240 для низа
  bool useCircleMask;  // обрезать по кругу
};

static JPEGDEC jpeg;     // верхняя/одиночная половина (главный таск, ядро 1)
static JPEGDEC jpegBot;  // нижняя половина (воркер, ядро 0)

// Задание нижней половины для воркер-таска (одновременно активно только одно).
struct HalfJob {
  const uint8_t *src;
  size_t len;
  DecodeCtx ctx;
  int expectW;
  int expectH;
  volatile bool ok;
  uint32_t us;         // open+decode половины, мкс
};
static HalfJob g_botJob;
static TaskHandle_t g_workerTask = nullptr;
static TaskHandle_t g_mainWaiter = nullptr;

static int16_t circleLeft[LCD_ACTIVE_SIZE];
static int16_t circleRight[LCD_ACTIVE_SIZE];
static bool circleMaskReady = false;
static int lastLoggedWidth = 0;
static int lastLoggedHeight = 0;
static bool lastLoggedMask = false;
static bool activeAreaPrepared[2] = {false, false};
static int preparedGeometryWidth = 0;
static bool preparedMaskMode = false;

static void ensureCircleMask() {
  if (circleMaskReady) return;
  const int radius = LCD_ACTIVE_SIZE / 2;
  for (int y = 0; y < LCD_ACTIVE_SIZE; y++) {
    const int dy = y - radius;
    int left = radius;
    int right = radius;
    while (left > 0) {
      const int dx = (left - 1) - radius;
      if ((dx * dx + dy * dy) > (radius * radius)) break;
      left--;
    }
    while (right < LCD_ACTIVE_SIZE - 1) {
      const int dx = (right + 1) - radius;
      if ((dx * dx + dy * dy) > (radius * radius)) break;
      right++;
    }
    circleLeft[y] = left;
    circleRight[y] = right;
  }
  circleMaskReady = true;
}

static void clearOutsideActiveArea(uint16_t *out, bool useCircleMask) {
  ensureCircleMask();
  for (int y = 0; y < ESP_PANEL_LCD_HEIGHT; y++) {
    uint16_t *row = out + (size_t)y * ESP_PANEL_LCD_WIDTH;
    const int localY = y - LCD_ACTIVE_OFFSET;
    if (localY < 0 || localY >= LCD_ACTIVE_SIZE) {
      memset(row, 0, (size_t)ESP_PANEL_LCD_WIDTH * sizeof(uint16_t));
      continue;
    }

    const int left = LCD_ACTIVE_OFFSET + (useCircleMask ? circleLeft[localY] : 0);
    const int right = LCD_ACTIVE_OFFSET + (useCircleMask ? circleRight[localY] : (LCD_ACTIVE_SIZE - 1));
    if (left > 0) {
      memset(row, 0, (size_t)left * sizeof(uint16_t));
    }
    if (right + 1 < ESP_PANEL_LCD_WIDTH) {
      memset(row + right + 1, 0, (size_t)(ESP_PANEL_LCD_WIDTH - right - 1) * sizeof(uint16_t));
    }
  }
}

// Колбэк JPEGDEC: копируем декодированный блок в задний фреймбуфер. Контекст берём из
// JPEGDRAW::pUser (см. setUserPointer) — так одновременно работают два декодера на двух ядрах.
// localY — позиция строки в активной области 480 (с учётом offsetY половины).
static int onJpegDraw(JPEGDRAW *block) {
  DecodeCtx *ctx = (DecodeCtx *)block->pUser;
  if (!ctx || !ctx->target) return 0;

  const int cols = block->iWidthUsed;
  for (int row = 0; row < block->iHeight; row++) {
    const int localY = block->y + row + ctx->offsetY;
    const int y = localY + LCD_ACTIVE_OFFSET;
    if (y < 0 || y >= ESP_PANEL_LCD_HEIGHT) continue;

    int copyLeft = block->x;
    int copyRight = block->x + cols - 1;
    if (ctx->useCircleMask) {
      if (localY < 0 || localY >= LCD_ACTIVE_SIZE) continue;
      if (copyLeft < circleLeft[localY]) copyLeft = circleLeft[localY];
      if (copyRight > circleRight[localY]) copyRight = circleRight[localY];
    }

    const int dstX = copyLeft + ctx->offsetX;
    if (dstX < 0 || dstX >= ESP_PANEL_LCD_WIDTH || copyRight < copyLeft) continue;
    if (dstX + (copyRight - copyLeft + 1) > ESP_PANEL_LCD_WIDTH) {
      copyRight = ESP_PANEL_LCD_WIDTH - dstX + copyLeft - 1;
    }
    if (copyRight < copyLeft) continue;

    const uint16_t *src = block->pPixels + (size_t)row * block->iWidth + (copyLeft - block->x);
    uint16_t *dst = ctx->target + (size_t)y * ESP_PANEL_LCD_WIDTH + dstX;
    memcpy(dst, src, (size_t)(copyRight - copyLeft + 1) * sizeof(uint16_t));
  }
  return 1;
}

static bool ensureFrameBuffers() {
  if (fb[0] && fb[1]) return true;
  const esp_err_t err = esp_lcd_rgb_panel_get_frame_buffer(panel_handle, 2, (void **)&fb[0], (void **)&fb[1]);
  if (err != ESP_OK || !fb[0] || !fb[1]) {
    Serial.printf("[Display] get_frame_buffer failed (err=%d)\n", (int)err);
    return false;
  }
  return true;
}

// Копирует JPEG во внутреннюю RAM (декод оттуда заметно быстрее, чем из PSRAM), если он
// влезает в лимит; иначе декодим прямо из исходного буфера. *scratch/*cap — переиспользуемый
// буфер, растёт по мере надобности.
static const uint8_t *toScratch(const uint8_t *data, size_t len, uint8_t **scratch, size_t *cap) {
  if (len > INTERNAL_SCRATCH_MAX) return data;
  if (*cap < len) {
    if (*scratch) heap_caps_free(*scratch);
    *scratch = (uint8_t *)heap_caps_malloc(len, MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT);
    *cap = *scratch ? len : 0;
  }
  if (!*scratch) return data;
  memcpy(*scratch, data, len);
  return *scratch;
}

// Декодирует одну половину (open + decode) в ctx.target. Возвращает ok, время open+decode — в *usOut.
static bool decodeHalf(JPEGDEC &dec, const uint8_t *src, size_t len, DecodeCtx &ctx,
                       int expectW, int expectH, uint32_t *usOut) {
  const uint32_t t0 = micros();
  bool ok = false;
  if (dec.openRAM(const_cast<uint8_t *>(src), len, onJpegDraw)) {
    const int w = dec.getWidth();
    const int h = dec.getHeight();
    if (w == expectW && h == expectH) {
      dec.setUserPointer(&ctx); // контекст для onJpegDraw (per-decoder, реентерабельно)
      dec.setPixelType(RGB565_LITTLE_ENDIAN);
      ok = (dec.decode(0, 0, 0) == 1);
    } else {
      Serial.printf("[Display] split half geometry %dx%d (want %dx%d)\n", w, h, expectW, expectH);
    }
    dec.close();
  }
  *usOut = micros() - t0;
  return ok;
}

// Воркер на втором ядре: ждёт задание, декодит нижнюю половину, будит главный таск.
static void decodeWorker(void *) {
  for (;;) {
    ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
    g_botJob.ok = decodeHalf(jpegBot, g_botJob.src, g_botJob.len, g_botJob.ctx,
                             g_botJob.expectW, g_botJob.expectH, &g_botJob.us);
    // Вытолкнуть ТОЛЬКО нижнюю половину из кэша ЭТОГО ядра в PSRAM до draw_bitmap
    // (иначе панель увидит устаревшую нижнюю половину).
    const size_t halfRows = ESP_PANEL_LCD_HEIGHT / 2;
    const size_t halfBytes = (size_t)ESP_PANEL_LCD_WIDTH * halfRows * sizeof(uint16_t);
    flushFramebufferCache(g_botJob.ctx.target + (size_t)ESP_PANEL_LCD_WIDTH * halfRows, halfBytes);
    if (g_mainWaiter) xTaskNotifyGive(g_mainWaiter);
  }
}

// Однократно создаёт воркер на ядре, ПРОТИВОПОЛОЖНОМ тому, где крутится loop()/tick().
// Иначе верхняя (на loop-ядре) и нижняя (воркер) половины окажутся на одном ядре и
// будут тайм-слайситься вместо параллельного декода. Приоритет — как у loop-таска.
static void ensureWorker() {
  if (g_workerTask) return;
  const BaseType_t loopCore = xPortGetCoreID();
  const BaseType_t workerCore = (loopCore == 0) ? 1 : 0;
  const UBaseType_t prio = uxTaskPriorityGet(nullptr);
  xTaskCreatePinnedToCore(decodeWorker, "jpegBot", 8192, nullptr, prio, &g_workerTask, workerCore);
  Serial.printf("[Display] split worker on core %d (loop core %d, prio %u)\n",
                (int)workerCore, (int)loopCore, (unsigned)prio);
}

bool begin() {
  Serial.println("[Display] init (Waveshare ST7701 driver)");
  I2C_Init();
  delay(120);
  TCA9554PWR_Init(0x00);
  Set_EXIO(EXIO_PIN8, Low);
  Backlight_Init();
  Set_Backlight(100);
  LCD_Init();
  Serial.println("[Display] ready");
  return true;
}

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
  Serial.println("[Splash] color test");
  fillScreen(0xF800); delay(400);
  fillScreen(0x07E0); delay(400);
  fillScreen(0x001F); delay(400);
  fillScreen(0xFFFF); delay(400);
  fillScreen(0x0000);
  Serial.println("[Splash] done");
}

bool drawJpeg(const uint8_t *data, size_t len) {
  if (!ensureFrameBuffers()) {
    return false;
  }
  uint16_t *out = fb[backIdx];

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

  g_openUs = 0;
  g_clearUs = 0;
  g_jpegUs = 0;
  g_decodeUs = 0;
  g_drawUs = 0;

  DecodeCtx ctx{out, 0, 0, false};
  bool ok = false;
  const uint32_t openStart = micros();
  const bool opened = jpeg.openRAM(const_cast<uint8_t *>(src), len, onJpegDraw);
  g_openUs = micros() - openStart;
  if (opened) {
    const int jpegWidth = jpeg.getWidth();
    const int jpegHeight = jpeg.getHeight();
    if (jpegWidth != jpegHeight || jpegWidth > LCD_WIDTH || jpegHeight > LCD_HEIGHT ||
        (jpegWidth != LCD_WIDTH && jpegWidth != LCD_ACTIVE_SIZE)) {
      Serial.printf("[Display] unsupported JPEG geometry %dx%d\n", jpegWidth, jpegHeight);
      jpeg.close();
    } else {
      const bool isActiveContent = (jpegWidth == LCD_ACTIVE_SIZE);
      const bool useCircleMask = isActiveContent && (DISPLAY_ACTIVE_MASK_CIRCLE != 0);
      ctx.useCircleMask = useCircleMask;

      if (jpegWidth != preparedGeometryWidth || useCircleMask != preparedMaskMode) {
        activeAreaPrepared[0] = false;
        activeAreaPrepared[1] = false;
        preparedGeometryWidth = jpegWidth;
        preparedMaskMode = useCircleMask;
      }

      if (isActiveContent) {
        ctx.offsetX = LCD_ACTIVE_OFFSET;
        ctx.offsetY = 0; // изображение заполняет активную область с её первой строки
        if (!activeAreaPrepared[backIdx]) {
          const uint32_t clearStart = micros();
          clearOutsideActiveArea(out, useCircleMask);
          g_clearUs = micros() - clearStart;
          activeAreaPrepared[backIdx] = true;
        }
      }
      if (jpegWidth != lastLoggedWidth || jpegHeight != lastLoggedHeight ||
          ctx.useCircleMask != lastLoggedMask) {
        Serial.printf("[Display] JPEG geometry=%dx%d offset=%d,%d mask=%d\n",
                      jpegWidth, jpegHeight, ctx.offsetX, ctx.offsetY, ctx.useCircleMask);
        lastLoggedWidth = jpegWidth;
        lastLoggedHeight = jpegHeight;
        lastLoggedMask = ctx.useCircleMask;
      }
      jpeg.setUserPointer(&ctx);
      jpeg.setPixelType(RGB565_LITTLE_ENDIAN);
      const uint32_t jpegStart = micros();
      ok = (jpeg.decode(0, 0, 0) == 1);
      g_jpegUs = micros() - jpegStart;
      jpeg.close();
    }
  }
  if (ok) {
    const uint32_t drawStart = micros();
    esp_lcd_panel_draw_bitmap(panel_handle, 0, 0, ESP_PANEL_LCD_WIDTH, ESP_PANEL_LCD_HEIGHT, out);
    g_drawUs = micros() - drawStart;
    backIdx ^= 1;
  }
  g_decodeUs = g_openUs + g_clearUs + g_jpegUs;
  return ok;
}

bool drawJpegSplit(const uint8_t *top, size_t topLen, const uint8_t *bottom, size_t botLen) {
  if (!ensureFrameBuffers()) {
    return false;
  }
#if SPLIT_PARALLEL_DECODE
  ensureWorker();
#endif
  uint16_t *out = fb[backIdx];

  const bool useMask = (DISPLAY_ACTIVE_MASK_CIRCLE != 0);
  const int halfH = LCD_ACTIVE_SIZE / 2; // 240

  g_openUs = 0;
  g_clearUs = 0;
  g_jpegUs = 0;
  g_decodeUs = 0;
  g_drawUs = 0;

  // Геометрия split всегда 480-активная с маской — углы вне круга чистим один раз на буфер.
  if (LCD_ACTIVE_SIZE != preparedGeometryWidth || useMask != preparedMaskMode) {
    activeAreaPrepared[0] = false;
    activeAreaPrepared[1] = false;
    preparedGeometryWidth = LCD_ACTIVE_SIZE;
    preparedMaskMode = useMask;
  }
  bool didClear = false;
  if (useMask && !activeAreaPrepared[backIdx]) {
    const uint32_t clearStart = micros();
    clearOutsideActiveArea(out, useMask);
    g_clearUs = micros() - clearStart;
    activeAreaPrepared[backIdx] = true;
    didClear = true; // углы (включая нижние строки) писал main → сбросить весь буфер
  }

  // Копии половин во внутреннюю RAM (разные буферы — главный таск и воркер не пересекаются).
  const uint8_t *srcTop = toScratch(top, topLen, &jpegScratch, &jpegScratchCap);
  const uint8_t *srcBot = toScratch(bottom, botLen, &jpegScratchBot, &jpegScratchBotCap);

  DecodeCtx ctxTop{out, LCD_ACTIVE_OFFSET, 0, useMask};      // верх: строки 0..239
  DecodeCtx ctxBot{out, LCD_ACTIVE_OFFSET, halfH, useMask};  // низ: строки 240..479
  uint32_t topUs = 0;
  uint32_t botUs = 0;
  bool okTop = false;
  bool okBot = false;

#if SPLIT_PARALLEL_DECODE
  // Нижнюю половину — на воркере (ядро 0), верхнюю — здесь (ядро 1), затем ждём воркер.
  g_botJob.src = srcBot;
  g_botJob.len = botLen;
  g_botJob.ctx = ctxBot;
  g_botJob.expectW = LCD_WIDTH;
  g_botJob.expectH = halfH;
  g_botJob.ok = false;
  g_botJob.us = 0;
  g_mainWaiter = xTaskGetCurrentTaskHandle();
  xTaskNotifyGive(g_workerTask);
  okTop = decodeHalf(jpeg, srcTop, topLen, ctxTop, LCD_WIDTH, halfH, &topUs);
  // Вытолкнуть из кэша ЭТОГО ядра: обычно только верхнюю половину; на кадре очистки —
  // весь буфер (углы нижних строк тоже писал main). Воркер сбрасывает свою нижнюю половину.
  {
    const size_t halfBytes = (size_t)ESP_PANEL_LCD_WIDTH * (ESP_PANEL_LCD_HEIGHT / 2) * sizeof(uint16_t);
    flushFramebufferCache(out, didClear ? halfBytes * 2 : halfBytes);
  }
  ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
  okBot = g_botJob.ok;
  botUs = g_botJob.us;
  g_jpegUs = topUs > botUs ? topUs : botUs; // стена параллельного декода
#else
  // Последовательно на одном ядре (диагностика гонок): сначала верх, потом низ.
  okTop = decodeHalf(jpeg, srcTop, topLen, ctxTop, LCD_WIDTH, halfH, &topUs);
  okBot = decodeHalf(jpegBot, srcBot, botLen, ctxBot, LCD_WIDTH, halfH, &botUs);
  g_jpegUs = topUs + botUs;
#endif

  const bool ok = okTop && okBot;
  if (ok) {
    const uint32_t drawStart = micros();
    esp_lcd_panel_draw_bitmap(panel_handle, 0, 0, ESP_PANEL_LCD_WIDTH, ESP_PANEL_LCD_HEIGHT, out);
    g_drawUs = micros() - drawStart;
    backIdx ^= 1;
  }
  g_decodeUs = g_openUs + g_clearUs + g_jpegUs;
  return ok;
}

void frameTimingMicros(uint32_t &decodeOut, uint32_t &drawOut) {
  decodeOut = g_decodeUs;
  drawOut = g_drawUs;
}

void frameTimingDetailsMicros(
    uint32_t &openOut,
    uint32_t &clearOut,
    uint32_t &jpegOut,
    uint32_t &drawOut) {
  openOut = g_openUs;
  clearOut = g_clearUs;
  jpegOut = g_jpegUs;
  drawOut = g_drawUs;
}

void setBrightness(uint8_t level) {
  if (level > 100) level = 100;
  Set_Backlight(level);
}

} // namespace display

#else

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

bool drawJpegSplit(const uint8_t * /*top*/, size_t /*topLen*/,
                   const uint8_t * /*bottom*/, size_t /*botLen*/) {
  Serial.println("[Display] disabled — split-JPEG получен, но не отображён");
  return true;
}

void frameTimingMicros(uint32_t &decodeOut, uint32_t &drawOut) {
  decodeOut = 0;
  drawOut = 0;
}

void frameTimingDetailsMicros(
    uint32_t &openOut,
    uint32_t &clearOut,
    uint32_t &jpegOut,
    uint32_t &drawOut) {
  openOut = 0;
  clearOut = 0;
  jpegOut = 0;
  drawOut = 0;
}

void setBrightness(uint8_t level) {
  Serial.printf("[Display] disabled — setBrightness(%u) проигнорирован\n", level);
}

} // namespace display

#endif
