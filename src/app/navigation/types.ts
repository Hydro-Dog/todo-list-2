import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { Routes } from '@/app/navigation/routes';

/**
 * Параметры экранов корневого стека.
 *
 * @example
 * type Props = RootStackScreenProps<Routes.ImagePreview>;
 * function ImagePreviewScreen({ route }: Props) { route.params.assetId; }
 */
export type RootStackParamList = {
  [Routes.ImageLibrary]: undefined;
  [Routes.ImagePreview]: { assetId: string };
  [Routes.DeviceConnection]: undefined;
};

/** Типизированные пропсы экрана корневого стека. */
export type RootStackScreenProps<T extends keyof RootStackParamList> = NativeStackScreenProps<
  RootStackParamList,
  T
>;
