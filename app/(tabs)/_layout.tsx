import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Slot, Tabs, usePathname, useRouter } from 'expo-router';
import {
  ALL_NAV_ITEMS,
  DesktopSideRail,
  FloatingNavPill,
  type TabRouteName,
} from '../../src/components/FloatingNavShell';
import { COLORS } from '../../src/ui/theme';

function resolveRouteFromPath(pathname: string): TabRouteName {
  if (pathname.includes('split-bill')) return 'split-bill';
  if (pathname.includes('insights')) return 'insights';
  if (pathname.includes('settings')) return 'settings';
  return 'index';
}

function routeToHref(route: TabRouteName) {
  return ALL_NAV_ITEMS.find((item) => item.route === route)?.href ?? '/(tabs)';
}

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const pathname = usePathname();
  const isWide = width >= 768;

  if (isWide) {
    const activeRoute = resolveRouteFromPath(pathname);
    return (
      <View style={styles.desktopShell}>
        <DesktopSideRail
          activeRoute={activeRoute}
          onSelectTab={(route) => router.replace(routeToHref(route))}
          onPressAdd={() => router.push('/add-transaction')}
        />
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
        sceneStyle: { backgroundColor: COLORS.sageCanvas },
      }}
      tabBar={({ state }) => {
        const current = state.routes[state.index]?.name;
        const activeRoute: TabRouteName =
          current === 'insights' ||
          current === 'settings' ||
          current === 'split-bill'
            ? current
            : 'index';

        return (
          <FloatingNavPill
            activeRoute={activeRoute}
            onSelectTab={(route) => router.replace(routeToHref(route))}
            onPressAdd={() => router.push('/add-transaction')}
          />
        );
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Kuota' }} />
      <Tabs.Screen name="insights" options={{ title: 'Analitik' }} />
      <Tabs.Screen name="settings" options={{ title: 'Setelan' }} />
      <Tabs.Screen name="split-bill" options={{ title: 'Split Bill' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  desktopShell: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.sageCanvas,
    overflow: 'hidden',
  },
  contentPane: {
    flex: 1,
    backgroundColor: COLORS.sageCanvas,
    overflow: 'hidden',
  },
});
