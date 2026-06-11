import { StatusBar } from 'expo-status-bar';

import { RootNavigator } from '@/app/navigation/RootNavigator';
import { AppProviders } from '@/app/providers/AppProviders';

/**
 * Корневой компонент приложения: провайдеры + навигация.
 *
 * @example
 * // регистрируется в корневом App.tsx проекта
 * export { App as default } from '@/app/App';
 */
export function App() {
  return (
    <AppProviders>
      <StatusBar style="light" />
      <RootNavigator />
    </AppProviders>
  );
}
