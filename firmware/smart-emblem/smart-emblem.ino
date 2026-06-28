// ─────────────────────────────────────────────────────────────────────────
// Smart Emblem — прошивка для Waveshare ESP32-S3-Touch-LCD-2.8C (480x480 ST7701).
//
// Принимает изображение от мобильного приложения по BLE согласно
// ../../docs/ble-protocol.json: START → чанки JPEG → END, проверяет размер и
// CRC32, декодирует JPEG, выводит на круглый дисплей и отвечает ACK.
//
// Библиотеки (Arduino IDE → Library Manager):
//   • NimBLE-Arduino        (h2zero)            — BLE GATT-сервер
//   • GFX Library for Arduino (moononournation) — дисплей ST7701/RGB
//   • JPEGDEC               (bitbank2)          — декодирование JPEG
// Подробности сборки и прошивки — в README.md рядом.
// ─────────────────────────────────────────────────────────────────────────
#include <NimBLEDevice.h>
#include "esp_heap_caps.h"

#include "config.h"
#include "crc32.h"
#include "display.h"
#include "content.h"

// ─────────────── Состояние приёма изображения ───────────────
// START/чанки/END приходят последовательно в задаче BLE-хоста, поэтому отдельная
// синхронизация не нужна. Буфер держим в PSRAM (8 МБ на плате).
static uint8_t *imgBuffer = nullptr;  // буфер полезной нагрузки в PSRAM
static size_t   imgCapacity = 0;      // выделенный размер
static size_t   imgExpected = 0;      // размер из START
static size_t   imgReceived = 0;      // сколько байт принято
static uint32_t imgExpectedCrc = 0;   // CRC32 из START
static uint8_t  imgFormat = 0;        // формат из START
static bool     receiving = false;    // идёт приём (после START)
static bool     overflow = false;     // пришло больше, чем заявлено

static NimBLECharacteristic *ctrlChar = nullptr; // для отправки ACK (notify)
static NimBLEServer *g_server = nullptr;         // сервер нужен для NimBLE 2.x PHY/MTU diagnostics
static uint16_t g_connHandle = BLE_HS_CONN_HANDLE_NONE; // активное соединение (для чтения PHY)
static uint16_t g_peerMtu = 23;                 // реально согласованный ATT MTU
static uint32_t g_transferStartMs = 0;          // начало текущей BLE-заливки

static const char *phyName(uint8_t phy) {
  switch (phy) {
    case BLE_GAP_LE_PHY_1M: return "1M";
    case BLE_GAP_LE_PHY_2M: return "2M";
    case BLE_GAP_LE_PHY_CODED: return "Coded";
    default: return "unknown";
  }
}

static void logConnParams(const char *tag, NimBLEConnInfo &connInfo) {
  const uint32_t intervalX100 = (uint32_t)connInfo.getConnInterval() * 125u;
  Serial.printf("[BLE] %s conn_interval=%lu.%02lums latency=%u timeout=%ums mtu=%u\n",
                tag,
                intervalX100 / 100,
                intervalX100 % 100,
                connInfo.getConnLatency(),
                connInfo.getConnTimeout() * 10,
                connInfo.getMTU());
}

// Логирует текущий LE PHY соединения.
static void logCurrentPhy(const char *tag) {
  if (!g_server || g_connHandle == BLE_HS_CONN_HANDLE_NONE) return;
  uint8_t txPhy = 0, rxPhy = 0;
  if (g_server->getPhy(g_connHandle, &txPhy, &rxPhy)) {
    Serial.printf("[BLE] %s phy tx=%s rx=%s\n", tag, phyName(txPhy), phyName(rxPhy));
  }
}

