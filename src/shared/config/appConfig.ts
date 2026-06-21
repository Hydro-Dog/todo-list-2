/**
 * Общая конфигурация приложения.
 *
 * @example
 * import { appConfig } from '@/shared/config/appConfig';
 * const size = appConfig.displaySize; // 480
 */
export const appConfig = {
  /** Размер круглого дисплея устройства, px (480×480). */
  displaySize: 480,
  /** Качество JPEG при подготовке изображения (0–1). */
  jpegQuality: 0.85,
  /**
   * Использовать mock-транспорт вместо реального BLE.
   * По умолчанию `false` — приложение работает с устройством по BLE.
   * Поставьте `true`, чтобы временно включить `MockDeviceTransport`
   * для отладки UI-флоу без устройства/прошивки (имитация скана и прогресса).
   */
  useMockTransport: false,
} as const;


console.log('1');

setTimeout(() => {
  console.log('2');

  Promise.resolve().then(() => {
    console.log('3');
  });

  queueMicrotask(() => {
    console.log('4');
  });

  setTimeout(() => {
    console.log('5');
  }, 0);
}, 0);

Promise.resolve()
  .then(() => {
    console.log('6');

    setTimeout(() => {
      console.log('7'); // - В ОЧередЬ ТАСКОВ
    }, 0);

    return Promise.resolve();
  })
  .then(() => {
    console.log('8');
  });

queueMicrotask(() => {
  console.log('9');

  Promise.resolve().then(() => {
    console.log('10');
  });
});

requestAnimationFrame(() => {
  console.log('11');

  Promise.resolve().then(() => {
    console.log('12');
  });
});

console.log('13');