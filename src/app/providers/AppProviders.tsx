import type { PropsWithChildren } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

/**
 * Глобальные провайдеры приложения. Сюда же позже добавятся
 * провайдеры авторизации, тем, аналитики и т.п.
 *
 * @example
 * <AppProviders>
 *   <RootNavigator />
 * </AppProviders>
 */
export function AppProviders({ children }: PropsWithChildren) {
  return <SafeAreaProvider>{children}</SafeAreaProvider>;
}
