import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ImageAsset } from '@/features/image-library/types/imageAsset';

/** Ключ AsyncStorage со списком изображений библиотеки. */
const STORAGE_KEY = '@image-library/assets';

/**
 * Репозиторий метаданных библиотеки в AsyncStorage.
 * Хранит JSON-массив ImageAsset; файлы изображений лежат отдельно (fileStorageService).
 * При росте требований заменяется на SQLite без изменения вызывающего кода.
 *
 * @example
 * await imageMetadataRepository.add(asset);
 * const all = await imageMetadataRepository.getAll();
 * await imageMetadataRepository.remove(asset.id);
 */
export const imageMetadataRepository = {
  /** Возвращает все изображения библиотеки (новые первыми). */
  async getAll(): Promise<ImageAsset[]> {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    try {
      return JSON.parse(raw) as ImageAsset[];
    } catch {
      // Повреждённые данные не должны ломать приложение — начинаем с пустой библиотеки
      return [];
    }
  },

  /** Добавляет изображение в начало списка. */
  async add(asset: ImageAsset): Promise<void> {
    const assets = await this.getAll();
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([asset, ...assets]));
  },

  /** Удаляет изображение по идентификатору. */
  async remove(assetId: string): Promise<void> {
    const assets = await this.getAll();
    const next = assets.filter((a) => a.id !== assetId);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  },
};
