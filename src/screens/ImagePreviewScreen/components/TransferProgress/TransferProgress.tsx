import { StyleSheet, Text, View } from 'react-native';

import type { TransferStatus } from '@/features/device-transfer/types/transfer';
import { ProgressBar } from '@/shared/ui/ProgressBar/ProgressBar';
import { colors, spacing } from '@/shared/ui/theme';

/** Пропсы блока статуса отправки. */
export interface TransferProgressProps {
  /** Текущий статус отправки. */
  status: TransferStatus;
  /** Прогресс 0–100. */
  progress: number;
  /** Текст ошибки (для status === 'error'). */
  error: string | null;
}

/** Человекочитаемые подписи статусов. */
const STATUS_LABELS: Record<TransferStatus, string> = {
  idle: '',
  preparing: 'Подготовка…',
  sending: 'Отправка…',
  success: 'Готово — изображение на устройстве',
  error: 'Ошибка отправки',
};

/**
 * Блок статуса отправки: прогресс-бар + текст состояния/ошибки.
 * При статусе `idle` ничего не рендерит.
 *
 * @example
 * <TransferProgress status={status} progress={progress} error={error} />
 */
export function TransferProgress({ status, progress, error }: TransferProgressProps) {
  if (status === 'idle') {
    return null;
  }
  const showBar = status === 'preparing' || status === 'sending';
  return (
    <View style={styles.root}>
      {showBar && <ProgressBar progress={status === 'preparing' ? 0 : progress} />}
      <Text
        style={[
          styles.label,
          status === 'success' && styles.labelSuccess,
          status === 'error' && styles.labelError,
        ]}
      >
        {status === 'sending' ? `${STATUS_LABELS.sending} ${progress}%` : STATUS_LABELS[status]}
      </Text>
      {status === 'error' && !!error && <Text style={styles.errorDetails}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing.sm,
  },
  label: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  labelSuccess: {
    color: colors.success,
  },
  labelError: {
    color: colors.danger,
  },
  errorDetails: {
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: 'center',
  },
});
