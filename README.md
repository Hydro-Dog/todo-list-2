# Smart Emblem App

Мобильное приложение (iOS/Android) для управления круглым smart emblem display
на базе ESP32-S3 с дисплеем 480×480. Пользователь хранит локальную библиотеку картинок,
готовит их под круглый экран и отправляет на устройство по BLE.

## Стек

- React Native + **Expo SDK 56** (Dev Client — Expo Go не подходит, нужен нативный BLE)
- TypeScript (strict), алиас `@/* → src/*`
- Zustand — состояние; React Navigation (native-stack) — навигация
- `expo-image-picker` + `expo-image-manipulator` — выбор и подготовка изображений (480×480 JPEG)
- `expo-file-system` (новый File/Directory API) — файлы; AsyncStorage — метаданные
- `react-native-ble-plx` — BLE-транспорт

## Запуск

```bash
npm install

# Запуск Metro (нужен установленный dev client, см. ниже)
npm start

# Сборка dev client (один раз, при изменении нативных модулей — повторить)
npx expo run:ios       # или
npx expo run:android
```

По умолчанию приложение работает с устройством по реальному BLE
(`src/shared/config/appConfig.ts → useMockTransport: false`): скан, подключение
и отправка идут через `react-native-ble-plx`. Без прошивки устройство просто не находится.
Для отладки UI-флоу без железа можно временно включить mock-транспорт
(`useMockTransport: true`) — он имитирует скан и прогресс, реально читая файл и считая CRC.

## Архитектура

```
screens (UI) → features/*/store (zustand) → features/*/services → shared/*
```

- UI не трогает файловую систему, BLE и AsyncStorage — только сторы.
- Отправка на устройство — через интерфейс `DeviceTransport` (по умолчанию боевой BLE; фабрика умеет подставить mock для отладки).
- BLE-протокол зафиксирован в [docs/ble-protocol.json](docs/ble-protocol.json) —
  источник истины для прошивки и приложения.
- Прошивка устройства (ESP32-S3-Touch-LCD-2.8C, приём JPEG по BLE и вывод на дисплей) —
  в [firmware/smart-emblem/](firmware/smart-emblem/README.md).

Подробные правила — в [AGENTS.md](AGENTS.md), этапы — в [ROADMAP.md](ROADMAP.md).

## Структура

```
src/
  app/         # вход: навигация (RootNavigator), провайдеры
  screens/     # ImageLibraryScreen, ImagePreviewScreen, DeviceConnectionScreen
  features/
    image-library/    # store, services (галерея→обработка→хранение), types
    device-transfer/  # store, transports (боевой BLE + mock для отладки), протокол, types
  shared/      # ui (тема, кнопки, круглое превью), filesystem, image-processing, config, utils
```

## Проверки

```bash
npx tsc --noEmit     # типы
npx expo-doctor      # здоровье проекта
```
