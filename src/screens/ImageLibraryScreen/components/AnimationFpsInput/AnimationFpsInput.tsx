import { Text, TextInput, StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/shared/ui/theme';

/** Пропсы поля лимита FPS для импорта видео. */
export interface AnimationFpsInputProps {
  /** Текущее значение лимита FPS. */
  value: number;
  /** Минимальное допустимое значение FPS. */
  min: number;
  /** Максимальное допустимое значение FPS. */
  max: number;
  /** Изменение лимита FPS пользователем. */
  onChange: (value: number) => void;
  /** Поле временно недоступно. */
  disabled?: boolean;
}

/**
 * Поле настройки лимита FPS для следующего импорта видео.
 *
 * @example
 * <AnimationFpsInput value={18} min={1} max={30} onChange={setAnimationFpsLimit} />
 */
export function AnimationFpsInput({
  value,
  min,
  max,
  onChange,
  disabled,
}: AnimationFpsInputProps) {
  return (
    <View style={styles.root}>
      <Text style={styles.label}>Video FPS</Text>
      <TextInput
        accessibilityLabel="Video FPS limit"
        value={String(value)}
        onChangeText={(text) => onChange(Number.parseInt(text, 10))}
        editable={!disabled}
        keyboardType="number-pad"
        maxLength={2}
        selectTextOnFocus
        style={[styles.input, disabled && styles.disabled]}
      />
      <Text style={styles.range}>
        {min}-{max}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    minHeight: 50,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 13,
    flex: 1,
  },
  input: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: spacing.xs,
    minWidth: spacing.xl,
  },
  disabled: {
    opacity: 0.5,
  },
  range: {
    color: colors.textSecondary,
    fontSize: 12,
  },
});
