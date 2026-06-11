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
 * Сервис подготовки изображения под круглый дисплей устройства:
 * кроп по центру до квадрата + resize до 480×480 + сохранение в JPEG.
 * Оригинал не модифицируется.
 *
 * @example
 * const processed = await imageProcessingService.prepareForDevice(pickedUri, 3024, 4032);
 * // processed: { uri: 'file:///cache/….jpg', width: 480, height: 480 }
 */
export const imageProcessingService = {
  /**
   * Готовит изображение к показу на устройстве.
   * @param sourceUri URI исходного изображения (из галереи).
   * @param sourceWidth Ширина исходника, px.
   * @param sourceHeight Высота исходника, px.
   */
  async prepareForDevice(
    sourceUri: string,
    sourceWidth: number,
    sourceHeight: number,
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

    context.resize({ width: appConfig.displaySize, height: appConfig.displaySize });

    const rendered = await context.renderAsync();
    try {
      const result = await rendered.saveAsync({
        format: SaveFormat.JPEG,
        compress: appConfig.jpegQuality,
      });
      return { uri: result.uri, width: result.width, height: result.height };
    } finally {
      rendered.release();
      context.release();
    }
  },
};
