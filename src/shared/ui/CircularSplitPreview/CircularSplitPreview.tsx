import { Image, StyleSheet, View } from 'react-native';

import { colors } from '@/shared/ui/theme';

/** Пропсы круглого предпросмотра split-кадра (две половины). */
export interface CircularSplitPreviewProps {
  /** URI верхней половины (480×240). */
  topUri: string;
  /** URI нижней половины (480×240). */
  bottomUri: string;
  /** Диаметр круга, px. */
  size: number;
  /**
   * Длительность fade-in при смене картинки, мс (Android). Для покадровой анимации
   * передавайте `0` — иначе каждый кадр «проявляется» ~300мс и выглядит смазанно.
   */
  fadeDuration?: number;
  /** Масштаб изображения внутри физического круга дисплея (1 — полный 480×480 круг). */
  contentScale?: number;
}

/**
 * Круглый предпросмотр split-кадра: верхняя и нижняя половины складываются вертикально
 * и обрезаются по кругу — имитация того, что прошивка собирает из двух JPEG на устройстве.
 *
 * @example
 * <CircularSplitPreview topUri={topUri} bottomUri={botUri} size={280} fadeDuration={0} />
 */
export function CircularSplitPreview({
  topUri,
  bottomUri,
  size,
  fadeDuration,
  contentScale = 1,
}: CircularSplitPreviewProps) {
  const bezelSize = size + 16;
  const imageSize = size * contentScale;
  const halfHeight = imageSize / 2;
  const halfStyle = { width: imageSize, height: halfHeight };
  return (
    <View
      style={[
        styles.bezel,
        { width: bezelSize, height: bezelSize, borderRadius: bezelSize / 2 },
      ]}
    >
      <View style={[styles.screen, { width: size, height: size, borderRadius: size / 2 }]}>
        <View
          style={[
            styles.content,
            { width: imageSize, height: imageSize, borderRadius: imageSize / 2 },
          ]}
        >
          <Image
            source={{ uri: topUri }}
            style={halfStyle}
            resizeMode="cover"
            fadeDuration={fadeDuration}
          />
          <Image
            source={{ uri: bottomUri }}
            style={halfStyle}
            resizeMode="cover"
            fadeDuration={fadeDuration}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bezel: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 2,
    borderColor: colors.border,
  },
  screen: {
    overflow: 'hidden',
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    overflow: 'hidden',
  },
});
