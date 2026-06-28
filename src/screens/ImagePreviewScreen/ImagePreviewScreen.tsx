import { useEffect } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Routes } from '@/app/navigation/routes';
import type { RootStackScreenProps } from '@/app/navigation/types';
import { useTransferStore } from '@/features/device-transfer/store/transferStore';
import { useImageLibraryStore } from '@/features/image-library/store/imageLibraryStore';
import { isAnimation } from '@/features/image-library/types/imageAsset';
import { AnimatedPreview } from '@/screens/ImagePreviewScreen/components/AnimatedPreview/AnimatedPreview';
import { TransferProgress } from '@/screens/ImagePreviewScreen/components/TransferProgress/TransferProgress';
import { appConfig } from '@/shared/config/appConfig';
import { AppButton } from '@/shared/ui/AppButton/AppButton';
import { CircularImagePreview } from '@/shared/ui/CircularImagePreview/CircularImagePreview';
import { ScreenContainer } from '@/shared/ui/ScreenContainer/ScreenContainer';
import { colors, spacing } from '@/shared/ui/theme';
import { formatBytes } from '@/shared/utils/format';

/**
 * Экран предпросмотра: круглое превью «как на устройстве»,
 * метаданные и отправка на устройство с прогрессом.
 *
 * @example
 * navigation.navigate(Routes.ImagePreview, { assetId: asset.id });
 */
export function ImagePreviewScreen({ route }: RootStackScreenProps<Routes.ImagePreview>) {
  const { assetId } = route.params;
  const { width } = useWindowDimensions();

  const asset = useImageLibraryStore((s) => s.assets.find((a) => a.id === assetId) ?? null);

  const status = useTransferStore((s) => s.status);
  const progress = useTransferStore((s) => s.progress);
  const error = useTransferStore((s) => s.error);
  const sendAsset = useTransferStore((s) => s.sendAsset);
  const resetTransfer = useTransferStore((s) => s.resetTransfer);

  // Сбрасываем статус отправки при уходе с экрана
  useEffect(() => resetTransfer, [resetTransfer]);

  if (!asset) {
    return (
      <ScreenContainer>
        <View style={styles.center}>
          <Text style={styles.missing}>Изображение не найдено — возможно, оно было удалено.</Text>
        </View>
      </ScreenContainer>
    );
  }

  const isBusy = status === 'preparing' || status === 'sending';
  const previewSize = Math.min(width - spacing.xl * 2, 320);
  const animated = isAnimation(asset);
  const contentScale =
    asset.width === appConfig.activeContentSize && asset.height === appConfig.activeContentSize
      ? appConfig.activeRadiusScale
      : 1;

  return (
    <ScreenContainer>
      <View style={styles.center}>
        {animated && asset.framesDir ? (
          <AnimatedPreview
            framesDir={asset.framesDir}
            frameCount={asset.frameCount ?? 0}
            fps={asset.fps ?? 10}
            size={previewSize}
            contentScale={contentScale}
          />
        ) : (
          <CircularImagePreview uri={asset.localUri} size={previewSize} contentScale={contentScale} />
        )}
        <Text style={styles.name}>{asset.name}</Text>
        <Text style={styles.meta}>
          {animated
            ? `Анимация · ${asset.frameCount ?? 0} кадров · ${asset.fps ?? 10} fps`
            : `${asset.width}×${asset.height} · ${formatBytes(asset.sizeBytes)}`}
        </Text>
      </View>
      <View style={styles.footer}>
        <TransferProgress status={status} progress={progress} error={error} />
        <AppButton
          title={status === 'success' ? 'Send again' : 'Send to device'}
          onPress={() => void sendAsset(asset)}
          loading={isBusy}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    color: colors.textPrimary,
    fontSize: 17,
    fontWeight: '600',
    marginTop: spacing.lg,
  },
  meta: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: spacing.xs,
  },
  missing: {
    color: colors.textSecondary,
    fontSize: 15,
    textAlign: 'center',
  },
  footer: {
    gap: spacing.md,
  },
});
