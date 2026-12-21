import React from 'react';
import { Platform } from 'react-native';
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
import { SplitBillProvider } from '../src/ui/SplitBillProvider';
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
        <SplitBillProvider>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: COLORS.sageCanvas },
              headerTintColor: COLORS.inkPrimary,
              headerTitleStyle: { fontFamily: FONTS.headingBold },
              headerShadowVisible: false,
              animation: Platform.OS === 'web' ? 'none' : 'default',
              contentStyle: {
                backgroundColor: COLORS.sageCanvas,
                overflow: 'hidden',
              },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="onboarding" options={{ headerShown: false }} />
            <Stack.Screen
              name="add-transaction"
              options={{
                headerShown: false,
                presentation:
                  Platform.OS === 'web' ? 'transparentModal' : 'modal',
                animation:
                  Platform.OS === 'web' ? 'fade' : 'slide_from_bottom',
                contentStyle: {
                  backgroundColor:
                    Platform.OS === 'web' ? 'transparent' : COLORS.sageCanvas,
                },
              }}
            />
          </Stack>
        </SplitBillProvider>
      </LedgerProvider>
    </SafeAreaProvider>
  );
}
