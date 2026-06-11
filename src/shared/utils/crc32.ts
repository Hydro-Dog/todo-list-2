/** Таблица CRC32 (полином IEEE 802.3, 0xEDB88320), вычисляется один раз при загрузке модуля. */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

/**
 * Считает CRC32 (IEEE 802.3) для массива байт.
 * Используется для контроля целостности изображения на стороне прошивки.
 *
 * @param bytes Данные.
 * @returns Беззнаковое 32-битное значение CRC.
 *
 * @example
 * crc32(new Uint8Array([1, 2, 3])); // 1438416925
 */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 0xff];
  }
  return (crc ^ 0xffffffff) >>> 0;
}
