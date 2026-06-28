import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { isAnimation, type ImageAsset } from '@/features/image-library/types/imageAsset';
import { appConfig } from '@/shared/config/appConfig';
import { colors, radii, spacing } from '@/shared/ui/theme';
import { formatBytes } from '@/shared/utils/format';

/** Пропсы карточки изображения. */
export interface ImageCardProps {
  /** Изображение библиотеки. */
  asset: ImageAsset;
  /** Нажатие по карточке (открыть предпросмотр). */
  onPress: (asset: ImageAsset) => void;
  /** Нажатие по кнопке удаления. */
  onDelete: (asset: ImageAsset) => void;
}

/**
 * Карточка изображения в гриде библиотеки: круглое превью, имя, размер, удаление.
 *
 * @example
 * <ImageCard asset={asset} onPress={openPreview} onDelete={confirmDelete} />
 */
export function ImageCard({ asset, onPress, onDelete }: ImageCardProps) {
  const contentScale =
    asset.width === appConfig.activeContentSize && asset.height === appConfig.activeContentSize
      ? appConfig.activeRadiusScale
      : 1;
  const imageSize = THUMB_SIZE * contentScale;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onPress(asset)}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.thumbWrapper}>
        <Image
          source={{ uri: asset.localUri }}
          style={[styles.thumb, { width: imageSize, height: imageSize, borderRadius: imageSize / 2 }]}
          resizeMode="cover"
        />
        {isAnimation(asset) && (
          <View style={styles.animationBadge}>
            <Text style={styles.animationBadgeText}>▶ {asset.frameCount ?? 0}</Text>
          </View>
        )}
      </View>
      <Text style={styles.name} numberOfLines={1}>
        {asset.name}
      </Text>
      <Text style={styles.meta}>
        {isAnimation(asset) ? `Анимация · ${asset.fps ?? 10} fps` : formatBytes(asset.sizeBytes)}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Удалить ${asset.name}`}
        onPress={() => onDelete(asset)}
        hitSlop={8}
        style={styles.deleteButton}
      >
        <Text style={styles.deleteIcon}>✕</Text>
      </Pressable>
    </Pressable>
  );
}

const THUMB_SIZE = 110;

const styles = StyleSheet.create({
  card: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  cardPressed: {
    backgroundColor: colors.surfaceElevated,
  },
  thumbWrapper: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    overflow: 'hidden',
    backgroundColor: colors.background,
    marginBottom: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    overflow: 'hidden',
  },
  animationBadge: {
    position: 'absolute',
    bottom: 10,
    alignSelf: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  animationBadgeText: {
    color: colors.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  name: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    maxWidth: '100%',
  },
  meta: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: spacing.xs,
  },
  deleteButton: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  deleteIcon: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 16,
  },
});
