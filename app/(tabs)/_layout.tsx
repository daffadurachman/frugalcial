import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Slot, Tabs, usePathname, useRouter } from 'expo-router';
import { BarChart3, SlidersHorizontal, Wallet } from 'lucide-react-native';
import { MIN_TOUCH_TARGET } from '../../src/ui/accessibility';
import { COLORS, RADIUS, SPACING } from '../../src/ui/theme';

const NAV_ITEMS = [
  { href: '/(tabs)', match: '/', title: 'Kuota', Icon: Wallet },
  { href: '/(tabs)/insights', match: '/insights', title: 'Analitik', Icon: BarChart3 },
  { href: '/(tabs)/settings', match: '/settings', title: 'Setelan', Icon: SlidersHorizontal },
] as const;

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const pathname = usePathname();
  const isWide = width >= 768;

  if (isWide) {
    return (
      <View style={styles.desktopShell}>
        <View style={styles.rail}>
          <Text style={styles.brandTitle}>Frugalcial</Text>
          <View style={styles.railList}>
            {NAV_ITEMS.map(({ href, match, title, Icon }) => {
              const active = pathname === match || pathname === href;
              return (
                <Pressable
                  key={href}
                  onPress={() => router.replace(href)}
                  style={[styles.railItem, active && styles.railItemActive]}
                  accessibilityRole="button"
                >
                  <Icon
                    size={18}
                    strokeWidth={1.5}
                    color={active ? COLORS.textPrimary : COLORS.textMuted}
                  />
                  <Text
                    style={[
                      styles.railLabel,
                      active && styles.railLabelActive,
                    ]}
                  >
                    {title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View style={styles.contentPane}>
          <Slot />
        </View>
      </View>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.textPrimary,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: {
          backgroundColor: COLORS.bgSurface,
          borderTopColor: COLORS.borderHairline,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Kuota',
          tabBarIcon: ({ color }) => <Wallet size={18} strokeWidth={1.5} color={color} />,
        }}
      />
      <Tabs.Screen
        name="insights"
        options={{
          title: 'Analitik',
          tabBarIcon: ({ color }) => <BarChart3 size={18} strokeWidth={1.5} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Setelan',
          tabBarIcon: ({ color }) => (
            <SlidersHorizontal size={18} strokeWidth={1.5} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  desktopShell: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.bgCanvas,
  },
  rail: {
    width: 224,
    backgroundColor: COLORS.bgSurface,
    borderRightWidth: 1,
    borderRightColor: COLORS.borderHairline,
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: COLORS.textPrimary,
    paddingHorizontal: SPACING.sm,
  },
  railList: {
    gap: SPACING.xs,
  },
  railItem: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
  },
  railItemActive: {
    backgroundColor: COLORS.bgSubtle,
  },
  railLabel: {
    fontSize: 14,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  railLabelActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  contentPane: {
    flex: 1,
  },
});
