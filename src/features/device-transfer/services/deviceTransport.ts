import { BleDeviceTransport } from '@/features/device-transfer/services/bleDeviceTransport';
import { MockDeviceTransport } from '@/features/device-transfer/services/mockDeviceTransport';
import type { DeviceTransportWithScan } from '@/features/device-transfer/types/transfer';
import { appConfig } from '@/shared/config/appConfig';

let instance: DeviceTransportWithScan | null = null;

/**
 * Фабрика транспорта до устройства (singleton).
 * По умолчанию возвращает боевой `BleDeviceTransport` (работа с устройством по BLE).
 * Вызывающий код зависит только от интерфейса `DeviceTransport(WithScan)`.
 *
 * @example
 * const transport = createDeviceTransport();
 * await transport.connect();
 */
export function createDeviceTransport(): DeviceTransportWithScan {
  if (!instance) {
    // Боевой режим — реальный BLE. Для отладки UI без устройства/прошивки
    // временно включите мок: appConfig.useMockTransport = true.
    instance = appConfig.useMockTransport ? new MockDeviceTransport() : new BleDeviceTransport();
  }
  return instance;
}
