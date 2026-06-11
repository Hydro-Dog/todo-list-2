/**
 * Общая конфигурация приложения.
 *
 * @example
 * import { appConfig } from '@/shared/config/appConfig';
 * const size = appConfig.displaySize; // 480
 */
export const appConfig = {
  /** Размер круглого дисплея устройства, px (480×480). */
  displaySize: 480,
  /** Качество JPEG при подготовке изображения (0–1). */
  jpegQuality: 0.85,
  /**
   * Использовать mock-транспорт вместо BLE.
   * Прошивки пока нет, поэтому по умолчанию включён mock —
   * переключите на `false`, когда устройство станет доступно.
   */
  useMockTransport: true,
} as const;
