import { Image, StyleSheet, View } from 'react-native';

import { colors } from '@/shared/ui/theme';

/** Пропсы круглого предпросмотра. */
export interface CircularImagePreviewProps {
  /** URI изображения. */
  uri: string;
  /** Диаметр круга, px. */
  size: number;
  /**
   * Длительность fade-in при смене картинки, мс (Android). Для покадровой анимации
   * передавайте `0` — иначе каждый кадр «проявляется» ~300мс и выглядит смазанно.
   */
  fadeDuration?: number;
}

/**
 * Круглый предпросмотр, имитирующий дисплей устройства:
 * изображение обрезается по кругу, вокруг — «безель» как у эмблемы.
 *
 * @example
 * <CircularImagePreview uri={asset.localUri} size={280} />
 */
export function CircularImagePreview({ uri, size, fadeDuration }: CircularImagePreviewProps) {
  const bezelSize = size + 16;
  return (
    <View
      style={[
        styles.bezel,
        { width: bezelSize, height: bezelSize, borderRadius: bezelSize / 2 },
      ]}
    >
      <View style={[styles.screen, { width: size, height: size, borderRadius: size / 2 }]}>
        <Image
          source={{ uri }}
          style={styles.image}
          resizeMode="cover"
          fadeDuration={fadeDuration}
        />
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
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
