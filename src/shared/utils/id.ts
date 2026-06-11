import * as Crypto from 'expo-crypto';

/**
 * Генерирует уникальный идентификатор (UUID v4).
 *
 * @example
 * const id = createId(); // '9f8b1c2e-…'
 */
export function createId(): string {
  return Crypto.randomUUID();
}
