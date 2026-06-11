import { BleDeviceTransport } from '@/features/device-transfer/services/bleDeviceTransport';
import { MockDeviceTransport } from '@/features/device-transfer/services/mockDeviceTransport';
import type { DeviceTransportWithScan } from '@/features/device-transfer/types/transfer';
import { appConfig } from '@/shared/config/appConfig';

let instance: DeviceTransportWithScan | null = null;

/**
 * Фабрика транспорта до устройства (singleton).
 * Реализация выбирается конфигом: mock для разработки без устройства, BLE — боевая.
 * Вызывающий код зависит только от интерфейса `DeviceTransport(WithScan)`.
 *
 * @example
 * const transport = createDeviceTransport();
 * await transport.connect();
 */
export function createDeviceTransport(): DeviceTransportWithScan {
  if (!instance) {
    instance = appConfig.useMockTransport ? new MockDeviceTransport() : new BleDeviceTransport();
  }
  return instance;
}
