#include "content.h"
#include "config.h"
#include "display.h"

#include <FFat.h>
#include "esp_heap_caps.h"

namespace content {

/** Путь файла активного контента во flash. */
static const char *CONTENT_PATH = "/content.bin";
/** Максимум кадров в анимации (защита индекса). */
static const uint16_t MAX_FRAMES = 120;

// ─────────────── Активный контент (трогается только из tick(), main task) ───────────────
static uint8_t *activeBuf = nullptr;   // payload в PSRAM (для MJPEG — весь контейнер)
static size_t activeLen = 0;
static uint8_t activeType = TYPE_NONE;
static bool jpegDrawn = false;         // одиночный кадр уже выведен

// Индекс кадров MJPEG. Для split-кадра заполнены обе половины (size2>0); для legacy
// одиночного MJPEG используется только первая (size2==0).
struct FrameRef { size_t offset; size_t size; size_t offset2; size_t size2; };
static FrameRef frames[MAX_FRAMES];
static uint16_t frameCount = 0;
static uint16_t currentFrame = 0;
static uint8_t fps = 10;
static uint32_t lastFrameMs = 0;

// ─────────────── Стейджинг нового контента (set из BLE-задачи) ───────────────
static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
static uint8_t *pendingBuf = nullptr;
static size_t pendingLen = 0;
static uint8_t pendingType = TYPE_NONE;
static volatile bool hasPending = false;

// ─────────────── Измерение реального fps ───────────────
static uint32_t fpsWindowStart = 0;
static uint16_t fpsFrames = 0;
static uint32_t lastRenderedFrameMs = 0;
static uint32_t frameMsSum = 0;
static uint32_t frameMsMin = 0xffffffff;
static uint32_t frameMsMax = 0;
static uint32_t openUsSum = 0;
static uint32_t clearUsSum = 0;
static uint32_t jpegUsSum = 0;
static uint32_t drawUsSum = 0;

static void resetFpsStats() {
  fpsWindowStart = 0;
  fpsFrames = 0;
  frameMsSum = 0;
  frameMsMin = 0xffffffff;
  frameMsMax = 0;
  openUsSum = 0;
  clearUsSum = 0;
  jpegUsSum = 0;
  drawUsSum = 0;
}

// Считает кадры в окне ~1 c и печатает эффективный fps + средние тайминги.
static void reportFps() {
  const uint32_t now = millis();
  if (fpsWindowStart == 0) fpsWindowStart = now;
  uint32_t openUs = 0, clearUs = 0, jpegUs = 0, drawUs = 0;
  display::frameTimingDetailsMicros(openUs, clearUs, jpegUs, drawUs);
  fpsFrames++;
  frameMsSum += lastRenderedFrameMs;
  if (lastRenderedFrameMs < frameMsMin) frameMsMin = lastRenderedFrameMs;
  if (lastRenderedFrameMs > frameMsMax) frameMsMax = lastRenderedFrameMs;
  openUsSum += openUs;
  clearUsSum += clearUs;
  jpegUsSum += jpegUs;
  drawUsSum += drawUs;
  if (now - fpsWindowStart >= 1000) {
    Serial.printf("[Player] fps=%u frame_avg=%lu frame_min=%lu frame_max=%lu open_ms=%lu clear_ms=%lu jpeg_ms=%lu draw_ms=%lu\n",
                  fpsFrames,
                  frameMsSum / fpsFrames,
                  frameMsMin,
                  frameMsMax,
                  (openUsSum / fpsFrames) / 1000,
                  (clearUsSum / fpsFrames) / 1000,
                  (jpegUsSum / fpsFrames) / 1000,
                  (drawUsSum / fpsFrames) / 1000);
    resetFpsStats();
    fpsWindowStart = now;
  }
}

// Считывает u16/u32 little-endian.
static uint16_t readU16le(const uint8_t *p) { return (uint16_t)p[0] | ((uint16_t)p[1] << 8); }
static uint32_t readU32le(const uint8_t *p) {
  return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

// Разбирает MJPEG-контейнер в индекс кадров. Возвращает false при повреждении.
static bool parseMjpeg() {
  frameCount = 0;
  currentFrame = 0;
  if (activeLen < 4) return false;
  fps = activeBuf[1] ? activeBuf[1] : 10;
  const uint16_t count = readU16le(activeBuf + 2);
  size_t offset = 4;
  if (count > MAX_FRAMES) {
    Serial.printf("[Content] MJPEG frames=%u > MAX_FRAMES=%u, лишние кадры валидируем, но не играем\n",
                  count, MAX_FRAMES);
  }
  for (uint16_t i = 0; i < count; i++) {
    if (offset + 4 > activeLen) return false;
    const size_t size = readU32le(activeBuf + offset);
    offset += 4;
    if (size == 0 || offset + size > activeLen) return false;
    if (i < MAX_FRAMES) {
      frames[i] = { offset, size, 0, 0 };
      frameCount++;
    }
    offset += size;
  }
  return frameCount > 0;
}

// Разбирает split-MJPEG: заголовок [version,fps,count:u16le], на кадр
// [topSize:u32le, top..., botSize:u32le, bot...]. Возвращает false при повреждении.
static bool parseMjpegSplit() {
  frameCount = 0;
  currentFrame = 0;
  if (activeLen < 4) return false;
  fps = activeBuf[1] ? activeBuf[1] : 10;
  const uint16_t count = readU16le(activeBuf + 2);
  size_t offset = 4;
  if (count > MAX_FRAMES) {
    Serial.printf("[Content] split frames=%u > MAX_FRAMES=%u, лишние не играем\n", count, MAX_FRAMES);
  }
  for (uint16_t i = 0; i < count; i++) {
    if (offset + 4 > activeLen) return false;
    const size_t topSize = readU32le(activeBuf + offset);
    offset += 4;
    if (topSize == 0 || offset + topSize > activeLen) return false;
    const size_t topOffset = offset;
    offset += topSize;
    if (offset + 4 > activeLen) return false;
    const size_t botSize = readU32le(activeBuf + offset);
    offset += 4;
    if (botSize == 0 || offset + botSize > activeLen) return false;
    const size_t botOffset = offset;
    offset += botSize;
    if (i < MAX_FRAMES) {
      frames[i] = { topOffset, topSize, botOffset, botSize };
      frameCount++;
    }
  }
  return frameCount > 0;
}

// Применяет активный контент после смены (первичная отрисовка).
static void activate() {
  jpegDrawn = false;
  lastFrameMs = 0;
  lastRenderedFrameMs = 0;
  resetFpsStats();
  currentFrame = 0;
  if (activeType == TYPE_MJPEG && !parseMjpeg()) {
    Serial.println("[Content] MJPEG повреждён — игнор");
    activeType = TYPE_NONE;
  } else if (activeType == TYPE_MJPEG_SPLIT && !parseMjpegSplit()) {
    Serial.println("[Content] split-MJPEG повреждён — игнор");
    activeType = TYPE_NONE;
  }
  Serial.printf("[Content] active type=%u len=%u frames=%u fps=%u\n",
                activeType, (unsigned)activeLen, frameCount, fps);
}

// Освобождает текущий активный буфер и принимает новый (вызывается из tick).
static void adopt(uint8_t *buf, size_t len, uint8_t type) {
  if (activeBuf) {
    heap_caps_free(activeBuf);
  }
  activeBuf = buf;
  activeLen = len;
  activeType = type;
  activate();
}

bool begin() {
  if (!FFat.begin(true /* formatOnFail */)) {
    Serial.println("[Content] FFat mount failed");
    return false;
  }
  if (!FFat.exists(CONTENT_PATH)) {
    Serial.println("[Content] нет сохранённого контента");
    return false;
  }
  File f = FFat.open(CONTENT_PATH, FILE_READ);
  if (!f) return false;
  const size_t total = f.size();
  if (total < 2 || total > (size_t)MAX_IMAGE_BYTES + 1) {
    f.close();
    return false;
  }
  const uint8_t type = f.read();           // первый байт — тип
  const size_t len = total - 1;
  uint8_t *buf = (uint8_t *)heap_caps_malloc(len, MALLOC_CAP_SPIRAM);
  if (!buf) {
    f.close();
    return false;
  }
  f.read(buf, len);
  f.close();
  adopt(buf, len, type);
  Serial.printf("[Content] загружено из flash: %u байт\n", (unsigned)len);
  return activeType != TYPE_NONE;
}

// Пишет активный контент во flash: [type] + payload. Вызывается из tick (main task),
// чтобы не блокировать BLE-задачу записью в несколько МБ.
static void persistToFlash(const uint8_t *buf, size_t len, uint8_t type) {
  File f = FFat.open(CONTENT_PATH, FILE_WRITE);
  if (!f) {
    Serial.println("[Content] не удалось открыть файл на запись");
    return;
  }
  f.write(type);
  const size_t written = f.write(buf, len);
  f.close();
  Serial.printf("[Content] во flash записано %u/%u байт\n", (unsigned)written, (unsigned)len);
}

bool store(uint8_t *payload, size_t len, uint8_t type) {
  // Только стейджим буфер (без блокирующего flash-IO в BLE-задаче).
  // Своп, активацию и запись во flash выполнит tick() в loop().
  uint8_t *toFree = nullptr;
  portENTER_CRITICAL(&mux);
  toFree = pendingBuf; // невостребованный предыдущий pending (освободим вне критсекции)
  pendingBuf = payload;
  pendingLen = len;
  pendingType = type;
  hasPending = true;
  portEXIT_CRITICAL(&mux);
  if (toFree) {
    heap_caps_free(toFree); // heap-операции — вне критической секции
  }
  return true;
}

void tick() {
  // 1) Подхватываем новый контент, если есть, и сохраняем его во flash (вне BLE-задачи).
  if (hasPending) {
    portENTER_CRITICAL(&mux);
    uint8_t *buf = pendingBuf;
    const size_t len = pendingLen;
    const uint8_t type = pendingType;
    pendingBuf = nullptr;
    hasPending = false;
    portEXIT_CRITICAL(&mux);
    adopt(buf, len, type);
    persistToFlash(buf, len, type);
  }

  // 2) Рисуем по типу контента.
  if (activeType == TYPE_JPEG) {
    if (!jpegDrawn) {
      const bool ok = display::drawJpeg(activeBuf, activeLen);
      jpegDrawn = true;
      uint32_t openUs = 0, clearUs = 0, jpegUs = 0, drawUs = 0;
      display::frameTimingDetailsMicros(openUs, clearUs, jpegUs, drawUs);
      Serial.printf("[JPEG] open_ms=%lu clear_ms=%lu jpeg_ms=%lu draw_ms=%lu ok=%d\n",
                    openUs / 1000,
                    clearUs / 1000,
                    jpegUs / 1000,
                    drawUs / 1000,
                    ok);
    }
  } else if ((activeType == TYPE_MJPEG || activeType == TYPE_MJPEG_SPLIT) && frameCount > 0) {
    const uint32_t intervalMs = 1000u / (fps ? fps : 10);
    const uint32_t now = millis();
    if (now - lastFrameMs >= intervalMs) {
      lastFrameMs = now;
      const FrameRef fr = frames[currentFrame];
      const uint32_t frameStartMs = millis();
      if (activeType == TYPE_MJPEG_SPLIT) {
        display::drawJpegSplit(activeBuf + fr.offset, fr.size, activeBuf + fr.offset2, fr.size2);
      } else {
        display::drawJpeg(activeBuf + fr.offset, fr.size);
      }
      lastRenderedFrameMs = millis() - frameStartMs;
      currentFrame = (currentFrame + 1) % frameCount;
      reportFps();
    }
  }
}

} // namespace content
