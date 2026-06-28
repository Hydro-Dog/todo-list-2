import { create } from 'zustand';

import { imageLibraryService } from '@/features/image-library/services/imageLibraryService';
import type { ImageAsset } from '@/features/image-library/types/imageAsset';
import { appConfig } from '@/shared/config/appConfig';
import { getErrorMessage } from '@/shared/utils/format';
import { clampAnimationFps } from '@/shared/video-processing/animationFps';

/** Состояние и действия библиотеки изображений. */
interface ImageLibraryState {
  /** Все изображения библиотеки (новые первыми). */
  assets: ImageAsset[];
  /** Идентификатор выбранного изображения. */
  selectedAssetId: string | null;
  /** Идёт первоначальная загрузка библиотеки. */
  isLoading: boolean;
  /** Идёт добавление нового изображения. */
  isAdding: boolean;
  /** Идёт подготовка анимации (нарезка кадров). */
  isPreparingAnimation: boolean;
  /** Прогресс подготовки анимации, 0–100. */
  animationProgress: number;
  /** Пользовательский лимит FPS для импорта видео. */
  animationFpsLimit: number;
  /** Текст последней ошибки (показывается в UI). */
  error: string | null;

  /** Загружает библиотеку из хранилища. */
  loadLibrary: () => Promise<void>;
  /** Добавляет изображение из галереи. Возвращает добавленный asset или null при отмене. */
  addImage: () => Promise<ImageAsset | null>;
  /** Добавляет анимацию из видео. Возвращает добавленный asset или null при отмене. */
  addAnimation: () => Promise<ImageAsset | null>;
  /** Устанавливает лимит FPS для следующего импорта видео. */
  setAnimationFpsLimit: (fps: number) => void;
  /** Удаляет изображение из библиотеки. */
  removeImage: (assetId: string) => Promise<void>;
  /** Выбирает изображение (null — сброс выбора). */
  selectAsset: (assetId: string | null) => void;
  /** Сбрасывает текст ошибки. */
  clearError: () => void;
}

/**
 * Zustand-store библиотеки изображений. Единственная точка доступа UI
 * к операциям с библиотекой — сервисы и файловая система скрыты за действиями стора.
 *
 * @example
 * const assets = useImageLibraryStore((s) => s.assets);
 * const addImage = useImageLibraryStore((s) => s.addImage);
 * await addImage();
 */
export const useImageLibraryStore = create<ImageLibraryState>((set, get) => ({
  assets: [],
  selectedAssetId: null,
  isLoading: false,
  isAdding: false,
  isPreparingAnimation: false,
  animationProgress: 0,
  animationFpsLimit: appConfig.animation.defaultCaptureFps,
  error: null,

  loadLibrary: async () => {
    set({ isLoading: true, error: null });
    try {
      const assets = await imageLibraryService.loadLibrary();
      set({ assets, isLoading: false });
    } catch (error) {
      set({ error: getErrorMessage(error), isLoading: false });
    }
  },

  addImage: async () => {
    set({ isAdding: true, error: null });
    try {
      const asset = await imageLibraryService.addImageFromGallery();
      if (asset) {
        set((state) => ({ assets: [asset, ...state.assets], isAdding: false }));
      } else {
        set({ isAdding: false });
      }
      return asset;
    } catch (error) {
      set({ error: getErrorMessage(error), isAdding: false });
      return null;
    }
  },

  addAnimation: async () => {
    set({ isPreparingAnimation: true, animationProgress: 0, error: null });
    try {
      const asset = await imageLibraryService.addAnimationFromGallery(
        get().animationFpsLimit,
        (progress) => set({ animationProgress: progress }),
      );
      if (asset) {
        set((state) => ({ assets: [asset, ...state.assets], isPreparingAnimation: false }));
      } else {
        set({ isPreparingAnimation: false });
      }
      return asset;
    } catch (error) {
      set({ error: getErrorMessage(error), isPreparingAnimation: false });
      return null;
    }
  },

  setAnimationFpsLimit: (fps) => set({ animationFpsLimit: clampAnimationFps(fps) }),

  removeImage: async (assetId) => {
    const asset = get().assets.find((a) => a.id === assetId);
    if (!asset) {
      return;
    }
    try {
      await imageLibraryService.removeImage(asset);
      set((state) => ({
        assets: state.assets.filter((a) => a.id !== assetId),
        selectedAssetId: state.selectedAssetId === assetId ? null : state.selectedAssetId,
      }));
    } catch (error) {
      set({ error: getErrorMessage(error) });
    }
  },

  selectAsset: (assetId) => set({ selectedAssetId: assetId }),

  clearError: () => set({ error: null }),
}));

/**
 * Селектор выбранного изображения.
 *
 * @example
 * const selected = useImageLibraryStore(selectSelectedAsset);
 */
export function selectSelectedAsset(state: ImageLibraryState): ImageAsset | null {
  return state.assets.find((a) => a.id === state.selectedAssetId) ?? null;
}
