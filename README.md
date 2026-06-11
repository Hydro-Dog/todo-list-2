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

Прошивки устройства пока нет, поэтому включён mock-транспорт
(`src/shared/config/appConfig.ts → useMockTransport: true`): сканирование, подключение
и отправка с прогрессом имитируются, при этом файл реально читается и CRC считается.
Когда появится устройство — переключите флаг в `false`.

## Архитектура

```
screens (UI) → features/*/store (zustand) → features/*/services → shared/*
```

- UI не трогает файловую систему, BLE и AsyncStorage — только сторы.
- Отправка на устройство — через интерфейс `DeviceTransport` (BLE/mock выбирает фабрика).
- BLE-протокол зафиксирован в [docs/ble-protocol.json](docs/ble-protocol.json) —
  источник истины для прошивки и приложения.

Подробные правила — в [AGENTS.md](AGENTS.md), этапы — в [ROADMAP.md](ROADMAP.md).

## Структура

```
src/
  app/         # вход: навигация (RootNavigator), провайдеры
  screens/     # ImageLibraryScreen, ImagePreviewScreen, DeviceConnectionScreen
  features/
    image-library/    # store, services (галерея→обработка→хранение), types
    device-transfer/  # store, transports (BLE/mock), протокол, types
  shared/      # ui (тема, кнопки, круглое превью), filesystem, image-processing, config, utils
```

## Проверки

```bash
npx tsc --noEmit     # типы
npx expo-doctor      # здоровье проекта
```
