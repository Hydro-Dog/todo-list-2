/**
 * Оборачивает промис таймаутом: отклоняется с `message`, если `promise`
 * не завершился за `ms`. Сам `promise` не отменяется (вызывающий гасит ресурсы сам).
 *
 * @example
 * const ack = await withTimeout(ackPromise, 7000, 'Устройство не подтвердило приём');
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
