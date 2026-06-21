# Roadmap — Smart Emblem App

Мобильное приложение (iOS/Android, React Native + Expo Dev Client) для управления круглым
smart emblem display на базе ESP32-S3 (480×480). Этапы разработки MVP и план развития.

## Этап 1. Каркас проекта — ✅ готово

- Expo SDK 56 + TypeScript (strict), Expo Dev Client (Expo Go не подходит — нужен нативный BLE).
- Зависимости: zustand, react-navigation (native-stack), expo-image-picker,
  expo-image-manipulator, expo-file-system, AsyncStorage, react-native-ble-plx, buffer.
- `app.json`: config-плагины ble-plx и image-picker с текстами разрешений, bundle id.
- Алиас `@/* → src/*`, структура `src/app | screens | features | shared`.

## Этап 2. Документация и соглашения — ✅ готово

- `AGENTS.md` — правила архитектуры и кода (адаптация из seller-app под RN).
- `.agents/skills/*` — скиллы агентов (feature-implementation, bug-investigation,
  test-generation, architecture-review, pr-review), адаптированы под RN.
- `docs/ble-protocol.json` — машиночитаемая спека BLE-протокола (источник истины для прошивки).

## Этап 3. Ядро домена и shared-сервисы — ✅ готово

- Типы: `ImageAsset`, `TransferStatus`, `DeviceTransport(+WithScan)`, `DeviceInfo`.
- Конфиги: `appConfig` (480×480, JPEG-качество, флаг отладочного мока), `bleConfig` (UUID, MTU, таймауты).
- Утилиты: `crc32`, `binary` (u32le/base64), `id`, `format`.
- `fileStorageService` — постоянное хранилище файлов (expo-file-system, новый File/Directory API).
- `imageProcessingService` — кроп по центру + resize 480×480 + JPEG.

## Этап 4. Библиотека изображений — ✅ готово

- `imageMetadataRepository` — CRUD метаданных в AsyncStorage.
- `imageLibraryService` — сценарий: галерея → подготовка → сохранение → метаданные.
- `imageLibraryStore` (zustand) — список, выбор, добавление, удаление, ошибки.

## Этап 5. Транспорт до устройства — ✅ готово

- `transferProtocol` — пакеты START/END/ACK, нарезка чанков (по `docs/ble-protocol.json`).
- `BleDeviceTransport` — ble-plx: разрешения Android, скан по сервису, MTU 512,
  запись чанков, ожидание ACK, прогресс, логирование payload.
- `MockDeviceTransport` — отладочная заглушка (включается `appConfig.useMockTransport`):
  реальные чтение файла и CRC, имитация скана/подключения/прогресса.
- `transferStore` (zustand) — статус (`idle/preparing/sending/success/error`),
  прогресс 0–100, скан/подключение.

## Этап 6. UI и навигация — ✅ готово

- Навигация: `ImageLibrary → ImagePreview / DeviceConnection` (native-stack, тёмная тема).
- Экран библиотеки: грид карточек с круглыми превью, добавление, удаление с подтверждением,
  индикатор подключения в шапке.
- Экран предпросмотра: круглое превью «как на устройстве», метаданные,
  «Send to device» + прогресс-бар + статусы успеха/ошибки.
- Экран устройства: сканирование, список найденных, подключение/отключение.

## Этап 7. Проверка на устройстве — ⏳ заблокировано прошивкой

- Приложение работает в боевом режиме: `appConfig.useMockTransport = false` (реальный BLE).
- Прошивки ESP32-S3 пока нет, поэтому сквозной сценарий (скан → подключение → отправка → ACK)
  ещё не проверен на железе; без устройства скан корректно ничего не находит.
- Когда устройство появится: собрать dev client (`npx expo run:ios` / `run:android`)
  и проверить сценарий по `docs/ble-protocol.json`. UUID/таймауты правятся в одном
  месте — `bleConfig.ts`. Для отладки UI без железа — временно `useMockTransport = true`.

## Дальше (вне MVP, архитектурно заложено)

- **Авторизация/облако/синхронизация** — новые feature-модули + провайдеры в `app/providers`.
- **Анимации/GIF** — новый код формата в протоколе (`format: 0x03`), расширение image-processing.
- **OTA-обновление прошивки** — зарезервированная команда `0x10` в протоколе.
- **Редактор изображений** (кадрирование вручную, фильтры) — расширение `imageProcessingService`.
- **SQLite вместо AsyncStorage** — замена внутри `imageMetadataRepository`, контракт не меняется.
