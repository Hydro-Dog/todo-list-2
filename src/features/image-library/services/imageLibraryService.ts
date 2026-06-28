import * as ImagePicker from 'expo-image-picker';

import { imageMetadataRepository } from '@/features/image-library/services/imageMetadataRepository';
import { isAnimation, type ImageAsset } from '@/features/image-library/types/imageAsset';
import { appConfig } from '@/shared/config/appConfig';
import { fileStorageService } from '@/shared/filesystem/fileStorageService';
import { imageProcessingService } from '@/shared/image-processing/imageProcessingService';
import { createId } from '@/shared/utils/id';
import {
  animationProcessingService,
  type PrepareProgressCallback,
} from '@/shared/video-processing/animationProcessingService';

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
   * Полный сценарий добавления: галерея → подготовка 384×384 JPEG →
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

  /**
   * Полный сценарий добавления анимации: видео-пикер → нарезка кадров →
   * подготовка 384×384 JPEG → сохранение кадров → запись метаданных.
   * @param fpsLimit Пользовательский лимит FPS для импорта видео.
   * @param onProgress Прогресс подготовки кадров 0–100 (этап долгий).
   * @returns Добавленный ассет-анимация или `null`, если выбор отменён.
   */
  async addAnimationFromGallery(
    fpsLimit: number,
    onProgress?: PrepareProgressCallback,
  ): Promise<ImageAsset | null> {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Нет доступа к галерее. Разрешите доступ к видео в настройках.');
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      quality: 1,
    });
    if (result.canceled || result.assets.length === 0) {
      return null;
    }

    const picked = result.assets[0];
    const id = createId();
    const prepared = await animationProcessingService.prepareAnimation(
      picked.uri,
      picked.duration ?? 0,
      id,
      fpsLimit,
      onProgress,
    );
    if (prepared.frameCount === 0) {
      throw new Error('Не удалось извлечь кадры из видео');
    }

    const asset: ImageAsset = {
      id,
      name: picked.fileName ?? `anim-${id.slice(0, 8)}`,
      localUri: prepared.posterUri,
      width: appConfig.activeContentSize,
      height: appConfig.activeContentSize,
      createdAt: new Date().toISOString(),
      kind: 'animation',
      framesDir: prepared.framesDir,
      frameCount: prepared.frameCount,
      fps: prepared.fps,
    };
    await imageMetadataRepository.add(asset);
    return asset;
  },

  /** Удаляет ассет: файлы (для анимации — всю папку кадров) и запись метаданных. */
  async removeImage(asset: ImageAsset): Promise<void> {
    if (isAnimation(asset) && asset.framesDir) {
      fileStorageService.deleteAnimation(asset.framesDir); // постер лежит внутри папки
    } else {
      fileStorageService.deleteImage(asset.localUri);
    }
    await imageMetadataRepository.remove(asset.id);
  },
};
