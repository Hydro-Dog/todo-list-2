import type { ImageAsset } from '@/features/image-library/types/imageAsset';
import { fileStorageService } from '@/shared/filesystem/fileStorageService';
import { buildMjpegContainer } from '@/shared/video-processing/mjpegContainer';

/**
 * Читает кадры анимации из хранилища и собирает MJPEG-контейнер для отправки.
 * Контейнер собирается на лету (отдельно не хранится), размеры JPEG-кадров
 * остаются внутри самих JPEG и определяются прошивкой при декодировании.
 *
 * @param asset Ассет-анимация (`kind: 'animation'`, поля `framesDir/frameCount/fps`).
 * @returns Байты MJPEG-контейнера (полезная нагрузка с `format=MJPEG`).
 *
 * @example
 * const payload = await buildAnimationPayload(animAsset);
 * await transport.sendPayload(payload, formatMjpeg);
 */
export async function buildAnimationPayload(asset: ImageAsset): Promise<Uint8Array> {
  const framesDir = asset.framesDir;
  const frameCount = asset.frameCount ?? 0;
  if (!framesDir || frameCount <= 0) {
    throw new Error('У анимации нет кадров');
  }
  const frames: Uint8Array[] = [];
  for (let i = 0; i < frameCount; i++) {
    const uri = fileStorageService.animationFrameUri(framesDir, i);
    frames.push(await fileStorageService.readImageBytes(uri));
  }
  return buildMjpegContainer(frames, asset.fps ?? 10);
}
