import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BarChart3, Plus, SlidersHorizontal, Wallet } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIN_TOUCH_TARGET } from '../ui/accessibility';
import { COLORS, ELEVATION, FONTS, RADIUS, SPACING } from '../ui/theme';

export type TabRouteName = 'index' | 'insights' | 'settings';

export const TAB_ITEMS: readonly {
  readonly route: TabRouteName;
  readonly href: '/(tabs)' | '/(tabs)/insights' | '/(tabs)/settings';
  readonly match: string;
  readonly title: string;
  readonly Icon: typeof Wallet;
}[] = [
  { route: 'index', href: '/(tabs)', match: '/', title: 'Kuota', Icon: Wallet },
  {
    route: 'insights',
    href: '/(tabs)/insights',
    match: '/insights',
    title: 'Analitik',
    Icon: BarChart3,
  },
  {
    route: 'settings',
    href: '/(tabs)/settings',
    match: '/settings',
    title: 'Setelan',
    Icon: SlidersHorizontal,
  },
] as const;

export interface FloatingNavPillProps {
  readonly activeRoute: TabRouteName;
  readonly onSelectTab: (route: TabRouteName) => void;
  readonly onPressAdd: () => void;
}

export function FloatingNavPill({
  activeRoute,
  onSelectTab,
  onPressAdd,
}: FloatingNavPillProps) {
  const insets = useSafeAreaInsets();
  const bottomOffset = Math.max(SPACING.md, insets.bottom + SPACING.xs);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.floatingDock, { bottom: bottomOffset }]}
    >
      <View style={styles.pillBar} accessibilityRole="tablist">
        {TAB_ITEMS.map(({ route, title, Icon }) => {
          const active = activeRoute === route;
          return (
            <Pressable
              key={route}
              testID={`nav-tab-${route}`}
              onPress={() => onSelectTab(route)}
              style={[styles.tabPill, active && styles.tabPillActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Icon
                size={18}
                strokeWidth={active ? 2.1 : 1.75}
                color={active ? COLORS.pineDeep : COLORS.inkSecondary}
              />
              <Text
                numberOfLines={1}
                style={[styles.tabLabel, active && styles.tabLabelActive]}
              >
                {title}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        testID="floating-add-fab"
        onPress={onPressAdd}
        style={styles.detachedFab}
        accessibilityRole="button"
        accessibilityLabel="Catat transaksi baru"
      >
        <Plus size={24} strokeWidth={2.3} color={COLORS.inkOnDark} />
      </Pressable>
    </View>
  );
}

export interface DesktopSideRailProps {
  readonly activeRoute: TabRouteName;
  readonly onSelectTab: (route: TabRouteName) => void;
  readonly onPressAdd: () => void;
}

export function DesktopSideRail({
  activeRoute,
  onSelectTab,
  onPressAdd,
}: DesktopSideRailProps) {
  return (
    <View style={styles.rail}>
      <Text style={styles.brandTitle}>Frugalcial</Text>

      <Pressable
        onPress={onPressAdd}
        style={styles.railCta}
        accessibilityRole="button"
        accessibilityLabel="Catat transaksi baru"
      >
        <Plus size={18} strokeWidth={2.2} color={COLORS.inkOnDark} />
        <Text style={styles.railCtaText}>Catat</Text>
      </Pressable>

      <View style={styles.railList} accessibilityRole="tablist">
        {TAB_ITEMS.map(({ route, title, Icon }) => {
          const active = activeRoute === route;
          return (
            <Pressable
              key={route}
              testID={`rail-tab-${route}`}
              onPress={() => onSelectTab(route)}
              style={[styles.railItem, active && styles.railItemActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Icon
                size={18}
                strokeWidth={active ? 2.1 : 1.75}
                color={active ? COLORS.pineDeep : COLORS.inkSecondary}
              />
              <Text style={[styles.railLabel, active && styles.railLabelActive]}>
                {title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingDock: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  pillBar: {
    flex: 1,
    maxWidth: 340,
    height: 60,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceWhite,
    padding: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    ...ELEVATION.floating,
  },
  tabPill: {
    flex: 1,
    height: 48,
    borderRadius: RADIUS.pill,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabPillActive: {
    backgroundColor: COLORS.matchaSoft,
  },
  tabLabel: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.inkSecondary,
  },
  tabLabelActive: {
    color: COLORS.pineDeep,
  },
  detachedFab: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    alignItems: 'center',
    justifyContent: 'center',
    ...ELEVATION.floating,
  },
  rail: {
    width: 224,
    backgroundColor: COLORS.surfaceWhite,
    borderRightWidth: 1,
    borderRightColor: COLORS.borderSage,
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  brandTitle: {
    fontFamily: FONTS.headingBold,
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.pineDeep,
    paddingHorizontal: SPACING.sm,
  },
  railCta: {
    minHeight: 48,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pineDeep,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
  },
  railCtaText: {
    fontFamily: FONTS.headingBold,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.inkOnDark,
  },
  railList: {
    gap: SPACING.xs,
  },
  railItem: {
    minHeight: Math.max(48, MIN_TOUCH_TARGET),
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.pill,
  },
  railItemActive: {
    backgroundColor: COLORS.matchaSoft,
  },
  railLabel: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 14,
    color: COLORS.inkSecondary,
    fontWeight: '600',
  },
  railLabelActive: {
    color: COLORS.pineDeep,
  },
});
