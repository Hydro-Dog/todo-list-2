import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { Routes } from '@/app/navigation/routes';
import type { RootStackParamList } from '@/app/navigation/types';
import { DeviceConnectionScreen } from '@/screens/DeviceConnectionScreen/DeviceConnectionScreen';
import { ImageLibraryScreen } from '@/screens/ImageLibraryScreen/ImageLibraryScreen';
import { ImagePreviewScreen } from '@/screens/ImagePreviewScreen/ImagePreviewScreen';
import { colors } from '@/shared/ui/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();

/** Тема навигации, согласованная с дизайн-токенами приложения. */
const navigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.background,
    text: colors.textPrimary,
    primary: colors.accent,
    border: colors.border,
  },
};

/**
 * Корневой стек навигации: библиотека → предпросмотр / подключение устройства.
 *
 * @example
 * // в src/app/App.tsx
 * <RootNavigator />
 */
export function RootNavigator() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator
        initialRouteName={Routes.ImageLibrary}
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.textPrimary,
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen
          name={Routes.ImageLibrary}
          component={ImageLibraryScreen}
          options={{ title: 'Библиотека' }}
        />
        <Stack.Screen
          name={Routes.ImagePreview}
          component={ImagePreviewScreen}
          options={{ title: 'Предпросмотр' }}
        />
        <Stack.Screen
          name={Routes.DeviceConnection}
          component={DeviceConnectionScreen}
          options={{ title: 'Устройство' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
