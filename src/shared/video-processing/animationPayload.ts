import type { ImageAsset } from '@/features/image-library/types/imageAsset';
import { fileStorageService } from '@/shared/filesystem/fileStorageService';
import { buildMjpegSplitContainer, type SplitFrame } from '@/shared/video-processing/mjpegContainer';

/**
 * Читает половины кадров анимации из хранилища и собирает split-MJPEG-контейнер для отправки.
 * Контейнер собирается на лету (отдельно не хранится); размеры JPEG-половин пишутся в контейнер,
 * прошивка декодирует верх/низ параллельно на двух ядрах.
 *
 * @param asset Ассет-анимация (`kind: 'animation'`, поля `framesDir/frameCount/fps`).
 * @returns Байты split-контейнера (полезная нагрузка с `format=FMT_MJPEG_SPLIT`).
 *
 * @example
 * const payload = await buildAnimationPayload(animAsset);
 * await transport.sendPayload(payload, formatMjpegSplit);
 */
export async function buildAnimationPayload(asset: ImageAsset): Promise<Uint8Array> {
  const framesDir = asset.framesDir;
  const frameCount = asset.frameCount ?? 0;
  if (!framesDir || frameCount <= 0) {
    throw new Error('У анимации нет кадров');
  }
  const frames: SplitFrame[] = [];
  for (let i = 0; i < frameCount; i++) {
    const topUri = fileStorageService.animationFrameUri(framesDir, i, 'top');
    const botUri = fileStorageService.animationFrameUri(framesDir, i, 'bottom');
    frames.push({
      top: await fileStorageService.readImageBytes(topUri),
      bottom: await fileStorageService.readImageBytes(botUri),
    });
  }
  return buildMjpegSplitContainer(frames, asset.fps ?? 10);
}
