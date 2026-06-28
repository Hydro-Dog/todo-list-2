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
  /**
   * Параметры подготовки зацикленных анимаций (видео → MJPEG-кадры).
   * Ограничивают длительность/частоту, чтобы заливка по BLE оставалась короткой.
   */
  animation: {
    /**
     * Частота захвата кадров, fps. Устройство декодит ~20fps (decode ~50мс),
     * поэтому 18 — практический максимум: анимация плавнее и всё ещё в реальном времени.
     * Если в логах `[Player] fps` проседает ниже 18 — вернуть 15.
     */
    captureFps: 18,
    /** Максимальная длительность клипа, мс (дальше — обрезается). */
    maxDurationMs: 8000,
    /** Верхний предел числа кадров (обычно раньше сработает байтовый бюджет). */
    maxFrames: 150,
    /**
     * Байтовый бюджет контейнера. Нарезка останавливается, как только сумма кадров
     * достигает предела — чтобы контейнер гарантированно влез в PSRAM прошивки
     * (firmware MAX_IMAGE_BYTES = 2 МБ; держим запас).
     */
    maxPayloadBytes: 1_900_000,
  },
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