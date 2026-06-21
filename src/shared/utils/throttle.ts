/**
 * Троттлинг вызова функции с гарантированным trailing-вызовом:
 * вызывает `fn` не чаще раза в `waitMs`, но последнее значение в окне
 * всегда долетает (важно для слайдера — финальная позиция не теряется).
 *
 * @param fn Функция, которую троттлим.
 * @param waitMs Минимальный интервал между вызовами, мс.
 * @returns Троттл-обёртка с тем же набором аргументов.
 *
 * @example
 * const send = throttle((v: number) => api.setBrightness(v), 100);
 * send(10); send(20); send(30); // полетят 10 сразу и 30 в конце окна
 */
export function throttle<Args extends unknown[]>(
  fn: (...args: Args) => void,
  waitMs: number,
): (...args: Args) => void {
  let lastCallAt = 0;
  let trailingTimer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: Args | null = null;

  return (...args: Args) => {
    const now = Date.now();
    const remaining = waitMs - (now - lastCallAt);
    lastArgs = args;

    if (remaining <= 0) {
      lastCallAt = now;
      fn(...args);
    } else if (!trailingTimer) {
      trailingTimer = setTimeout(() => {
        lastCallAt = Date.now();
        trailingTimer = null;
        if (lastArgs) {
          fn(...lastArgs);
        }
      }, remaining);
    }
  };
}