static void logTransferStats() {
  const uint32_t elapsedMs = millis() - g_transferStartMs;
  uint8_t txPhy = 0, rxPhy = 0;
  if (g_server && g_connHandle != BLE_HS_CONN_HANDLE_NONE) {
    g_server->getPhy(g_connHandle, &txPhy, &rxPhy);
    const uint16_t peerMtu = g_server->getPeerMTU(g_connHandle);
    if (peerMtu != 0) {
      g_peerMtu = peerMtu;
    }
  }
  const uint32_t kbpsX10 = elapsedMs > 0 ? (uint32_t)(((uint64_t)imgReceived * 80u) / elapsedMs) : 0;
  Serial.printf("[BLE] transfer_ms=%lu bytes=%u kbps=%lu.%01lu mtu=%u phy=%s/%s\n",
                elapsedMs,
                (unsigned)imgReceived,
                kbpsX10 / 10,
                kbpsX10 % 10,
                g_peerMtu,
                phyName(txPhy),
                phyName(rxPhy));
}

// Освобождает буфер и сбрасывает состояние приёма.
static void resetReception() {
  if (imgBuffer) {
    heap_caps_free(imgBuffer);
    imgBuffer = nullptr;
  }
  imgCapacity = imgExpected = imgReceived = 0;
  imgExpectedCrc = 0;
  imgFormat = 0;
  receiving = false;
  overflow = false;
  g_transferStartMs = 0;
}

// Отправляет приложению ACK [0xA0, status] через notify.
static void sendAck(uint8_t status) {
  uint8_t ack[2] = {ACK_MARKER, status};
  ctrlChar->setValue(ack, sizeof(ack));
  ctrlChar->notify();
  Serial.printf("[ACK] status=0x%02X\n", status);
}

// Достаёт u32 little-endian из буфера.
static uint32_t readU32le(const uint8_t *p) {
  return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

// ─────────────── Обработка команды START ───────────────
// Пакет: [0x01, size:u32le, crc32:u32le, format:u8] = 10 байт.
static void handleStart(const uint8_t *data, size_t len) {
  if (len < 10) {
    sendAck(ACK_INTERNAL);
    return;
  }
  resetReception(); // любой START сбрасывает незавершённую передачу

  imgExpected    = readU32le(data + 1);
  imgExpectedCrc = readU32le(data + 5);
  imgFormat      = data[9];

  Serial.printf("[START] size=%u crc=0x%08X fmt=0x%02X\n",
                (unsigned)imgExpected, imgExpectedCrc, imgFormat);
  logCurrentPhy("START"); // реальный PHY на момент заливки (2M => вдвое быстрее)

  if (imgFormat != FMT_JPEG && imgFormat != FMT_MJPEG && imgFormat != FMT_MJPEG_SPLIT) {
    sendAck(ACK_FORMAT);
    return;
  }
  if (imgExpected == 0 || imgExpected > MAX_IMAGE_BYTES) {
    sendAck(ACK_SIZE);
    return;
  }

  // Буфер в PSRAM.
  imgBuffer = (uint8_t *)heap_caps_malloc(imgExpected, MALLOC_CAP_SPIRAM);
  if (!imgBuffer) {
    Serial.println("[START] PSRAM malloc failed");
    sendAck(ACK_INTERNAL);
    return;
  }
  imgCapacity = imgExpected;
  imgReceived = 0;
  receiving = true;
  g_transferStartMs = millis();
  // ACK на START не шлём — приложение ждёт ACK только после END.
}

// ─────────────── Обработка чанка данных ───────────────
static void handleDataChunk(const uint8_t *data, size_t len) {
  if (!receiving || !imgBuffer) {
    return; // данные вне сессии — игнорируем
  }
  if (imgReceived + len > imgCapacity) {
    overflow = true; // переполнение зафиксируем и ответим на END
    return;
  }
  memcpy(imgBuffer + imgReceived, data, len);
  imgReceived += len;
}

// ─────────────── Обработка команды END ───────────────
static void handleEnd() {
  Serial.printf("[END] received=%u/%u\n", (unsigned)imgReceived, (unsigned)imgExpected);

  if (!receiving || !imgBuffer) {
    sendAck(ACK_INTERNAL);
    return;
  }
  if (overflow || imgReceived != imgExpected) {
    logTransferStats();
    sendAck(ACK_SIZE);
    resetReception();
    return;
  }

  const uint32_t crc = crc32_ieee(imgBuffer, imgReceived);
  if (crc != imgExpectedCrc) {
    Serial.printf("[END] CRC mismatch: got 0x%08X want 0x%08X\n", crc, imgExpectedCrc);
    logTransferStats();
    sendAck(ACK_CRC);
    resetReception();
    return;
  }

  logTransferStats();

  // Сохраняем во flash и делаем активным. content::store ПЕРЕНИМАЕТ буфер —
  // обнуляем imgBuffer, чтобы resetReception его не освободил. Отрисовка/прокрутка
  // произойдёт в content::tick() (loop), вне BLE-задачи.
  uint8_t type = content::TYPE_JPEG;
  if (imgFormat == FMT_MJPEG) type = content::TYPE_MJPEG;
  else if (imgFormat == FMT_MJPEG_SPLIT) type = content::TYPE_MJPEG_SPLIT;
  const bool ok = content::store(imgBuffer, imgReceived, type);
  if (ok) {
    imgBuffer = nullptr; // владение передано content
  }
  sendAck(ok ? ACK_OK : ACK_INTERNAL);
  resetReception();
}

// ─────────────── Обработка команды SET_BRIGHTNESS ───────────────
// Пакет: [0x03, brightness:u8 0..100]. ACK не отправляется (живой регулятор).
static void handleSetBrightness(const uint8_t *data, size_t len) {
  if (len < 2) {
    return;
  }
  uint8_t level = data[1];
  if (level > 100) level = 100;
  Serial.printf("[Brightness] level=%u\n", level);
  display::setBrightness(level);
}

// ─────────────── BLE-колбэки (API NimBLE-Arduino 2.x) ───────────────
class CtrlCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *c, NimBLEConnInfo &connInfo) override {
    const NimBLEAttValue v = c->getValue();
    if (v.size() == 0) return;
    const uint8_t *data = v.data();
    switch (data[0]) {
      case CMD_START:          handleStart(data, v.size());         break;
      case CMD_END:            handleEnd();                         break;
      case CMD_SET_BRIGHTNESS: handleSetBrightness(data, v.size()); break;
      default: break;
    }
  }
};

class DataCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *c, NimBLEConnInfo &connInfo) override {
    const NimBLEAttValue v = c->getValue();
    handleDataChunk(v.data(), v.size());
  }
};

class ServerCallbacks : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer *server, NimBLEConnInfo &connInfo) override {
    g_server = server;
    g_connHandle = connInfo.getConnHandle();
    g_peerMtu = connInfo.getMTU();
    logConnParams("connected", connInfo);

    // NimBLE-Arduino 2.x API: per-connection request for 2M PHY, DLE and fast params.
    const bool phyOk = server->updatePhy(
        g_connHandle, BLE_GAP_LE_PHY_2M_MASK, BLE_GAP_LE_PHY_2M_MASK, 0);
    server->setDataLen(g_connHandle, BLE_PREFERRED_DATA_LEN);
    server->updateConnParams(
        g_connHandle,
        BLE_CONN_INTERVAL_MIN,
        BLE_CONN_INTERVAL_MAX,
        BLE_CONN_LATENCY,
        BLE_CONN_TIMEOUT);
    Serial.printf("[BLE] request phy=2M ok=%d data_len=%u conn_interval=%u..%u latency=%u timeout=%u\n",
                  phyOk,
                  BLE_PREFERRED_DATA_LEN,
                  BLE_CONN_INTERVAL_MIN,
                  BLE_CONN_INTERVAL_MAX,
                  BLE_CONN_LATENCY,
                  BLE_CONN_TIMEOUT);
    logCurrentPhy("connect");
  }
  void onDisconnect(NimBLEServer *, NimBLEConnInfo &, int reason) override {
    Serial.printf("[BLE] disconnected (reason=%d)\n", reason);
    g_connHandle = BLE_HS_CONN_HANDLE_NONE;
    g_peerMtu = 23;
    resetReception();
    NimBLEDevice::startAdvertising(); // снова доступны для подключения
  }
  void onMTUChange(uint16_t MTU, NimBLEConnInfo &connInfo) override {
    g_peerMtu = MTU;
    Serial.printf("[BLE] mtu=%u conn_handle=%u\n", MTU, connInfo.getConnHandle());
  }
  void onConnParamsUpdate(NimBLEConnInfo &connInfo) override {
    logConnParams("params", connInfo);
  }
  void onPhyUpdate(NimBLEConnInfo &, uint8_t txPhy, uint8_t rxPhy) override {
    Serial.printf("[BLE] phy tx=%s rx=%s\n", phyName(txPhy), phyName(rxPhy));
  }
};

