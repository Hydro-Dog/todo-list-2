import { concatBytes, uint32ToLeBytes } from '@/shared/utils/binary';

/** Версия формата MJPEG-контейнера (см. docs/ble-protocol.json). */
const MJPEG_VERSION = 1;

/**
 * Кодирует 16-битное число в 2 байта little-endian.
 */
function uint16ToLeBytes(value: number): Uint8Array {
  const bytes = new Uint8Array(2);
  new DataView(bytes.buffer).setUint16(0, value & 0xffff, true);
  return bytes;
}

/**
 * Собирает MJPEG-контейнер для отправки на устройство:
 * заголовок `[version:u8, fps:u8, frameCount:u16le]` + по кадру `[size:u32le, jpeg]`.
 * Это полезная нагрузка с `format=MJPEG`; CRC32 устройство считает по всему контейнеру.
 * Размеры JPEG-кадра не пишутся в контейнер — прошивка определяет их через JPEGDEC.
 *
 * @param frames Кадры в порядке воспроизведения (новые — 384×384 JPEG, legacy — 480×480 JPEG).
 * @param fps Частота воспроизведения, кадр/с (1–255).
 *
 * @example
 * const payload = buildMjpegContainer([f0, f1, f2], 10);
 * // payload: Uint8Array — отправляется как обычная картинка, но с format=MJPEG
 */
export function buildMjpegContainer(frames: Uint8Array[], fps: number): Uint8Array {
  const header = concatBytes(
    new Uint8Array([MJPEG_VERSION, Math.max(1, Math.min(255, Math.round(fps)))]),
    uint16ToLeBytes(frames.length),
  );
  const framed = frames.map((frame) => concatBytes(uint32ToLeBytes(frame.length), frame));
  return concatBytes(header, ...framed);
}
