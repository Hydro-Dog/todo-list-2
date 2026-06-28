import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager, Device, State, Subscription } from 'react-native-ble-plx';

import { transferProtocol } from '@/features/device-transfer/services/transferProtocol';
import type {
  DeviceInfo,
  DeviceTransportWithScan,
  ProgressCallback,
} from '@/features/device-transfer/types/transfer';
import type { ImageAsset } from '@/features/image-library/types/imageAsset';
import { bleConfig, bleProtocol } from '@/shared/config/bleConfig';
import { fileStorageService } from '@/shared/filesystem/fileStorageService';
import { base64ToBytes, bytesToBase64 } from '@/shared/utils/binary';
import { crc32 } from '@/shared/utils/crc32';
import { withTimeout } from '@/shared/utils/withTimeout';
import { buildAnimationPayload } from '@/shared/video-processing/animationPayload';

/** ACK устройства + способ отписаться от notify. */
interface AckSubscription {
  /** Резолвится, когда придёт ACK (без внутреннего таймаута). */
  wait: Promise<{ ok: boolean; statusCode: number }>;
  /** Снимает подписку на notify. */
  cancel: () => void;
}

/** Префикс логов транспорта. */
const LOG = '[BleTransport]';

/**
 * Запрашивает runtime-разрешения BLE на Android (на iOS разрешения декларативные).
 * @throws Если пользователь отклонил разрешения.
 */
async function ensureBlePermissions(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  const api = typeof Platform.Version === 'number' ? Platform.Version : parseInt(Platform.Version, 10);
  const permissions =
    api >= 31
      ? [
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
        ]
      : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const result = await PermissionsAndroid.requestMultiple(permissions);
  const denied = Object.values(result).some((status) => status !== PermissionsAndroid.RESULTS.GRANTED);
  if (denied) {
    throw new Error('Нет разрешений Bluetooth. Разрешите доступ в настройках приложения.');
  }
}

/**
 * BLE-реализация транспорта на react-native-ble-plx.
 *
 * Протокол (см. docs/ble-protocol.json):
 * 1. connect → discover services → requestMTU(512);
 * 2. подписка на notify control-характеристики (ACK);
 * 3. write START в control (with response);
 * 4. чанки payload в data (without response) с прогрессом;
 * 5. write END в control, ожидание ACK `[0xa0, 0x00]`.
 *
 * @example
 * const transport = new BleDeviceTransport();
 * transport.startScan((d) => console.log('found', d.name));
 * transport.selectDevice(found);
 * await transport.connect();
 * await transport.sendImage(asset, (p) => console.log(`${p}%`));
 */
export class BleDeviceTransport implements DeviceTransportWithScan {
  private readonly manager = new BleManager();
  private targetDevice: DeviceInfo | null = null;
  private connectedDevice: Device | null = null;
  private disconnectSubscription: Subscription | null = null;

  startScan(onDeviceFound: (device: DeviceInfo) => void, onError?: (error: Error) => void): void {
    const found = new Set<string>();
    void (async () => {
      try {
        await ensureBlePermissions();
        await this.waitForPoweredOn();
        this.manager.startDeviceScan([bleConfig.serviceUuid], null, (error, device) => {
          if (error) {
            this.manager.stopDeviceScan();
            onError?.(new Error(error.message));
            return;
          }
          if (device && !found.has(device.id)) {
            found.add(device.id);
            onDeviceFound({ id: device.id, name: device.name ?? device.localName, rssi: device.rssi });
          }
        });
      } catch (error) {
        onError?.(error instanceof Error ? error : new Error(String(error)));
      }
    })();
  }

  stopScan(): void {
    this.manager.stopDeviceScan();
  }

  selectDevice(device: DeviceInfo | null): void {
    this.targetDevice = device;
  }

  getConnectedDevice(): DeviceInfo | null {
    if (!this.connectedDevice) {
      return null;
    }
    return { id: this.connectedDevice.id, name: this.connectedDevice.name };
  }

  async connect(): Promise<void> {
    if (this.connectedDevice && (await this.connectedDevice.isConnected())) {
      return;
    }
    await ensureBlePermissions();
    await this.waitForPoweredOn();

    const target = this.targetDevice ?? (await this.scanForFirstDevice());
    console.log(LOG, 'connecting to', target.id, target.name);

    let device = await this.manager.connectToDevice(target.id, { timeout: 10_000 });
    device = await device.discoverAllServicesAndCharacteristics();
    device = await this.negotiateMtu(device);

    this.disconnectSubscription?.remove();
    this.disconnectSubscription = this.manager.onDeviceDisconnected(device.id, () => {
      console.log(LOG, 'device disconnected');
      this.connectedDevice = null;
    });

    this.connectedDevice = device;
    console.log(LOG, 'connected, mtu =', device.mtu);
  }

  async disconnect(): Promise<void> {
    this.disconnectSubscription?.remove();
    this.disconnectSubscription = null;
    if (this.connectedDevice) {
      await this.manager.cancelDeviceConnection(this.connectedDevice.id).catch(() => undefined);
      this.connectedDevice = null;
    }
  }

  async sendImage(asset: ImageAsset, onProgress?: ProgressCallback): Promise<void> {
    const payload = await fileStorageService.readImageBytes(asset.localUri);
    await this.sendPayload(payload, bleProtocol.formatJpeg, onProgress);
  }

  async sendAnimation(asset: ImageAsset, onProgress?: ProgressCallback): Promise<void> {
    const payload = await buildAnimationPayload(asset);
    await this.sendPayload(payload, bleProtocol.formatMjpegSplit, onProgress);
  }

