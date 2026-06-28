import { appConfig } from '@/shared/config/appConfig';

/**
 * Нормализует пользовательский лимит FPS для импорта видео.
 * Значение округляется и ограничивается диапазоном из `appConfig.animation`.
 *
 * @param fps Желаемая частота кадров.
 * @returns Безопасная частота кадров для нарезки MJPEG.
 *
 * @example
 * const fps = clampAnimationFps(28.7); // 29
 */
export function clampAnimationFps(fps: number): number {
  if (!Number.isFinite(fps)) {
    return appConfig.animation.defaultCaptureFps;
  }
  return Math.max(
    appConfig.animation.minCaptureFps,
    Math.min(appConfig.animation.maxCaptureFps, Math.round(fps)),
  );
}
