import { requireNativeModule } from 'expo-modules-core';

/** Результат извлечения одного кадра. */
export interface ExtractedFrame {
  /** file:// URI сохранённого кадра (JPEG). */
  uri: string;
  /** Ширина кадра, px. */
  width: number;
  /** Высота кадра, px. */
  height: number;
}

const VideoFrames = requireNativeModule('VideoFrames');

/**
 * Извлекает РЕАЛЬНЫЙ кадр видео на заданном времени (Android OPTION_CLOSEST /
 * iOS нулевой допуск), в отличие от expo-video-thumbnails, который отдаёт keyframe.
 *
 * @param videoUri file:// URI видео.
 * @param timeMs Время кадра, мс.
 *
 * @example
 * const frame = await extractFrameAtTime(uri, 133); // кадр на 133мс
 */
export function extractFrameAtTime(videoUri: string, timeMs: number): Promise<ExtractedFrame> {
  return VideoFrames.extractFrameAtTime(videoUri, timeMs);
}