// ─────────────── setup / loop ───────────────
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\n[Smart Emblem] boot");
  // Свободная память для подбора MAX_IMAGE_BYTES (пик PSRAM = 2×бюджет + фреймбуферы + heap).
  Serial.printf("[Mem] PSRAM free=%u KB, internal free=%u KB\n",
                (unsigned)(heap_caps_get_free_size(MALLOC_CAP_SPIRAM) / 1024),
                (unsigned)(heap_caps_get_free_size(MALLOC_CAP_INTERNAL) / 1024));

  if (!display::begin()) {
    Serial.println("[Display] init FAILED — проверьте подключение/тайминги (README)");
  } else if (content::begin()) {
    // Есть сохранённый контент во flash — он покажется/закрутится в loop (content::tick).
    Serial.println("[Content] восстановлен из flash");
  } else {
    display::showSplash(); // контента нет — стартовая заставка
  }

  // BLE GATT-сервер.
  NimBLEDevice::init(BLE_DEVICE_NAME);
  const bool mtuOk = NimBLEDevice::setMTU(BLE_LOCAL_MTU); // локальный максимум ATT MTU
  Serial.printf("[BLE] local_mtu=%u set_ok=%d\n", NimBLEDevice::getMTU(), mtuOk);
  // Предпочитать LE 2M PHY по умолчанию (NimBLE-аналог esp_ble_gap_set_preferred_default_phy).
  // На телефоне с BT5/2M это ~вдвое ускоряет передачу; иначе безопасный откат на 1M.
  const bool phyOk = NimBLEDevice::setDefaultPhy(BLE_GAP_LE_PHY_2M_MASK, BLE_GAP_LE_PHY_2M_MASK);
  Serial.printf("[BLE] setDefaultPhy(2M) ok=%d\n", phyOk);

  NimBLEServer *server = NimBLEDevice::createServer();
  g_server = server;
  server->setCallbacks(new ServerCallbacks());

  NimBLEService *svc = server->createService(SVC_UUID);

  ctrlChar = svc->createCharacteristic(
      CTRL_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::NOTIFY);
  ctrlChar->setCallbacks(new CtrlCallbacks());

  NimBLECharacteristic *dataChar = svc->createCharacteristic(
      DATA_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
  dataChar->setCallbacks(new DataCallbacks());

  svc->start();

  NimBLEAdvertising *adv = NimBLEDevice::getAdvertising();
  adv->addServiceUUID(SVC_UUID);      // приложение сканирует по этому UUID
  adv->setName(BLE_DEVICE_NAME);      // имя в эфире
  adv->enableScanResponse(true);      // имя уедет в scan response (API 2.x)
  adv->start();

  Serial.println("[BLE] advertising as " BLE_DEVICE_NAME);
}

void loop() {
  // Приём — в BLE-колбэках. Здесь крутим контент: картинку рисуем один раз,
  // анимацию прокручиваем по расписанию fps (content сам гейтит по времени).
  content::tick();
  delay(5);
}
