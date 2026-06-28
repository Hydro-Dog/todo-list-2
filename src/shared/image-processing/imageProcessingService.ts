import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { appConfig } from '@/shared/config/appConfig';

/** Контекст манипулятора (тип берём из возвращаемого значения, без зависимости от имени экспорта). */
type ManipulateContext = ReturnType<typeof ImageManipulator.manipulate>;

/** Результат подготовки изображения под устройство. */
export interface ProcessedImage {
  /** URI подготовленного файла (во временном кэше — далее сохраняется fileStorageService). */
  uri: string;
  /** Ширина результата, px. */
  width: number;
  /** Высота результата, px. */
  height: number;
}

/** Кадр, разрезанный на две половины (верх/низ) для параллельного декода на устройстве. */
export interface SplitImage {
  /** Верхняя половина 480×240 (строки 0..239). */
  top: ProcessedImage;
  /** Нижняя половина 480×240 (строки 240..479). */
  bottom: ProcessedImage;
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
   * Используется как low-pass фильтр: например `0.75` даёт 360×360 → 480×480.
   */
  detailReductionScale?: number;
}

/**
 * Строит контекст манипулятора: кроп по центру до квадрата + (опц.) промежуточный resize +
 * финальный resize до активного размера `appConfig.activeContentSize`. Контекст одноразовый —
 * каждый рендер требует своего контекста.
 */
function buildSquareContext(
  sourceUri: string,
  sourceWidth: number,
  sourceHeight: number,
  options: ImageProcessingOptions,
): ManipulateContext {
  const context = ImageManipulator.manipulate(sourceUri);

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
  return context;
}

/** Рендерит контекст в JPEG и освобождает ресурсы. */
async function renderToJpeg(
  context: ManipulateContext,
  jpegQuality: number,
): Promise<ProcessedImage> {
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
}

/**
 * Готовит одну горизонтальную полосу `size×height` из квадрата `size×size`.
 * Обе половины берутся из одного детерминированного resize до `size`, поэтому пиксели
 * на границе совпадают и шва между половинами на устройстве не возникает.
 */
async function renderStripe(
  sourceUri: string,
  sourceWidth: number,
  sourceHeight: number,
  originY: number,
  height: number,
  jpegQuality: number,
  options: ImageProcessingOptions,
): Promise<ProcessedImage> {
  const size = appConfig.activeContentSize;
  const context = buildSquareContext(sourceUri, sourceWidth, sourceHeight, options);
  context.crop({ originX: 0, originY, width: size, height });
  return renderToJpeg(context, jpegQuality);
}

/**
 * Сервис подготовки изображения под круглый дисплей устройства:
 * кроп по центру до квадрата + resize до активного размера 480×480 + сохранение в JPEG.
 * Для анимации дополнительно режет кадр на две половины (`prepareSplitForDevice`),
 * чтобы прошивка декодировала их параллельно на двух ядрах. Оригинал не модифицируется.
 *
 * @example
 * const processed = await imageProcessingService.prepareForDevice(pickedUri, 3024, 4032);
 * // processed: { uri: 'file:///cache/….jpg', width: 480, height: 480 }
 * const { top, bottom } = await imageProcessingService.prepareSplitForDevice(frame.uri, 1920, 1080);
 */
export const imageProcessingService = {
  /**
   * Готовит изображение к показу на устройстве (одиночный JPEG 480×480).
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
    const context = buildSquareContext(sourceUri, sourceWidth, sourceHeight, options);
    return renderToJpeg(context, jpegQuality);
  },

  /**
   * Готовит кадр анимации как две половины 480×240 (верх + низ) для параллельного декода.
   * @param sourceUri URI исходного кадра.
   * @param sourceWidth Ширина исходника, px.
   * @param sourceHeight Высота исходника, px.
   * @param jpegQuality Качество JPEG 0–1 (по умолчанию `appConfig.animation.jpegQuality`).
   * @param options Дополнительные опции обработки.
   *
   * @example
   * const { top, bottom } = await imageProcessingService.prepareSplitForDevice(uri, 1920, 1080);
   * // top/bottom: { uri, width: 480, height: 240 }
   */
  async prepareSplitForDevice(
    sourceUri: string,
    sourceWidth: number,
    sourceHeight: number,
    jpegQuality: number = appConfig.animation.jpegQuality,
    options: ImageProcessingOptions = {},
  ): Promise<SplitImage> {
    const size = appConfig.activeContentSize;
    const halfH = Math.floor(size / 2);
    const top = await renderStripe(
      sourceUri,
      sourceWidth,
      sourceHeight,
      0,
      halfH,
      jpegQuality,
      options,
    );
    const bottom = await renderStripe(
      sourceUri,
      sourceWidth,
      sourceHeight,
      halfH,
      size - halfH,
      jpegQuality,
      options,
    );
    return { top, bottom };
  },
};
