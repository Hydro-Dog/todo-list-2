import { requireNativeModule } from 'expo-modules-core';

/** Результат извлечения одного кадра нативным модулем. */
export interface ExtractedFrame {
  /** file:// URI сохранённого кадра (JPEG). */
  uri: string;
  /** Ширина кадра, px. */
  width: number;
  /** Высота кадра, px. */
  height: number;
}

/** Тип нативного модуля VideoFrames. */
interface VideoFramesNativeModule {
  extractFrameAtTime(videoUri: string, timeMs: number): Promise<ExtractedFrame>;
}

// Ленивая загрузка: requireNativeModule бросает, если модуль ещё не вшит в сборку,
// поэтому резолвим его при первом вызове (после пересборки dev client), а не на импорте.
let nativeModule: VideoFramesNativeModule | null = null;
function getModule(): VideoFramesNativeModule {
  if (!nativeModule) {
    nativeModule = requireNativeModule<VideoFramesNativeModule>('VideoFrames');
  }
  return nativeModule as VideoFramesNativeModule;
}


/**
 * Извлекает РЕАЛЬНЫЙ кадр видео на заданном времени (не keyframe).
 * Android: `getFrameAtTime(OPTION_CLOSEST)`; iOS: `AVAssetImageGenerator` с нулевым допуском.
 *
 * @param videoUri file:// URI видео.
 * @param timeMs Время кадра, мс.
 *
 * @example
 * const frame = await extractFrameAtTime(uri, 133);
 */
export function extractFrameAtTime(videoUri: string, timeMs: number): Promise<ExtractedFrame> {
  return getModule().extractFrameAtTime(videoUri, timeMs);
}
