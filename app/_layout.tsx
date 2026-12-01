import React from 'react';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LedgerProvider } from '../src/ui/LedgerProvider';
import { COLORS } from '../src/ui/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LedgerProvider>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.bgCanvas },
            headerTintColor: COLORS.textPrimary,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: COLORS.bgCanvas },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="onboarding"
            options={{ title: 'Atur Kuota Harian', headerBackVisible: false }}
          />
          <Stack.Screen
            name="add-transaction"
            options={{ title: 'Catat Transaksi', presentation: 'modal' }}
          />
        </Stack>
      </LedgerProvider>
    </SafeAreaProvider>
  );
}
