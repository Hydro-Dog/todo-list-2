import { useCallback, useEffect } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';

import type { Routes } from '@/app/navigation/routes';
import type { RootStackScreenProps } from '@/app/navigation/types';
import { useTransferStore } from '@/features/device-transfer/store/transferStore';
import type { DeviceInfo } from '@/features/device-transfer/types/transfer';
import { DeviceListItem } from '@/screens/DeviceConnectionScreen/components/DeviceListItem/DeviceListItem';
import { AppButton } from '@/shared/ui/AppButton/AppButton';
import { BrightnessSlider } from '@/shared/ui/BrightnessSlider/BrightnessSlider';
import { ScreenContainer } from '@/shared/ui/ScreenContainer/ScreenContainer';
import { colors, spacing } from '@/shared/ui/theme';

/**
 * Экран подключения: сканирование BLE-эфира, список найденных устройств,
 * подключение/отключение и текущий статус.
 *
 * @example
 * navigation.navigate(Routes.DeviceConnection);
 */
export function DeviceConnectionScreen(_props: RootStackScreenProps<Routes.DeviceConnection>) {
  const devices = useTransferStore((s) => s.devices);
  const isScanning = useTransferStore((s) => s.isScanning);
  const connectionState = useTransferStore((s) => s.connectionState);
  const connectedDevice = useTransferStore((s) => s.connectedDevice);
  const error = useTransferStore((s) => s.error);
  const startScan = useTransferStore((s) => s.startScan);
  const stopScan = useTransferStore((s) => s.stopScan);
  const connectToDevice = useTransferStore((s) => s.connectToDevice);
  const disconnect = useTransferStore((s) => s.disconnect);
  const brightness = useTransferStore((s) => s.brightness);
  const setBrightness = useTransferStore((s) => s.setBrightness);

  // Останавливаем сканирование при уходе с экрана
  useEffect(() => stopScan, [stopScan]);

  const handleDevicePress = useCallback(
    (device: DeviceInfo) => void connectToDevice(device),
    [connectToDevice],
  );

  return (
    <ScreenContainer>
      <View style={styles.statusBlock}>
        <Text style={styles.statusLabel}>
          {connectionState === 'connected' && connectedDevice
            ? `Подключено: ${connectedDevice.name ?? connectedDevice.id}`
            : connectionState === 'connecting'
              ? 'Подключение…'
              : 'Устройство не подключено'}
        </Text>
        {!!error && <Text style={styles.error}>{error}</Text>}
      </View>

      {connectionState === 'connected' && (
        <View style={styles.brightnessBlock}>
          <BrightnessSlider value={brightness} onChange={setBrightness} />
        </View>
      )}

      <FlatList
        data={devices}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <DeviceListItem
            device={item}
            isConnected={connectedDevice?.id === item.id && connectionState === 'connected'}
            onPress={handleDevicePress}
          />
        )}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          isScanning ? (
            <View style={styles.scanningBlock}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.hint}>Поиск устройств Smart Emblem…</Text>
            </View>
          ) : (
            <Text style={styles.hint}>Нажмите «Scan», чтобы найти устройство рядом.</Text>
          )
        }
        showsVerticalScrollIndicator={false}
      />

      <View style={styles.footer}>
        {connectionState === 'connected' ? (
          <AppButton title="Disconnect" variant="ghost" onPress={() => void disconnect()} />
        ) : (
          <AppButton
            title={isScanning ? 'Stop scan' : 'Scan'}
            onPress={isScanning ? stopScan : startScan}
            loading={connectionState === 'connecting'}
          />
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  statusBlock: {
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  statusLabel: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  error: {
    color: colors.danger,
    fontSize: 13,
  },
  brightnessBlock: {
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.sm,
  },
  listContent: {
    gap: spacing.sm,
    flexGrow: 1,
  },
  scanningBlock: {
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xl,
  },
  hint: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    paddingTop: spacing.xl,
  },
  footer: {
    paddingTop: spacing.md,
  },
});
