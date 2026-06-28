/**
 * Тип ассета библиотеки: статичная картинка или зацикленная анимация (видео).
 */
export type AssetKind = 'image' | 'animation';

/**
 * Ассет локальной библиотеки: картинка или анимация.
 * Хранится уже подготовленная под устройство версия (новые ассеты — 384×384 JPEG,
 * legacy-ассеты могут быть 480×480 JPEG).
 * Для анимации кадры лежат отдельными файлами в `framesDir`, а `localUri` —
 * постер (кадр 0) для превью/карточки. Контейнер MJPEG собирается при отправке.
 *
 * @example
 * // картинка
 * const img: ImageAsset = { id, name, localUri, width: 384, height: 384, createdAt };
 * // анимация
 * const anim: ImageAsset = { ...img, kind: 'animation', framesDir, frameCount: 30, fps: 10 };
 */
export interface ImageAsset {
  /** Уникальный идентификатор записи. */
  id: string;
  /** Отображаемое имя (из исходного файла). */
  name: string;
  /** URI подготовленного файла (картинка или постер анимации) в хранилище. */
  localUri: string;
  /** Ширина подготовленного изображения, px. */
  width: number;
  /** Высота подготовленного изображения, px. */
  height: number;
  /** Размер в байтах (картинка — файл; анимация — суммарно кадры, если известно). */
  sizeBytes?: number;
  /** Дата добавления в ISO-формате. */
  createdAt: string;
  /** Тип ассета. Отсутствие поля трактуется как `'image'` (обратная совместимость). */
  kind?: AssetKind;
  /** Анимация: папка с кадрами `frame_000.jpg…` в хранилище. */
  framesDir?: string;
  /** Анимация: число кадров. */
  frameCount?: number;
  /** Анимация: частота воспроизведения, кадр/с. */
  fps?: number;
}

/**
 * Является ли ассет анимацией.
 *
 * @example
 * if (isAnimation(asset)) playFrames(asset);
 */
export function isAnimation(asset: ImageAsset): boolean {
  return asset.kind === 'animation';
}
