/**
 * Изображение в локальной библиотеке приложения.
 * Хранится уже подготовленная под устройство версия (480×480 JPEG),
 * оригинал не сохраняется.
 *
 * @example
 * const asset: ImageAsset = {
 *   id: 'b3c1…',
 *   name: 'logo.jpg',
 *   localUri: 'file:///…/images/b3c1….jpg',
 *   width: 480,
 *   height: 480,
 *   sizeBytes: 42137,
 *   createdAt: '2026-06-11T10:00:00.000Z',
 * };
 */
export interface ImageAsset {
  /** Уникальный идентификатор записи. */
  id: string;
  /** Отображаемое имя (из исходного файла). */
  name: string;
  /** URI подготовленного файла в постоянном хранилище приложения. */
  localUri: string;
  /** Ширина подготовленного изображения, px. */
  width: number;
  /** Высота подготовленного изображения, px. */
  height: number;
  /** Размер файла в байтах (если известен). */
  sizeBytes?: number;
  /** Дата добавления в ISO-формате. */
  createdAt: string;
}
