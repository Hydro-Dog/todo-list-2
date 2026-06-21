import type { ImageAsset } from '@/features/image-library/types/imageAsset';

/**
 * Статус процесса отправки изображения на устройство.
 *
 * - `idle` — отправка не запущена;
 * - `preparing` — чтение файла, подключение, подготовка пакетов;
 * - `sending` — передача данных (есть прогресс 0–100);
 * - `success` — устройство подтвердило приём;
 * - `error` — отправка завершилась ошибкой.
 */
export type TransferStatus = 'idle' | 'preparing' | 'sending' | 'success' | 'error';

/**
 * Колбэк прогресса отправки.
 * @param progress Значение 0–100.
 */
export type ProgressCallback = (progress: number) => void;

/**
 * Найденное при сканировании устройство.
 *
 * @example
 * const device: DeviceInfo = { id: 'AA:BB:CC:DD:EE:FF', name: 'SmartEmblem-01', rssi: -52 };
 */
export interface DeviceInfo {
  /** Идентификатор устройства (MAC на Android, UUID на iOS). */
  id: string;
  /** Рекламируемое имя устройства. */
  name: string | null;
  /** Уровень сигнала при сканировании, dBm. */
  rssi?: number | null;
}

/**
 * Абстракция транспорта до устройства. UI и сторы знают только этот контракт,
 * реализация (BLE / mock / в будущем Wi-Fi) подставляется фабрикой.
 *
 * @example
 * const transport = createDeviceTransport();
 * await transport.connect();
 * await transport.sendImage(asset, (p) => console.log(`${p}%`));
 * await transport.disconnect();
 */
export interface DeviceTransport {
  /** Подключается к выбранному устройству (или к первому найденному, если не выбрано). */
  connect(): Promise<void>;
  /** Разрывает соединение с устройством. */
  disconnect(): Promise<void>;
  /**
   * Отправляет подготовленное изображение на устройство.
   * @param asset Изображение из библиотеки.
   * @param onProgress Прогресс передачи 0–100.
   */
  sendImage(asset: ImageAsset, onProgress?: ProgressCallback): Promise<void>;
  /**
   * Отправляет анимацию (MJPEG-контейнер из кадров) на устройство.
   * @param asset Ассет-анимация из библиотеки.
   * @param onProgress Прогресс передачи 0–100.
   */
  sendAnimation(asset: ImageAsset, onProgress?: ProgressCallback): Promise<void>;
  /**
   * Устанавливает яркость подсветки дисплея (0–100). Требует подключения.
   * @param level Яркость 0–100.
   */
  setBrightness(level: number): Promise<void>;
}

/**
 * Расширение транспорта поиском устройств — нужно экрану подключения.
 * Вынесено отдельно, чтобы базовый контракт `DeviceTransport` оставался минимальным.
 */
export interface DeviceTransportWithScan extends DeviceTransport {
  /**
   * Запускает сканирование устройств с нужным сервисом.
   * @param onDeviceFound Вызывается для каждого нового найденного устройства.
   * @param onError Вызывается при ошибке сканирования.
   */
  startScan(onDeviceFound: (device: DeviceInfo) => void, onError?: (error: Error) => void): void;
  /** Останавливает сканирование. */
  stopScan(): void;
  /** Выбирает целевое устройство для `connect()`. `null` — сбросить выбор. */
  selectDevice(device: DeviceInfo | null): void;
  /** Текущее подключённое устройство или `null`. */
  getConnectedDevice(): DeviceInfo | null;
}
