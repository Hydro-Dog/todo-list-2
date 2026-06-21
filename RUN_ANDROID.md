# Запуск и отладка на Android-смартфоне (macOS)

Пошаговая инструкция: от установки инструментов до приложения на телефоне с hot reload.

> **Почему именно так.** Приложение использует нативный модуль `react-native-ble-plx` (BLE),
> поэтому **Expo Go не подойдёт** — нужен собственный **dev client** (сборка с нативным кодом).
> Первый запуск собирает dev client (`npx expo run:android`), дальше — быстрый цикл через `expo start`.

> **Почему Android, а не iOS.** На Android нет подписи, аккаунта и 7-дневного «протухания» сборки —
> для итеративной отладки это заметно проще, чем бесплатная подпись iOS.

---

## Шаг 0. Установить Android Studio

Если ещё не установлена — скачать `.dmg` с https://developer.android.com/studio
и перетащить **Android Studio** в `Applications`.

При первом запуске пройти **Setup Wizard**:

- выбрать вариант **Standard**;
- принять лицензии;
- дождаться, пока он скачает **Android SDK + platform-tools (`adb`) + эмулятор** (несколько ГБ).

⚠️ Без Setup Wizard `adb` и SDK не появятся — сама установка приложения их не приносит.

## Шаг 1. Проверить, что SDK встал

```bash
ls ~/Library/Android/sdk/platform-tools/adb
```

Должен показать путь (не «No such file»).

## Шаг 2. Прописать переменные окружения (zsh)

```bash

cat >> ~/.zshrc <<'EOF'

# Android SDK
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$PATH:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator"
EOF
source ~/.zshrc
adb version          # должна показаться версия adb

echo 'export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"' >> ~/.zshrc
echo 'export PATH="$JAVA_HOME/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc

java --version # должна показаться версия java
```


> Java отдельно ставить не нужно — Android Studio приносит свой JDK.
> Если `npx expo run:android` ругнётся на Java, добавить в `~/.zshrc`:
> `export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"` и `source ~/.zshrc`.

## Шаг 3. Подготовить телефон

1. Настройки → **О телефоне** → 7 раз тапнуть «Номер сборки» (включит режим разработчика).
2. Настройки → **Для разработчиков** → включить **Отладка по USB**.
3. Подключить телефон кабелем к Mac, на экране телефона подтвердить **«Доверять этому компьютеру»**.

```bash
adb devices          # телефон должен появиться в списке со статусом "device"
```

## Шаг 4. Собрать и поставить приложение (первый раз, ~5–10 мин)

```bash
cd /Users/vladislavbabaev/Documents/work/bmw-led-lable
npx expo run:android --device
```

Команда соберёт нативный dev client, установит его на телефон и запустит Metro.
Приложение откроется автоматически.

## Шаг 5. Дальнейший цикл отладки (без пересборки)

```bash
npx expo start       # открыть приложение на телефоне → правки подтягиваются мгновенно
```

- **Dev Menu**: потрясти телефон → Reload / Debug / Performance monitor.
- **Логи**: `console.log` (включая логи транспорта `[BleTransport] START/END…`) идут в терминал с Metro.
- Пересобирать `npx expo run:android` нужно только если менялись `app.json` или нативные модули.

---

## Частые проблемы


| Симптом                                                                             | Решение                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `adb: command not found`                                                                   | Не выполнен Шаг 2 (переменные окружения) или не пройден Setup Wizard (Шаг 0).                                                                                                                                          |
| `adb devices` пустой                                                                 | Проверить кабель (не «только зарядка»), включена ли «Отладка по USB», подтверждён ли запрос доверия на телефоне.                                                             |
| Ошибка про Java / JDK                                                             | Прописать`JAVA_HOME` на JDK из Android Studio (см. примечание в Шаге 2).                                                                                                                                                                |
| `SDK location not found`                                                                   | Не задан`ANDROID_HOME` — повторить Шаг 2 и `source ~/.zshrc`.                                                                                                                                                                                    |
| Приложение собралось, но BLE не находит устройство | Это ожидаемо: по умолчанию боевой BLE (`useMockTransport: false`), а прошивки/устройства пока нет — сканировать нечего. Чтобы отладить UI-флоу без железа, временно поставьте `useMockTransport: true` в `src/shared/config/appConfig.ts`. |

## Отладка без телефона (эмулятор)

Для отладки UI телефон не обязателен (BLE в эмуляторе недоступен, понадобится mock):

1. Android Studio → **Virtual Device Manager** → **Create Device** (напр. Pixel 7, образ API 34).
2. Запустить эмулятор кнопкой ▶.
3. `npx expo run:android` (без `--device`).

⚠️ В эмуляторе нет Bluetooth-радио — реальный BLE не проверить. Для UI-флоу
включите mock: `appConfig.useMockTransport = true`.
