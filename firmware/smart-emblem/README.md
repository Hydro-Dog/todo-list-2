# Прошивка Smart Emblem (ESP32-S3-Touch-LCD-2.8C)

Прошивка для платы **Waveshare ESP32-S3-Touch-LCD-2.8C** (круглый дисплей 480×480,
драйвер ST7701). Принимает изображение от мобильного приложения по BLE, проверяет
целостность, декодирует JPEG и выводит на экран.

Протокол полностью соответствует [`../../docs/ble-protocol.json`](../../docs/ble-protocol.json):
`START` (размер + CRC32 + формат) → чанки JPEG в характеристику данных → `END` →
устройство отвечает `ACK [0xA0, status]`.

> 📌 Для новичка: «прошить» = собрать программу в Arduino IDE и залить по USB-C.
> Пайка не нужна, кнопки зажимать не нужно (на плате авто-загрузка).

---

## Что понадобится

- Плата Waveshare **ESP32-S3-Touch-LCD-2.8C** и кабель **USB-C**.
- **Arduino IDE 2.x** (https://www.arduino.cc/en/software).
- macOS: драйвер **CH343** (USB-UART), чтобы Mac увидел плату как порт. Ищите
  «CH343SER mac» у WCH/Waveshare. После установки плата появится как `/dev/cu.wchusbserial*`.

## Шаг 1. Поддержка ESP32 в Arduino IDE

1. *Settings → Additional boards manager URLs* → добавить:
   `https://espressif.github.io/arduino-esp32/package_esp32_index.json`
2. *Boards Manager* (иконка платы слева) → найти **esp32 by Espressif** → установить
   (версия 3.x).

## Шаг 2. Установить библиотеки

*Library Manager* (иконка книг слева) → установить:

| Библиотека | Автор | Версия |
|---|---|---|
| **NimBLE-Arduino** | h2zero | **2.x** (тестировано 2.5.0; важно — см. ниже) |
| **GFX Library for Arduino** | moononournation | актуальная |
| **JPEGDEC** | bitbank2 | актуальная (фоллбэк-декодер) |
| **esp_new_jpeg** | Espressif (vendored) | из репозитория, см. ниже |

> **esp_new_jpeg** (S3-оптимизированный JPEG-декодер) — НЕ в Library Manager. Он
> завендорен в репозитории: [`firmware/libraries/esp_new_jpeg`](../libraries/esp_new_jpeg)
> (прекомпилированный `src/esp32s3/libesp_new_jpeg.a` + заголовки из
> [esp-adf-libs](https://github.com/espressif/esp-adf-libs/tree/master/esp_new_jpeg)).
> Чтобы Arduino IDE его нашла — положите/симлинкните в sketchbook:
> ```bash
> ln -sfn "$(pwd)/firmware/libraries/esp_new_jpeg" ~/Documents/Arduino/libraries/esp_new_jpeg
> ```
> Проверено: линкуется с ядром Arduino-ESP32 **3.3.10** (ABI совместим). Лицензия —
> Espressif (esp-adf-libs, для применения на чипах Espressif).

> ⚠️ **Версия NimBLE должна соответствовать версии ядра Arduino-ESP32:**
> - ядро **3.x** (ESP-IDF 5.x, современное) → **NimBLE-Arduino 2.x**;
> - ядро **2.x** (старое) → NimBLE-Arduino 1.4.x.
>
> Код написан под **NimBLE 2.x** (колбэки `onWrite(NimBLECharacteristic*, NimBLEConnInfo&)`).
> Если поставить 1.4.x на ядро 3.x — будет краш при `NimBLEDevice::init()`
> (`MAGIC fadebead VERSION …` + Guru Meditation: несовпадение версии BT-контроллера).
> Версию ядра видно в *Boards Manager → esp32*.

## Шаг 3. Настройки платы

Открыть `smart-emblem.ino`. Меню *Tools* → выставить:

- **Board:** `ESP32S3 Dev Module`
- **PSRAM:** `OPI PSRAM` ← обязательно (буфер изображения живёт в PSRAM)
- **Flash Size:** `16MB (128Mb)`
- **Partition Scheme:** `16M Flash (3MB APP/9.9MB FATFS)` ← обязательно с **FATFS**:
  контент (картинка/анимация) хранится во flash через `FFat` и переживает перезагрузку.
  Схемы без FATFS (напр. Huge APP/SPIFFS) не подойдут — `FFat.begin` не смонтируется.
- **USB CDC On Boot:** `Enabled` (чтобы работал Serial Monitor по USB-C)
- **Upload Speed:** `921600`
- **Port:** ваш `/dev/cu.wchusbserial*`

## Шаг 4. Прошить

1. Подключить плату по USB-C.
2. Нажать **Upload** (стрелка вправо). Первая сборка идёт несколько минут.
3. Открыть **Serial Monitor** (115200). Должно появиться:
   ```
   [Smart Emblem] boot
   [BLE] advertising as SmartEmblem-01
   ```
   Экран станет чёрным — устройство готово принимать изображение.

## Шаг 5. Проверка с приложением

1. В приложении убедиться, что боевой BLE включён
   (`src/shared/config/appConfig.ts → useMockTransport: false` — это значение по умолчанию).
2. Экран **Device → Scan** → в списке появится **SmartEmblem-01** → подключиться.
3. Открыть картинку → **Send to device**. В Serial Monitor пойдёт:
   ```
   [BLE] connected
   [START] size=… crc=0x… fmt=0x01
   [END] received=…/…
   [ACK] status=0x00
   ```
   Картинка появится на круглом экране, приложение покажет «успех».

---

## Производительность: BLE 2M PHY и JPEG-декод

### BLE 2M PHY + MTU (ускорение передачи)
- Прошивка запрашивает **LE 2M PHY**: `NimBLEDevice::setDefaultPhy(2M,2M)` в `setup()` и
  per-connection `ble_gap_set_prefered_le_phy(...)` в `onConnect`. На телефоне с **BT5/2M**
  это примерно **×2** к скорости заливки. Это лишь *предпочтение*: телефон без 2M
  безопасно остаётся на 1M, связь не рвётся.
- MTU: `setMTU(517)` (максимум ATT). Реально согласованный MTU логируется через `onMTUChange`.
- В Serial во время передачи:
  ```
  [BLE] setDefaultPhy(2M) ok=1
  [BLE] connected, mtu=…
  [BLE] request 2M PHY rc=0
  [BLE] mtu=…              ← согласованный ATT MTU
  [START] … / [BLE] START phy tx=2M rx=2M   ← 2 = 2M PHY во время заливки
  ```
  Если `phy tx=1M` — телефон/связь без 2M (скорость как раньше, но всё работает).

### JPEG-декодер: esp_new_jpeg (по умолчанию) ↔ JPEGDEC (фоллбэк)
- Флаг `USE_ESP_NEW_JPEG` в `config.h` (1 = esp_new_jpeg, 0 = JPEGDEC).
- **esp_new_jpeg** — S3-оптимизированный декодер из esp-adf-libs (см. установку библиотеки
  выше). Декод одного кадра логируется: `[JPEG] decode_ms=…`; для анимации — в строке
  `[Player] fps=… decode=…ms draw=…ms`. Сравните `decode_ms` с фоллбэком, чтобы оценить выигрыш.
- Если `esp_new_jpeg` **не слинкуется** на другой версии ядра (ABI) — поставьте
  `USE_ESP_NEW_JPEG 0` (вернётся JPEGDEC), и зафиксируйте версию ядра. На **3.3.10** линкуется.
- Потолок софт-декода S3 ~50мс/кадр (≈20fps на 480×480) фундаментален; аппаратный JPEG —
  только у ESP32-P4.

---

## Что финально, а что тюнится на железе

- ✅ **Финально и проверяемо логически:** BLE-сервис/характеристики, разбор
  `START/чанки/END`, проверка размера и **CRC32** (бит-в-бит как в приложении),
  ACK-коды, декодирование JPEG. Эта часть железо-независима.
- 🔧 **Может потребовать подстройки на вашей плате** — слой дисплея в
  [`display.cpp`](display.cpp). Распиновка взята из открытых конфигов этой модели,
  но ревизии/тайминги бывают разными.

### Если экран чёрный или картинка искажена

Меняйте по одному параметру в `display.cpp` и перепрошивайте:

1. **Чёрный экран, BLE работает, ACK=0x00 приходит** — дело в дисплее, не в протоколе.
   CS/RESET дисплея идут через расширитель PCA9554, поэтому init-команды шлются шиной
   `Arduino_XCA9554SWSPI` (адрес `PCA9554_ADDR=0x20` в `config.h` — если экспандер на
   другом адресе, init не дойдёт). Как фоллбэк — залейте **официальное demo Waveshare**
   для этой платы и убедитесь, что экран в принципе оживает.
2. **Init-таблица ST7701:** заменить `st7701_type1_init_operations` на
   `st7701_type2_init_operations` … `type9` (перебором) — главный подозреваемый.
3. **Тайминги RGB:** подправить front/back porch и `prefer_speed` (12–16 МГц) в
   конструкторе `Arduino_ESP32RGBPanel`.
4. **Подсветка:** если экран совсем тёмный (нет свечения) — проверить `PIN_BL` (GPIO6).
4. **Цвета инвертированы (R↔B):** в `drawJpeg` сменить `RGB565_BIG_ENDIAN` на
   `RGB565_LITTLE_ENDIAN`.
5. **Изображение смещено по кругу/зеркально:** поменять `rotation` (0..3) в
   `Arduino_RGB_Display` или порядок пинов `PINS_R/PINS_B` в `config.h`.

> Когда плата будет у вас в руках — пришлите вывод Serial Monitor и фото экрана,
> помогу довести параметры дисплея.

### Если приложение не находит устройство

- Проверьте Serial Monitor: есть ли строка `[BLE] advertising…`.
- На телефоне включён Bluetooth, выданы разрешения приложению.
- Это BLE: устройство видно только из приложения (фильтр по сервису), в системном
  списке Bluetooth телефона его может не быть — это нормально.

## Структура

```
firmware/smart-emblem/
  smart-emblem.ino   # BLE-сервер + стейт-машина протокола (START/чанки/END/ACK)
  config.h           # пины, UUID, команды, ACK-коды
  crc32.h            # CRC32 (как в приложении)
  display.h/.cpp     # ST7701 480x480 через PCA9554 + декод/вывод JPEG
  README.md          # этот файл
```
