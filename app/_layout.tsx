import React from 'react';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LedgerProvider } from '../src/ui/LedgerProvider';
import { COLORS, FONTS } from '../src/ui/theme';

export const unstable_settings = {
  initialRouteName: '(tabs)',
} as const;

export const BUNDLED_FONTS = {
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} as const;

export default function RootLayout() {
  // Non-blocking offline font registration: UI renders immediately with system fallback
  // and upgrades seamlessly once bundled assets hydrate (< 1.5s cold start).
  useFonts(BUNDLED_FONTS);

  return (
    <SafeAreaProvider>
      <LedgerProvider>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.sageCanvas },
            headerTintColor: COLORS.inkPrimary,
            headerTitleStyle: { fontFamily: FONTS.headingBold },
            headerShadowVisible: false,
            contentStyle: { backgroundColor: COLORS.sageCanvas },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen
            name="add-transaction"
            options={{
              headerShown: false,
              presentation: 'modal',
            }}
          />
        </Stack>
      </LedgerProvider>
    </SafeAreaProvider>
  );
}
