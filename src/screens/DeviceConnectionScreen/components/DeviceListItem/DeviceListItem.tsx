import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { DeviceInfo } from '@/features/device-transfer/types/transfer';
import { colors, radii, spacing } from '@/shared/ui/theme';

/** Пропсы элемента списка устройств. */
export interface DeviceListItemProps {
  /** Найденное устройство. */
  device: DeviceInfo;
  /** Это устройство сейчас подключено. */
  isConnected: boolean;
  /** Нажатие (подключиться). */
  onPress: (device: DeviceInfo) => void;
}

/**
 * Строка устройства в списке результатов сканирования.
 *
 * @example
 * <DeviceListItem device={device} isConnected={false} onPress={connect} />
 */
export function DeviceListItem({ device, isConnected, onPress }: DeviceListItemProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onPress(device)}
      style={({ pressed }) => [styles.root, pressed && styles.pressed]}
    >
      <View style={styles.info}>
        <Text style={styles.name}>{device.name ?? 'Без имени'}</Text>
        <Text style={styles.meta}>
          {device.id}
          {device.rssi != null ? ` · ${device.rssi} dBm` : ''}
        </Text>
      </View>
      {isConnected && <Text style={styles.connected}>подключено</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  pressed: {
    backgroundColor: colors.surfaceElevated,
  },
  info: {
    flex: 1,
    gap: spacing.xs,
  },
  name: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  meta: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  connected: {
    color: colors.success,
    fontSize: 13,
  },
});
