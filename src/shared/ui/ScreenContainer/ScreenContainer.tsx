import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/shared/ui/theme';

/** Пропсы контейнера экрана. */
export interface ScreenContainerProps extends PropsWithChildren {
  /** Не добавлять горизонтальные отступы (для списков на всю ширину). */
  noHorizontalPadding?: boolean;
}

/**
 * Базовый контейнер экрана: тёмный фон + безопасные зоны + стандартные отступы.
 *
 * @example
 * <ScreenContainer>
 *   <Text>Контент экрана</Text>
 * </ScreenContainer>
 */
export function ScreenContainer({ children, noHorizontalPadding }: ScreenContainerProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.root,
        { paddingBottom: Math.max(insets.bottom, spacing.md) },
        !noHorizontalPadding && styles.horizontalPadding,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  horizontalPadding: {
    paddingHorizontal: spacing.md,
  },
});
