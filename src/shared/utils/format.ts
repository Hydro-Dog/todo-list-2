/**
 * Форматирует размер в байтах в человекочитаемую строку.
 *
 * @example
 * formatBytes(42137); // '41.2 KB'
 * formatBytes(undefined); // '—'
 */
export function formatBytes(bytes?: number): string {
  if (bytes === undefined || Number.isNaN(bytes)) {
    return '—';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Достаёт человекочитаемое сообщение из неизвестной ошибки.
 *
 * @example
 * getErrorMessage(new Error('boom')); // 'boom'
 * getErrorMessage('oops'); // 'oops'
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}
