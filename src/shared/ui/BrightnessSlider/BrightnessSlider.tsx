import Slider from '@react-native-community/slider';
import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/shared/ui/theme';

/** Пропсы регулятора яркости. */
export interface BrightnessSliderProps {
  /** Текущая яркость 0–100. */
  value: number;
  /** Изменение во время перетаскивания (часто; для троттленой отправки). */
  onChange: (level: number) => void;
  /** Слайдер неактивен (например, нет подключения). */
  disabled?: boolean;
}

/**
 * Регулятор яркости дисплея устройства (0–100%).
 *
 * @example
 * <BrightnessSlider value={brightness} onChange={setBrightness} disabled={!connected} />
 */
export function BrightnessSlider({ value, onChange, disabled }: BrightnessSliderProps) {
  return (
    <View style={[styles.root, disabled && styles.disabled]}>
      <View style={styles.header}>
        <Text style={styles.label}>Яркость</Text>
        <Text style={styles.value}>{Math.round(value)}%</Text>
      </View>
      <Slider
        style={styles.slider}
        minimumValue={0}
        maximumValue={100}
        step={1}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        minimumTrackTintColor={colors.accent}
        maximumTrackTintColor={colors.surfaceElevated}
        thumbTintColor={colors.accent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.xs,
  },
  disabled: {
    opacity: 0.5,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  value: {
    color: colors.textSecondary,
    fontSize: 13,
  },
  slider: {
    width: '100%',
    height: 40,
  },
});
