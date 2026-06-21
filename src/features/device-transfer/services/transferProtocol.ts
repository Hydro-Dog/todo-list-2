import { bleProtocol } from '@/shared/config/bleConfig';
import { concatBytes, uint32ToLeBytes } from '@/shared/utils/binary';

/** Распарсенный ответ устройства (notify по control-характеристике). */
export interface DeviceAck {
  /** Устройство подтвердило успешный приём. */
  ok: boolean;
  /** Код статуса из ACK-пакета (0x00 — успех). */
  statusCode: number;
}

/**
 * Сборка и разбор пакетов протокола передачи изображения.
 * Бинарный layout зафиксирован в docs/ble-protocol.json — менять синхронно с прошивкой.
 *
 * @example
 * const start = transferProtocol.buildStartPacket(payload.length, crc32(payload));
 * const chunks = transferProtocol.splitIntoChunks(payload, 509);
 * const end = transferProtocol.buildEndPacket();
 */
export const transferProtocol = {
  /**
   * Пакет START: `[0x01, len:u32le, crc32:u32le, format:u8]` (10 байт).
   * @param payloadSize Размер изображения в байтах.
   * @param crc CRC32 полезной нагрузки.
   * @param format Код формата (по умолчанию JPEG).
   */
  buildStartPacket(
    payloadSize: number,
    crc: number,
    format: number = bleProtocol.formatJpeg,
  ): Uint8Array {
    return concatBytes(
      new Uint8Array([bleProtocol.cmdStart]),
      uint32ToLeBytes(payloadSize),
      uint32ToLeBytes(crc),
      new Uint8Array([format]),
    );
  },

  /** Пакет END: `[0x02]` — сигнал «все чанки отправлены». */
  buildEndPacket(): Uint8Array {
    return new Uint8Array([bleProtocol.cmdEnd]);
  },

  /**
   * Пакет SET_BRIGHTNESS: `[0x03, brightness:u8]`. Яркость клемпится в 0..100.
   * @param level Яркость 0..100.
   */
  buildBrightnessPacket(level: number): Uint8Array {
    const clamped = Math.max(0, Math.min(100, Math.round(level)));
    return new Uint8Array([bleProtocol.cmdSetBrightness, clamped]);
  },

  /**
   * Режет полезную нагрузку на чанки для data-характеристики.
   * @param payload Байты изображения.
   * @param chunkSize Размер чанка (обычно MTU − 3).
   */
  splitIntoChunks(payload: Uint8Array, chunkSize: number): Uint8Array[] {
    if (chunkSize <= 0) {
      throw new Error(`Некорректный размер чанка: ${chunkSize}`);
    }
    const chunks: Uint8Array[] = [];
    for (let offset = 0; offset < payload.length; offset += chunkSize) {
      chunks.push(payload.subarray(offset, Math.min(offset + chunkSize, payload.length)));
    }
    return chunks;
  },

  /**
   * Разбирает ACK-пакет устройства: `[0xa0, status:u8]`.
   * @returns DeviceAck или `null`, если это не ACK-пакет.
   */
  parseAck(bytes: Uint8Array): DeviceAck | null {
    if (bytes.length < 2 || bytes[0] !== bleProtocol.ackMarker) {
      return null;
    }
    return { ok: bytes[1] === bleProtocol.ackOk, statusCode: bytes[1] };
  },
};