  /**
   * Общая отправка полезной нагрузки: START(format) → чанки в data → END → ожидание ACK.
   * Используется и картинкой (JPEG), и анимацией (MJPEG-контейнер).
   */
  private async sendPayload(
    payload: Uint8Array,
    format: number,
    onProgress?: ProgressCallback,
  ): Promise<void> {
    await this.connect();
    const device = this.connectedDevice;
    if (!device) {
      throw new Error('Устройство не подключено');
    }

    const checksum = crc32(payload);
    const chunkSize = device.mtu > 23 ? device.mtu - 3 : bleConfig.fallbackChunkSize;
    const chunks = transferProtocol.splitIntoChunks(payload, chunkSize);

    console.log(LOG, 'START', {
      format: `0x${format.toString(16)}`,
      mtu: device.mtu,
      payloadBytes: payload.length,
      crc32: checksum.toString(16),
      chunkSize,
      chunks: chunks.length,
    });

    // Подписываемся на ACK заранее (чтобы не пропустить notify), но таймаут
    // отсчитываем ТОЛЬКО от END — иначе на долгой заливке анимации (30–60 c)
    // 7-секундный таймер срабатывает посреди передачи чанков.
    const ack = this.subscribeAck(device);
    ack.wait.catch(() => undefined); // не даём «висячему» reject стать unhandled
    try {
      await this.writeControl(
        device,
        transferProtocol.buildStartPacket(payload.length, checksum, format),
      );

      onProgress?.(0);
      let sentBytes = 0;
      for (const chunk of chunks) {
        await device.writeCharacteristicWithoutResponseForService(
          bleConfig.serviceUuid,
          bleConfig.dataCharUuid,
          bytesToBase64(chunk),
        );
        sentBytes += chunk.length;
        onProgress?.(Math.round((sentBytes / payload.length) * 100));
      }

      await this.writeControl(device, transferProtocol.buildEndPacket());
      console.log(LOG, 'END, waiting for ACK');

      const result = await withTimeout(
        ack.wait,
        bleConfig.ackTimeoutMs,
        'Устройство не подтвердило приём (таймаут ACK)',
      );
      if (!result.ok) {
        throw new Error(`Устройство отклонило контент (код 0x${result.statusCode.toString(16)})`);
      }
      console.log(LOG, 'ACK ok');
    } finally {
      ack.cancel();
    }
  }

  async setBrightness(level: number): Promise<void> {
    const device = this.connectedDevice;
    if (!device) {
      throw new Error('Устройство не подключено');
    }
    await this.writeControl(device, transferProtocol.buildBrightnessPacket(level));
  }

  /** Пишет пакет в control-характеристику (write with response). */
  private async writeControl(device: Device, packet: Uint8Array): Promise<void> {
    await device.writeCharacteristicWithResponseForService(
      bleConfig.serviceUuid,
      bleConfig.controlCharUuid,
      bytesToBase64(packet),
    );
  }

  /**
   * Подписывается на ACK-notify control-характеристики. Таймаута внутри нет —
   * подписка живёт всю передачу, а ограничение по времени накладывается снаружи
   * (через withTimeout) уже после отправки END.
   */
  private subscribeAck(device: Device): AckSubscription {
    let subscription: Subscription | null = null;
    const wait = new Promise<{ ok: boolean; statusCode: number }>((resolve, reject) => {
      subscription = device.monitorCharacteristicForService(
        bleConfig.serviceUuid,
        bleConfig.controlCharUuid,
        (error, characteristic) => {
          if (error) {
            reject(new Error(error.message));
            return;
          }
          const ack = characteristic?.value
            ? transferProtocol.parseAck(base64ToBytes(characteristic.value))
            : null;
          if (ack) {
            resolve(ack);
          }
        },
      );
    });
    return {
      wait,
      cancel: () => subscription?.remove(),
    };
  }

  /** Сканирует эфир и возвращает первое устройство с нужным сервисом. */
  private scanForFirstDevice(): Promise<DeviceInfo> {
    return new Promise<DeviceInfo>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.manager.stopDeviceScan();
        reject(new Error('Устройство Smart Emblem не найдено. Проверьте, что оно включено.'));
      }, bleConfig.scanTimeoutMs);

      this.manager.startDeviceScan([bleConfig.serviceUuid], null, (error, device) => {
        if (error) {
          clearTimeout(timer);
          this.manager.stopDeviceScan();
          reject(new Error(error.message));
          return;
        }
        if (device) {
          clearTimeout(timer);
          this.manager.stopDeviceScan();
          resolve({ id: device.id, name: device.name ?? device.localName, rssi: device.rssi });
        }
      });
    });
  }

  /** Согласовывает MTU (работает на Android; на iOS система делает это сама). */
  private async negotiateMtu(device: Device): Promise<Device> {
    try {
      return await device.requestMTU(bleConfig.requestedMtu);
    } catch {
      console.log(LOG, 'MTU negotiation failed, using default');
      return device;
    }
  }

  /** Ждёт включения Bluetooth-адаптера. */
  private waitForPoweredOn(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const subscription = this.manager.onStateChange((state) => {
        if (state === State.PoweredOn) {
          subscription.remove();
          resolve();
        } else if (state === State.Unsupported || state === State.Unauthorized) {
          subscription.remove();
          reject(new Error('Bluetooth недоступен на этом устройстве'));
        } else if (state === State.PoweredOff) {
          subscription.remove();
          reject(new Error('Bluetooth выключен. Включите его в настройках.'));
        }
      }, true);
    });
  }
}
