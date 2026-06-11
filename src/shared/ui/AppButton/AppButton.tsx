import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors, radii, spacing } from '@/shared/ui/theme';

/** Визуальный вариант кнопки. */
export type AppButtonVariant = 'primary' | 'danger' | 'ghost';

/** Пропсы кнопки. */
export interface AppButtonProps {
  /** Подпись кнопки. */
  title: string;
  /** Обработчик нажатия. */
  onPress: () => void;
  /** Вариант оформления. */
  variant?: AppButtonVariant;
  /** Кнопка неактивна. */
  disabled?: boolean;
  /** Показать спиннер вместо текста (длительная операция). */
  loading?: boolean;
}

/**
 * Базовая кнопка приложения.
 *
 * @example
 * <AppButton title="Send to device" onPress={handleSend} loading={isSending} />
 * <AppButton title="Удалить" variant="danger" onPress={handleDelete} />
 */
export function AppButton({ title, onPress, variant = 'primary', disabled, loading }: AppButtonProps) {
  const isInactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={isInactive}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        pressed && variant === 'primary' && styles.primaryPressed,
        isInactive && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.textPrimary} />
      ) : (
        <Text style={[styles.title, variant === 'ghost' && styles.ghostTitle]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 50,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  primary: {
    backgroundColor: colors.accent,
  },
  primaryPressed: {
    backgroundColor: colors.accentPressed,
  },
  danger: {
    backgroundColor: colors.danger,
  },
  ghost: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.border,
  },
  disabled: {
    opacity: 0.5,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  ghostTitle: {
    color: colors.textSecondary,
  },
});
