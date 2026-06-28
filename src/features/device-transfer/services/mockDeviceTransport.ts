import { transferProtocol } from '@/features/device-transfer/services/transferProtocol';
import type {
  DeviceInfo,
  DeviceTransportWithScan,
  ProgressCallback,
} from '@/features/device-transfer/types/transfer';
import type { ImageAsset } from '@/features/image-library/types/imageAsset';
import { bleProtocol } from '@/shared/config/bleConfig';
import { fileStorageService } from '@/shared/filesystem/fileStorageService';
import { crc32 } from '@/shared/utils/crc32';
import { buildAnimationPayload } from '@/shared/video-processing/animationPayload';

/** Пауза в мс — для имитации сетевых задержек. */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MOCK_DEVICE: DeviceInfo = { id: 'mock-device-01', name: 'SmartEmblem (mock)', rssi: -45 };

/**
 * Mock-реализация транспорта для разработки без физического устройства.
 *
 * ⚠️ Отладочная заглушка. В боевом режиме НЕ используется — активируется только
 * флагом `appConfig.useMockTransport = true` (см. фабрику createDeviceTransport).
 *
 * Читает реальный файл, считает CRC и логирует payload так же, как BLE-реализация,
 * но вместо записи в характеристики имитирует прогресс таймерами.
 *
 * @example
 * const transport = new MockDeviceTransport();
 * transport.startScan((d) => console.log(d.name)); // через ~700мс найдёт mock-устройство
 * await transport.connect();
 * await transport.sendImage(asset, (p) => console.log(p));
 */
export class MockDeviceTransport implements DeviceTransportWithScan {
  private connectedDevice: DeviceInfo | null = null;
  private scanTimer: ReturnType<typeof setTimeout> | null = null;

  startScan(onDeviceFound: (device: DeviceInfo) => void): void {
    this.stopScan();
    this.scanTimer = setTimeout(() => onDeviceFound(MOCK_DEVICE), 700);
  }

  stopScan(): void {
    if (this.scanTimer) {
      clearTimeout(this.scanTimer);
      this.scanTimer = null;
    }
  }

  selectDevice(_device: DeviceInfo | null): void {
    // У mock-транспорта одно устройство — выбор ни на что не влияет
  }

  getConnectedDevice(): DeviceInfo | null {
    return this.connectedDevice;
  }

  async connect(): Promise<void> {
    await delay(600);
    this.connectedDevice = MOCK_DEVICE;
    console.log('[MockTransport] connected to', MOCK_DEVICE.id);
  }

  async disconnect(): Promise<void> {
    await delay(200);
    this.connectedDevice = null;
    console.log('[MockTransport] disconnected');
  }

  async sendImage(asset: ImageAsset, onProgress?: ProgressCallback): Promise<void> {
    if (!this.connectedDevice) {
      await this.connect();
    }

    // Гоняем реальный пайплайн подготовки payload, чтобы mock проверял и его
    const payload = await fileStorageService.readImageBytes(asset.localUri);
    const checksum = crc32(payload);
    const startPacket = transferProtocol.buildStartPacket(payload.length, checksum);
    const chunks = transferProtocol.splitIntoChunks(payload, 509);

    console.log('[MockTransport] START', {
      asset: asset.name,
      payloadBytes: payload.length,
      crc32: checksum.toString(16),
      startPacket: Array.from(startPacket),
      chunks: chunks.length,
    });

    onProgress?.(0);
    for (let i = 1; i <= chunks.length; i++) {
      // Имитация скорости BLE: ~3мс на чанк
      if (i % 25 === 0 || i === chunks.length) {
        await delay(60);
        onProgress?.(Math.round((i / chunks.length) * 100));
      }
    }

    console.log('[MockTransport] END', { endPacket: Array.from(transferProtocol.buildEndPacket()) });
    await delay(300);
  }

  async sendAnimation(asset: ImageAsset, onProgress?: ProgressCallback): Promise<void> {
    if (!this.connectedDevice) {
      await this.connect();
    }
    const payload = await buildAnimationPayload(asset);
    const checksum = crc32(payload);
    console.log('[MockTransport] START MJPEG_SPLIT', {
      asset: asset.name,
      format: `0x${bleProtocol.formatMjpegSplit.toString(16)}`,
      frames: asset.frameCount,
      fps: asset.fps,
      payloadBytes: payload.length,
      crc32: checksum.toString(16),
    });

    onProgress?.(0);
    const chunks = transferProtocol.splitIntoChunks(payload, 509);
    for (let i = 1; i <= chunks.length; i++) {
      if (i % 25 === 0 || i === chunks.length) {
        await delay(60);
        onProgress?.(Math.round((i / chunks.length) * 100));
      }
    }
    console.log('[MockTransport] END MJPEG');
    await delay(300);
  }

  async setBrightness(level: number): Promise<void> {
    const packet = transferProtocol.buildBrightnessPacket(level);
    console.log('[MockTransport] brightness=', packet[1], 'packet=', Array.from(packet));
  }
}
