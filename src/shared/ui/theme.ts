/**
 * Дизайн-токены приложения (тёмная тема под автомобильную тематику).
 * Единственный источник цветов/отступов — компоненты не хардкодят значения.
 *
 * @example
 * import { colors, spacing } from '@/shared/ui/theme';
 * const styles = StyleSheet.create({ root: { backgroundColor: colors.background, padding: spacing.md } });
 */
export const colors = {
  /** Основной фон экранов. */
  background: '#0b0f14',
  /** Фон карточек и поверхностей. */
  surface: '#161c24',
  /** Приподнятая поверхность (модалки, активные элементы). */
  surfaceElevated: '#1f2733',
  /** Границы и разделители. */
  border: '#2a3441',
  /** Акцент (кнопки, прогресс) — BMW-синий. */
  accent: '#1c69d4',
  /** Акцент в нажатом состоянии. */
  accentPressed: '#1556ad',
  /** Основной текст. */
  textPrimary: '#eef2f6',
  /** Вторичный текст. */
  textSecondary: '#8b97a5',
  /** Ошибки и удаление. */
  danger: '#e35d6a',
  /** Успех. */
  success: '#3ccf91',
} as const;

/** Шкала отступов, px. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

/** Радиусы скругления, px. */
export const radii = {
  sm: 8,
  md: 12,
  lg: 20,
} as const;
