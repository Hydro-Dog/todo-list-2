import { create } from 'zustand';

import { createDeviceTransport } from '@/features/device-transfer/services/deviceTransport';
import type { DeviceInfo, TransferStatus } from '@/features/device-transfer/types/transfer';
import { isAnimation, type ImageAsset } from '@/features/image-library/types/imageAsset';
import { getErrorMessage } from '@/shared/utils/format';
import { throttle } from '@/shared/utils/throttle';

/** Состояние подключения к устройству. */
export type ConnectionState = 'disconnected' | 'connecting' | 'connected';

/** Состояние и действия отправки изображения на устройство. */
interface TransferState {
  /** Текущий статус отправки. */
  status: TransferStatus;
  /** Прогресс передачи, 0–100. */
  progress: number;
  /** Текст последней ошибки отправки/подключения. */
  error: string | null;
  /** Найденные при сканировании устройства. */
  devices: DeviceInfo[];
  /** Идёт сканирование эфира. */
  isScanning: boolean;
  /** Состояние подключения. */
  connectionState: ConnectionState;
  /** Подключённое устройство. */
  connectedDevice: DeviceInfo | null;
  /** Текущая яркость дисплея, 0–100. */
  brightness: number;

  /** Запускает сканирование устройств. */
  startScan: () => void;
  /** Останавливает сканирование. */
  stopScan: () => void;
  /** Подключается к устройству из списка найденных. */
  connectToDevice: (device: DeviceInfo) => Promise<void>;
  /** Отключается от устройства. */
  disconnect: () => Promise<void>;
  /** Отправляет ассет (картинку или анимацию) на устройство; диспатч по `kind`. */
  sendAsset: (asset: ImageAsset) => Promise<void>;
  /** Меняет яркость дисплея (0–100): обновляет UI сразу, на устройство шлёт троттлено. */
  setBrightness: (level: number) => void;
  /** Сбрасывает статус отправки в idle (например, при уходе с экрана). */
  resetTransfer: () => void;
}

/**
 * Zustand-store отправки на устройство. Прячет транспорт за действиями —
 * экраны не знают, BLE это или mock.
 *
 * @example
 * const sendImage = useTransferStore((s) => s.sendImage);
 * const progress = useTransferStore((s) => s.progress);
 * await sendImage(asset);
 */
export const useTransferStore = create<TransferState>((set, get) => {
  const transport = createDeviceTransport();

  // Троттлим запись яркости по BLE (~10/сек), но финальное значение всегда долетает.
  const pushBrightness = throttle((level: number) => {
    if (get().connectionState !== 'connected') {
      return;
    }
    transport.setBrightness(level).catch((error) => set({ error: getErrorMessage(error) }));
  }, 100);

  return {
    status: 'idle',
    progress: 0,
    error: null,
    devices: [],
    isScanning: false,
    connectionState: 'disconnected',
    connectedDevice: null,
    brightness: 100,

    startScan: () => {
      set({ devices: [], isScanning: true, error: null });
      transport.startScan(
        (device) =>
          set((state) =>
            state.devices.some((d) => d.id === device.id)
              ? state
              : { devices: [...state.devices, device] },
          ),
        (error) => set({ isScanning: false, error: getErrorMessage(error) }),
      );
    },

    stopScan: () => {
      transport.stopScan();
      set({ isScanning: false });
    },

    connectToDevice: async (device) => {
      get().stopScan();
      set({ connectionState: 'connecting', error: null });
      try {
        transport.selectDevice(device);
        await transport.connect();
        set({ connectionState: 'connected', connectedDevice: transport.getConnectedDevice() ?? device });
        // Прошивка после ребута стартует со 100 — синхронизируем текущее значение из приложения.
        transport.setBrightness(get().brightness).catch(() => undefined);
      } catch (error) {
        set({ connectionState: 'disconnected', error: getErrorMessage(error) });
      }
    },

    disconnect: async () => {
      try {
        await transport.disconnect();
      } finally {
        set({ connectionState: 'disconnected', connectedDevice: null });
      }
    },

    sendAsset: async (asset) => {
      set({ status: 'preparing', progress: 0, error: null });
      const onProgress = (progress: number) => set({ status: 'sending', progress });
      try {
        if (isAnimation(asset)) {
          await transport.sendAnimation(asset, onProgress);
        } else {
          await transport.sendImage(asset, onProgress);
        }
        set({
          status: 'success',
          progress: 100,
          connectionState: 'connected',
          connectedDevice: transport.getConnectedDevice(),
        });
      } catch (error) {
        set({ status: 'error', error: getErrorMessage(error) });
      }
    },

    setBrightness: (level) => {
      const clamped = Math.max(0, Math.min(100, Math.round(level)));
      set({ brightness: clamped }); // UI обновляем мгновенно
      pushBrightness(clamped); // на устройство — троттлено
    },

    resetTransfer: () => set({ status: 'idle', progress: 0, error: null }),
  };
});
