import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/shared/ui/theme';

/**
 * Заглушка пустой библиотеки с подсказкой, что делать дальше.
 *
 * @example
 * <FlatList ListEmptyComponent={<EmptyLibrary />} … />
 */
export function EmptyLibrary() {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>Библиотека пуста</Text>
      <Text style={styles.hint}>
        Нажмите «Add image», чтобы выбрать картинку из галереи — она будет подготовлена под круглый
        активный контент 288×288.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    paddingTop: 120,
    paddingHorizontal: spacing.xl,
  },
  title: {
    color: colors.textPrimary,
    fontSize: 18,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  hint: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});
