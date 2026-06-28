import { appConfig } from '@/shared/config/appConfig';
import { fileStorageService } from '@/shared/filesystem/fileStorageService';
import { imageProcessingService } from '@/shared/image-processing/imageProcessingService';
import { crc32 } from '@/shared/utils/crc32';
import { extractFrameAtTime } from '@/shared/video-processing/nativeFrameExtractor';

/** Колбэк прогресса подготовки кадров (0–100). */
export type PrepareProgressCallback = (progress: number) => void;

/** Результат подготовки анимации. */
export interface PreparedAnimation {
  /** Папка с сохранёнными кадрами. */
  framesDir: string;
  /** Число кадров. */
  frameCount: number;
  /** Частота воспроизведения, кадр/с. */
  fps: number;
  /** URI постера (кадр 0) — для карточки/превью. */
  posterUri: string;
}

/**
 * Сервис подготовки зацикленной анимации из видео: вырезает кадры по таймстампам
 * (`expo-video-thumbnails`), режет каждый на две половины 480×240 (split, параллельный декод) и
 * сохраняет файлами. ffmpeg не нужен. Длительность/fps/число кадров ограничены
 * `appConfig.animation`, чтобы заливка по BLE оставалась короткой.
 *
 * @example
 * const anim = await animationProcessingService.prepareAnimation(uri, 3200, id, (p) => setP(p));
 * // anim: { framesDir, frameCount: 96, fps: 30, posterUri }
 */
export const animationProcessingService = {
  /**
   * Готовит анимацию из видео.
   * @param videoUri URI видео из галереи.
   * @param durationMs Длительность видео, мс (0/неизвестно → берём максимум из конфига).
   * @param animId Идентификатор анимации (под него создаётся папка кадров).
   * @param onProgress Прогресс подготовки 0–100.
   */
  async prepareAnimation(
    videoUri: string,
    durationMs: number,
    animId: string,
    onProgress?: PrepareProgressCallback,
  ): Promise<PreparedAnimation> {
    const {
      detailReductionScale,
      maxCaptureFps,
      maxDurationMs,
      maxFrames,
      maxPayloadBytes,
    } = appConfig.animation;
    const captureFps = maxCaptureFps;
    const detailReductionSize = Math.round(appConfig.activeContentSize * detailReductionScale);
    const effectiveDuration = Math.min(durationMs > 0 ? durationMs : maxDurationMs, maxDurationMs);
    const stepMs = 1000 / captureFps;

    // Таймстампы кадров: 0, step, 2*step, … в пределах длительности и лимита кадров.
    const times: number[] = [];
    for (let t = 0; t < effectiveDuration && times.length < maxFrames; t += stepMs) {
      times.push(Math.round(t));
    }
    if (times.length === 0) {
      times.push(0); // хотя бы один кадр
    }

    let posterUri = '';
    let totalBytes = 0;
    let savedCount = 0;
    const distinct = new Set<number>(); // контроль реальной нарезки (дубли = keyframe-проблема)
    for (let i = 0; i < times.length; i++) {
      const frame = await extractFrameAtTime(videoUri, times[i]);
      // Кадр режется на две половины 480×240 — прошивка декодит их параллельно на двух ядрах.
      const split = await imageProcessingService.prepareSplitForDevice(
        frame.uri,
        frame.width,
        frame.height,
        appConfig.animation.jpegQuality,
        { detailReductionScale },
      );
      const topUri = await fileStorageService.saveAnimationFrame(split.top.uri, animId, i, 'top');
      const botUri = await fileStorageService.saveAnimationFrame(
        split.bottom.uri,
        animId,
        i,
        'bottom',
      );

      const topBytes = await fileStorageService.readImageBytes(topUri);
      const botBytes = await fileStorageService.readImageBytes(botUri);
      totalBytes += topBytes.length + botBytes.length;
      distinct.add(crc32(topBytes) ^ crc32(botBytes));
      savedCount = i + 1;

      if (i === 0) {
        // Постер карточки — отдельный полный кадр 480×480 (для превью, не уходит на устройство).
        const poster = await imageProcessingService.prepareForDevice(
          frame.uri,
          frame.width,
          frame.height,
          appConfig.jpegQuality,
        );
        posterUri = await fileStorageService.saveAnimationFrame(poster.uri, animId, i);
      }
      onProgress?.(Math.round(((i + 1) / times.length) * 100));

      // Байтовый бюджет: останавливаемся, чтобы контейнер влез в PSRAM прошивки.
      if (totalBytes >= maxPayloadBytes) {
        console.log(
          `[Anim] достигнут байтовый бюджет на кадре ${i} ` +
            `(${totalBytes} байт, target=${appConfig.activeContentSize}×${appConfig.activeContentSize}, fps=${captureFps})`,
        );
        break;
      }
    }

    const avgBytes = savedCount > 0 ? Math.round(totalBytes / savedCount) : 0;
    console.log(
      `[Anim] ИТОГО: target=${appConfig.activeContentSize}×${appConfig.activeContentSize}, ` +
        `fps=${captureFps}, quality=${appConfig.animation.jpegQuality}, ` +
        `detailReduction=${detailReductionScale}, preResize=${detailReductionSize}×${detailReductionSize}, ` +
        `кадров=${savedCount}, уникальных=${distinct.size}, ` +
        `total≈${Math.round(totalBytes / 1024)}КБ, avg=${avgBytes}Б, ` +
        `длительность≈${(savedCount / captureFps).toFixed(1)}с`,
    );

    return {
      framesDir: fileStorageService.animationDirUri(animId),
      frameCount: savedCount,
      fps: captureFps,
      posterUri,
    };
  },
};
