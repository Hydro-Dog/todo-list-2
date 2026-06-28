import { useCallback, useEffect } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { Routes } from '@/app/navigation/routes';
import type { RootStackScreenProps } from '@/app/navigation/types';
import { useTransferStore } from '@/features/device-transfer/store/transferStore';
import { useImageLibraryStore } from '@/features/image-library/store/imageLibraryStore';
import type { ImageAsset } from '@/features/image-library/types/imageAsset';
import { AnimationFpsInput } from '@/screens/ImageLibraryScreen/components/AnimationFpsInput/AnimationFpsInput';
import { EmptyLibrary } from '@/screens/ImageLibraryScreen/components/EmptyLibrary/EmptyLibrary';
import { ImageCard } from '@/screens/ImageLibraryScreen/components/ImageCard/ImageCard';
import { appConfig } from '@/shared/config/appConfig';
import { AppButton } from '@/shared/ui/AppButton/AppButton';
import { ScreenContainer } from '@/shared/ui/ScreenContainer/ScreenContainer';
import { colors, spacing } from '@/shared/ui/theme';

/**
 * Экран библиотеки: грид загруженных картинок, добавление из галереи,
 * удаление, переход к предпросмотру и к экрану подключения устройства.
 *
 * @example
 * <Stack.Screen name={Routes.ImageLibrary} component={ImageLibraryScreen} />
 */
export function ImageLibraryScreen({ navigation }: RootStackScreenProps<Routes.ImageLibrary>) {
  const assets = useImageLibraryStore((s) => s.assets);
  const isAdding = useImageLibraryStore((s) => s.isAdding);
  const isPreparingAnimation = useImageLibraryStore((s) => s.isPreparingAnimation);
  const animationProgress = useImageLibraryStore((s) => s.animationProgress);
  const animationFpsLimit = useImageLibraryStore((s) => s.animationFpsLimit);
  const error = useImageLibraryStore((s) => s.error);
  const loadLibrary = useImageLibraryStore((s) => s.loadLibrary);
  const addImage = useImageLibraryStore((s) => s.addImage);
  const addAnimation = useImageLibraryStore((s) => s.addAnimation);
  const setAnimationFpsLimit = useImageLibraryStore((s) => s.setAnimationFpsLimit);
  const removeImage = useImageLibraryStore((s) => s.removeImage);
  const selectAsset = useImageLibraryStore((s) => s.selectAsset);
  const clearError = useImageLibraryStore((s) => s.clearError);

  const connectionState = useTransferStore((s) => s.connectionState);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  // Кнопка статуса устройства в шапке: точка-индикатор + переход к подключению
  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate(Routes.DeviceConnection)}
          hitSlop={8}
          style={styles.deviceButton}
        >
          <View
            style={[
              styles.statusDot,
              connectionState === 'connected' ? styles.statusConnected : styles.statusDisconnected,
            ]}
          />
          <Text style={styles.deviceButtonText}>Device</Text>
        </Pressable>
      ),
    });
  }, [navigation, connectionState]);

  // Ошибки библиотеки показываем алертом и сбрасываем
  useEffect(() => {
    if (error) {
      Alert.alert('Ошибка', error, [{ text: 'OK', onPress: clearError }]);
    }
  }, [error, clearError]);

  const openPreview = useCallback(
    (asset: ImageAsset) => {
      selectAsset(asset.id);
      navigation.navigate(Routes.ImagePreview, { assetId: asset.id });
    },
    [navigation, selectAsset],
  );

  const confirmDelete = useCallback(
    (asset: ImageAsset) => {
      Alert.alert('Удалить изображение?', asset.name, [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Удалить', style: 'destructive', onPress: () => void removeImage(asset.id) },
      ]);
    },
    [removeImage],
  );

  return (
    <ScreenContainer>
      <FlatList
        data={assets}
        keyExtractor={(item) => item.id}
        numColumns={2}
        renderItem={({ item }) => (
          <ImageCard asset={item} onPress={openPreview} onDelete={confirmDelete} />
        )}
        columnWrapperStyle={styles.column}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={<EmptyLibrary />}
        showsVerticalScrollIndicator={false}
      />
      <View style={styles.actions}>
        <AppButton title="Add image" onPress={() => void addImage()} loading={isAdding} />
        <View style={styles.videoActions}>
          <AnimationFpsInput
            value={animationFpsLimit}
            min={appConfig.animation.minCaptureFps}
            max={appConfig.animation.maxCaptureFps}
            onChange={setAnimationFpsLimit}
            disabled={isPreparingAnimation}
          />
          <AppButton
            title={isPreparingAnimation ? `Подготовка ${animationProgress}%` : 'Add video'}
            variant="ghost"
            onPress={() => void addAnimation()}
            disabled={isPreparingAnimation}
          />
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  actions: {
    gap: spacing.md,
  },
  videoActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  column: {
    gap: spacing.md,
  },
  listContent: {
    gap: spacing.md,
    paddingVertical: spacing.md,
    flexGrow: 1,
  },
  deviceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  deviceButtonText: {
    color: colors.textPrimary,
    fontSize: 15,
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  statusConnected: {
    backgroundColor: colors.success,
  },
  statusDisconnected: {
    backgroundColor: colors.textSecondary,
  },
});
