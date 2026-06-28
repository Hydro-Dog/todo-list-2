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
static uint16_t g_connHandle = BLE_HS_CONN_HANDLE_NONE; // активное соединение (для чтения PHY)

// Логирует текущий LE PHY соединения (1 = 1M, 2 = 2M, 3 = Coded).
static void logCurrentPhy(const char *tag) {
  if (g_connHandle == BLE_HS_CONN_HANDLE_NONE) return;
  uint8_t txPhy = 0, rxPhy = 0;
  if (ble_gap_read_le_phy(g_connHandle, &txPhy, &rxPhy) == 0) {
    Serial.printf("[BLE] %s phy tx=%uM rx=%uM\n", tag, txPhy, rxPhy);
  }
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

  if (imgFormat != FMT_JPEG && imgFormat != FMT_MJPEG) {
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
    sendAck(ACK_SIZE);
    resetReception();
    return;
  }

  const uint32_t crc = crc32_ieee(imgBuffer, imgReceived);
  if (crc != imgExpectedCrc) {
    Serial.printf("[END] CRC mismatch: got 0x%08X want 0x%08X\n", crc, imgExpectedCrc);
    sendAck(ACK_CRC);
    resetReception();
    return;
  }

  // Сохраняем во flash и делаем активным. content::store ПЕРЕНИМАЕТ буфер —
  // обнуляем imgBuffer, чтобы resetReception его не освободил. Отрисовка/прокрутка
  // произойдёт в content::tick() (loop), вне BLE-задачи.
  const uint8_t type = (imgFormat == FMT_MJPEG) ? content::TYPE_MJPEG : content::TYPE_JPEG;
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
  void onConnect(NimBLEServer *, NimBLEConnInfo &connInfo) override {
    g_connHandle = connInfo.getConnHandle();
    Serial.printf("[BLE] connected, mtu=%u\n", connInfo.getMTU());
    // Запрашиваем 2M PHY на этом соединении (preference: если телефон без BT5 —
    // безопасно останется 1M, связь не рвётся). Реальный PHY смотрим на START.
    const int rc = ble_gap_set_prefered_le_phy(
        g_connHandle, BLE_GAP_LE_PHY_2M_MASK, BLE_GAP_LE_PHY_2M_MASK, 0);
    Serial.printf("[BLE] request 2M PHY rc=%d\n", rc);
    logCurrentPhy("connect");
  }
  void onDisconnect(NimBLEServer *, NimBLEConnInfo &, int reason) override {
    Serial.printf("[BLE] disconnected (reason=%d)\n", reason);
    g_connHandle = BLE_HS_CONN_HANDLE_NONE;
    resetReception();
    NimBLEDevice::startAdvertising(); // снова доступны для подключения
  }
  void onMTUChange(uint16_t MTU, NimBLEConnInfo &) override {
    Serial.printf("[BLE] mtu=%u\n", MTU); // реально согласованный ATT MTU
  }
};

// ─────────────── setup / loop ───────────────
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("\n[Smart Emblem] boot");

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
  NimBLEDevice::setMTU(517); // запрашиваем крупный MTU (чанки до ~509 байт)
  // Предпочитать LE 2M PHY по умолчанию (NimBLE-аналог esp_ble_gap_set_preferred_default_phy).
  // На телефоне с BT5/2M это ~вдвое ускоряет передачу; иначе безопасный откат на 1M.
  const bool phyOk = NimBLEDevice::setDefaultPhy(BLE_GAP_LE_PHY_2M_MASK, BLE_GAP_LE_PHY_2M_MASK);
  Serial.printf("[BLE] setDefaultPhy(2M) ok=%d\n", phyOk);

  NimBLEServer *server = NimBLEDevice::createServer();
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
