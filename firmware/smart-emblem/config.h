// Конфигурация прошивки Smart Emblem для Waveshare ESP32-S3-Touch-LCD-2.8C.
// Источник истины протокола — ../../docs/ble-protocol.json. Значения UUID/команд
// должны совпадать с ним и с src/shared/config/bleConfig.ts в приложении.
#pragma once

// ───────────────────────── BLE ─────────────────────────
// Имя устройства в эфире (приложение фильтрует по сервису, имя — для списка).
#define BLE_DEVICE_NAME "SmartEmblem-01"

// Настройки производительности BLE для NimBLE-Arduino 2.x.
#define BLE_LOCAL_MTU 517
#define BLE_PREFERRED_DATA_LEN 251
#define BLE_CONN_INTERVAL_MIN 6   // 7.5 мс (единица BLE = 1.25 мс)
#define BLE_CONN_INTERVAL_MAX 12  // 15 мс
#define BLE_CONN_LATENCY 0
#define BLE_CONN_TIMEOUT 200      // 2 c (единица BLE = 10 мс)

// UUID сервиса и характеристик (совпадают с docs/ble-protocol.json).
#define SVC_UUID  "e3b10001-c493-4b21-9a7e-d6c0a358e120"
#define CTRL_UUID "e3b10002-c493-4b21-9a7e-d6c0a358e120" // write + notify (команды/ACK)
#define DATA_UUID "e3b10003-c493-4b21-9a7e-d6c0a358e120" // write-without-response (чанки)

// Команды протокола (control, app -> device).
#define CMD_START          0x01 // [0x01, size:u32le, crc32:u32le, format:u8]
#define CMD_END            0x02 // [0x02]
#define CMD_SET_BRIGHTNESS 0x03 // [0x03, brightness:u8 0..100] — ACK не шлётся

// Формат полезной нагрузки.
#define FMT_JPEG   0x01 // одиночный JPEG-кадр
#define FMT_MJPEG  0x04 // MJPEG-контейнер (зацикленная анимация)

// ACK (device -> app, notify): [0xA0, status].
#define ACK_MARKER     0xA0
#define ACK_OK         0x00 // принято, CRC сошёлся, выведено на дисплей
#define ACK_CRC        0x01 // CRC32 не совпал
#define ACK_SIZE       0x02 // размер не совпал с заявленным в START
#define ACK_FORMAT     0x03 // неподдерживаемый формат
#define ACK_INTERNAL   0x04 // внутренняя ошибка (память/декодирование)

// Защитный предел размера полезной нагрузки, байт. Новая картинка 384x384 JPEG обычно
// меньше legacy 480x480 JPEG; MJPEG-анимация — до ~2 МБ (кап согласован с appConfig.animation).
// Держим запас под двойную буферизацию в PSRAM (старый + новый контент).
#define MAX_IMAGE_BYTES (2 * 1024 * 1024)

// ──────────────────────── Дисплей ───────────────────────
// Круглый дисплей 480x480, драйвер ST7701 по RGB-интерфейсу.
// 0 = дисплей полностью выключен (код GFX не компилируется — для отладки BLE);
// 1 = дисплей включён.
#define ENABLE_DISPLAY 1
// JPEG-декодирование выполняет библиотека JPEGDEC.
#define LCD_WIDTH  480
#define LCD_HEIGHT 480
// Новый активный контент занимает 80% радиуса/диаметра: 384x384 по центру 480x480.
#define LCD_ACTIVE_SIZE   384
#define LCD_ACTIVE_OFFSET 48
// 1 = копировать только круг внутри 384x384; 0 = debug: копировать весь квадрат 384x384.
#define DISPLAY_ACTIVE_MASK_CIRCLE 1

// RGB-сигналы (прямые GPIO).
#define PIN_DE    40
#define PIN_VSYNC 39
#define PIN_HSYNC 38
#define PIN_PCLK  41
#define PIN_BL     6 // подсветка (PWM/он-офф)

// Данные RGB (порядок может потребовать инверсии — см. README).
#define PINS_R 46, 3, 8, 18, 17       // R1..R5
#define PINS_G 14, 13, 12, 11, 10, 9  // G0..G5
#define PINS_B 5, 45, 48, 47, 21      // B1..B5

// Программный SPI для отправки init-команд ST7701 (CS — на расширителе).
#define PIN_SPI_SCK 2
#define PIN_SPI_SDA 1

// I2C-расширитель PCA9554: CS и RESET дисплея заведены сюда.
#define I2C_SDA 15
#define I2C_SCL  7
#define PCA9554_ADDR 0x20
#define PCA_BIT_LCD_RST 0 // EXIO0 — reset дисплея
#define PCA_BIT_LCD_CS  2 // EXIO2 — chip-select для init-SPI
