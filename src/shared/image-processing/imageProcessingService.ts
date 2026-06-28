import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { appConfig } from '@/shared/config/appConfig';

/** Результат подготовки изображения под устройство. */
export interface ProcessedImage {
  /** URI подготовленного файла (во временном кэше — далее сохраняется fileStorageService). */
  uri: string;
  /** Ширина результата, px. */
  width: number;
  /** Высота результата, px. */
  height: number;
}

/**
 * Опции подготовки изображения под устройство.
 *
 * @example
 * const options: ImageProcessingOptions = { detailReductionScale: 0.75 };
 */
export interface ImageProcessingOptions {
  /**
   * Масштаб промежуточного resize перед финальным размером.
   * Используется как low-pass фильтр для MJPEG-кадров: например `0.75` даёт 216×216 → 288×288.
   */
  detailReductionScale?: number;
}

/**
 * Сервис подготовки изображения под круглый дисплей устройства:
 * кроп по центру до квадрата + resize до активного круга 288×288 + сохранение в JPEG.
 * Для видео можно включить промежуточный resize, чтобы снизить шум/детали перед JPEG.
 * Оригинал не модифицируется.
 *
 * @example
 * const processed = await imageProcessingService.prepareForDevice(pickedUri, 3024, 4032);
 * // processed: { uri: 'file:///cache/….jpg', width: 288, height: 288 }
 * const frame = await imageProcessingService.prepareForDevice(uri, 1920, 1080, 0.7, {
 *   detailReductionScale: 0.75,
 * });
 */
export const imageProcessingService = {
  /**
   * Готовит изображение к показу на устройстве.
   * @param sourceUri URI исходного изображения (из галереи).
   * @param sourceWidth Ширина исходника, px.
   * @param sourceHeight Высота исходника, px.
   * @param jpegQuality Качество JPEG 0–1 (по умолчанию `appConfig.jpegQuality`).
   * @param options Дополнительные опции обработки, например сглаживание для видео.
   */
  async prepareForDevice(
    sourceUri: string,
    sourceWidth: number,
    sourceHeight: number,
    jpegQuality: number = appConfig.jpegQuality,
    options: ImageProcessingOptions = {},
  ): Promise<ProcessedImage> {
    const context = ImageManipulator.manipulate(sourceUri);

    // Кроп по центру до квадрата, чтобы resize не искажал пропорции
    if (sourceWidth !== sourceHeight && sourceWidth > 0 && sourceHeight > 0) {
      const side = Math.min(sourceWidth, sourceHeight);
      context.crop({
        originX: Math.floor((sourceWidth - side) / 2),
        originY: Math.floor((sourceHeight - side) / 2),
        width: side,
        height: side,
      });
    }

    const reductionScale = options.detailReductionScale;
    if (
      reductionScale &&
      Number.isFinite(reductionScale) &&
      reductionScale > 0 &&
      reductionScale < 1
    ) {
      const reducedSize = Math.max(1, Math.round(appConfig.activeContentSize * reductionScale));
      context.resize({ width: reducedSize, height: reducedSize });
    }
    context.resize({ width: appConfig.activeContentSize, height: appConfig.activeContentSize });

    const rendered = await context.renderAsync();
    try {
      const result = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: jpegQuality,
      });
      return { uri: result.uri, width: result.width, height: result.height };
    } finally {
      rendered.release();
      context.release();
    }
  },
};
