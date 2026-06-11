import { StyleSheet, View } from 'react-native';

import { colors, radii } from '@/shared/ui/theme';

/** Пропсы индикатора прогресса. */
export interface ProgressBarProps {
  /** Прогресс 0–100. */
  progress: number;
}

/**
 * Горизонтальный индикатор прогресса 0–100%.
 *
 * @example
 * <ProgressBar progress={42} />
 */
export function ProgressBar({ progress }: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, progress));
  return (
    <View style={styles.track} accessibilityRole="progressbar">
      <View style={[styles.fill, { width: `${clamped}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 8,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceElevated,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.sm,
    backgroundColor: colors.accent,
  },
});
