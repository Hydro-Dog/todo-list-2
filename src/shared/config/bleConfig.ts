/**
 * Конфигурация BLE-протокола передачи изображения на ESP32-S3.
 *
 * Значения должны совпадать с машиночитаемой спекой протокола
 * `docs/ble-protocol.json` — по ней пишется прошивка.
 *
 * Схема: сервис с двумя характеристиками —
 * control (команды START/END + ACK через notify) и data (чанки полезной нагрузки).
 *
 * @example
 * import { bleConfig } from '@/shared/config/bleConfig';
 * manager.startDeviceScan([bleConfig.serviceUuid], null, listener);
 */
export const bleConfig = {
  /** UUID GATT-сервиса передачи изображений. */
  serviceUuid: 'e3b10001-c493-4b21-9a7e-d6c0a358e120',
  /** Характеристика управления: write (команды), notify (ACK от устройства). */
  controlCharUuid: 'e3b10002-c493-4b21-9a7e-d6c0a358e120',
  /** Характеристика данных: write-without-response (чанки изображения). */
  dataCharUuid: 'e3b10003-c493-4b21-9a7e-d6c0a358e120',
  /** Префикс рекламируемого имени устройства. */
  deviceNamePrefix: 'SmartEmblem',
  /** Запрашиваемый MTU (Android). Размер чанка = MTU − 3 байта заголовка ATT. */
  requestedMtu: 512,
  /** Размер чанка, если согласовать MTU не удалось. */
  fallbackChunkSize: 180,
  /** Таймаут поиска устройства, мс. */
  scanTimeoutMs: 10_000,
  /** Таймаут ожидания ACK от устройства, мс. */
  ackTimeoutMs: 7_000,
} as const;

/**
 * Байтовые константы протокола (см. docs/ble-protocol.json).
 */
export const bleProtocol = {
  /** Команда начала передачи: [0x01, len:u32le, crc32:u32le, format:u8]. */
  cmdStart: 0x01,
  /** Команда конца передачи: [0x02]. */
  cmdEnd: 0x02,
  /** Команда установки яркости: [0x03, brightness:u8 0..100]. ACK не шлётся. */
  cmdSetBrightness: 0x03,
  /** Маркер ответа устройства в notify: [0xa0, status:u8]. */
  ackMarker: 0xa0,
  /** Статус ACK: успех. */
  ackOk: 0x00,
  /** Формат полезной нагрузки: одиночный JPEG. */
  formatJpeg: 0x01,
  /** Формат полезной нагрузки: MJPEG-контейнер (один JPEG на кадр). */
  formatMjpeg: 0x04,
  /** Формат полезной нагрузки: split-MJPEG (две половины 480×240 на кадр, параллельный декод). */
  formatMjpegSplit: 0x05,
} as const;
