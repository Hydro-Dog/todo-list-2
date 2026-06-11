import * as ImagePicker from 'expo-image-picker';

import { imageMetadataRepository } from '@/features/image-library/services/imageMetadataRepository';
import type { ImageAsset } from '@/features/image-library/types/imageAsset';
import { fileStorageService } from '@/shared/filesystem/fileStorageService';
import { imageProcessingService } from '@/shared/image-processing/imageProcessingService';
import { createId } from '@/shared/utils/id';

/**
 * Доменный сервис библиотеки изображений: оркестрирует выбор из галереи,
 * подготовку под устройство, сохранение файла и метаданных.
 * UI с этим сервисом напрямую не работает — только через zustand-store.
 *
 * @example
 * const assets = await imageLibraryService.loadLibrary();
 * const added = await imageLibraryService.addImageFromGallery(); // null, если отменили выбор
 * await imageLibraryService.removeImage(added!);
 */
export const imageLibraryService = {
  /** Загружает все изображения библиотеки. */
  async loadLibrary(): Promise<ImageAsset[]> {
    return imageMetadataRepository.getAll();
  },

  /**
   * Полный сценарий добавления: галерея → подготовка 480×480 JPEG →
   * постоянное хранилище → запись метаданных.
   * @returns Добавленный ImageAsset или `null`, если пользователь отменил выбор.
   */
  async addImageFromGallery(): Promise<ImageAsset | null> {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Нет доступа к галерее. Разрешите доступ к фото в настройках.');
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
    });
    if (result.canceled || result.assets.length === 0) {
      return null;
    }

    const picked = result.assets[0];
    const processed = await imageProcessingService.prepareForDevice(
      picked.uri,
      picked.width,
      picked.height,
    );

    const id = createId();
    const saved = await fileStorageService.saveImage(processed.uri, `${id}.jpg`);

    const asset: ImageAsset = {
      id,
      name: picked.fileName ?? `image-${id.slice(0, 8)}.jpg`,
      localUri: saved.uri,
      width: processed.width,
      height: processed.height,
      sizeBytes: saved.sizeBytes,
      createdAt: new Date().toISOString(),
    };
    await imageMetadataRepository.add(asset);
    return asset;
  },

  /** Удаляет изображение: и файл, и запись метаданных. */
  async removeImage(asset: ImageAsset): Promise<void> {
    fileStorageService.deleteImage(asset.localUri);
    await imageMetadataRepository.remove(asset.id);
  },
};
