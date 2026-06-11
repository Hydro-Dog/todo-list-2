import { Buffer } from 'buffer';

/**
 * Кодирует 32-битное число в 4 байта little-endian.
 *
 * @example
 * uint32ToLeBytes(0x01020304); // Uint8Array [0x04, 0x03, 0x02, 0x01]
 */
export function uint32ToLeBytes(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value >>> 0, true);
  return bytes;
}

/**
 * Склеивает несколько массивов байт в один.
 *
 * @example
 * concatBytes(new Uint8Array([1]), new Uint8Array([2, 3])); // Uint8Array [1, 2, 3]
 */
export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

/**
 * Кодирует байты в base64-строку (формат, который принимает react-native-ble-plx).
 *
 * @example
 * bytesToBase64(new Uint8Array([72, 105])); // 'SGk='
 */
export function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

/**
 * Декодирует base64-строку в байты (ответы notify от ble-plx приходят в base64).
 *
 * @example
 * base64ToBytes('SGk='); // Uint8Array [72, 105]
 */
export function base64ToBytes(base64: string): Uint8Array {
  return new Uint8Array(Buffer.from(base64, 'base64'));
}
