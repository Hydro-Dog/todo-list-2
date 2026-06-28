import { useEffect, useState } from 'react';

import { fileStorageService } from '@/shared/filesystem/fileStorageService';
import { CircularSplitPreview } from '@/shared/ui/CircularSplitPreview/CircularSplitPreview';

/** Пропсы анимированного превью. */
export interface AnimatedPreviewProps {
  /** Папка с кадрами анимации. */
  framesDir: string;
  /** Число кадров. */
  frameCount: number;
  /** Частота воспроизведения, кадр/с. */
  fps: number;
  /** Диаметр круга, px. */
  size: number;
  /** Масштаб кадра внутри физического круга превью. */
  contentScale: number;
}

/**
 * Крутит кадры анимации в круглом превью (имитация устройства).
 * URI кадров строятся по пути (без обращения к ФС), сами кадры читает `<Image>`.
 *
 * @example
 * <AnimatedPreview framesDir={asset.framesDir!} frameCount={30} fps={30} size={280} contentScale={1} />
 */
export function AnimatedPreview({
  framesDir,
  frameCount,
  fps,
  size,
  contentScale,
}: AnimatedPreviewProps) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (frameCount <= 1) {
      return;
    }
    // Без жёсткого клампа 50мс (он капал превью на 20fps); пол — 16мс (~60fps).
    const intervalMs = Math.max(16, Math.round(1000 / (fps || 10)));
    const timer = setInterval(() => setIndex((i) => (i + 1) % frameCount), intervalMs);
    return () => clearInterval(timer);
  }, [framesDir, frameCount, fps]);

  const topUri = fileStorageService.animationFrameUri(framesDir, index, 'top');
  const bottomUri = fileStorageService.animationFrameUri(framesDir, index, 'bottom');
  // fadeDuration=0 — иначе на Android каждый кадр «проявляется» ~300мс (смаз).
  return (
    <CircularSplitPreview
      topUri={topUri}
      bottomUri={bottomUri}
      size={size}
      fadeDuration={0}
      contentScale={contentScale}
    />
  );
}
