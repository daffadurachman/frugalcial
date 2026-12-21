import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  BarChart3,
  Plus,
  Receipt,
  SlidersHorizontal,
  Wallet,
  Wrench,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIN_TOUCH_TARGET } from '../ui/accessibility';
import { COLORS, ELEVATION, FONTS, RADIUS, SPACING } from '../ui/theme';

export type TabRouteName = 'index' | 'insights' | 'settings' | 'split-bill';

export interface NavItemConfig {
  readonly route: TabRouteName;
  readonly href:
    | '/(tabs)'
    | '/(tabs)/insights'
    | '/(tabs)/settings'
    | '/(tabs)/split-bill';
  readonly match: string;
  readonly title: string;
  readonly Icon: typeof Wallet;
}

export const TAB_ITEMS: readonly NavItemConfig[] = [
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

export const TOOLS_ITEMS: readonly NavItemConfig[] = [
  {
    route: 'split-bill',
    href: '/(tabs)/split-bill',
    match: '/split-bill',
    title: 'Split Bill',
    Icon: Receipt,
  },
] as const;

export const ALL_NAV_ITEMS: readonly NavItemConfig[] = [
  ...TAB_ITEMS,
  ...TOOLS_ITEMS,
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
  const [toolsOpen, setToolsOpen] = useState(false);

  const isToolRouteActive = TOOLS_ITEMS.some((t) => t.route === activeRoute);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.floatingDock, { bottom: bottomOffset }]}
    >
      {toolsOpen ? (
        <View
          testID="mobile-tools-menu"
          style={styles.mobileToolsPopover}
          accessibilityLabel="Menu Tools"
        >
          <Text style={styles.mobileToolsHeader}>Tools</Text>
          {TOOLS_ITEMS.map(({ route, title, Icon }) => {
            const active = activeRoute === route;
            return (
              <Pressable
                key={route}
                testID={`mobile-tools-${route}`}
                onPress={() => {
                  setToolsOpen(false);
                  onSelectTab(route);
                }}
                style={[
                  styles.mobileToolsItem,
                  active && styles.mobileToolsItemActive,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Icon
                  size={18}
                  strokeWidth={active ? 2.1 : 1.75}
                  color={active ? COLORS.pineDeep : COLORS.inkSecondary}
                />
                <Text
                  style={[
                    styles.mobileToolsLabel,
                    active && styles.mobileToolsLabelActive,
                  ]}
                >
                  {title}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.dockRow} pointerEvents="box-none">
        <View style={styles.pillBar} accessibilityRole="tablist">
          {TAB_ITEMS.map(({ route, title, Icon }) => {
            const active = activeRoute === route && !toolsOpen;
            return (
              <Pressable
                key={route}
                testID={`nav-tab-${route}`}
                onPress={() => {
                  setToolsOpen(false);
                  onSelectTab(route);
                }}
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

          <Pressable
            testID="nav-tab-tools"
            onPress={() => setToolsOpen((prev) => !prev)}
            style={[
              styles.tabPill,
              (isToolRouteActive || toolsOpen) && styles.tabPillActive,
            ]}
            accessibilityRole="button"
            accessibilityState={{ expanded: toolsOpen, selected: isToolRouteActive }}
            accessibilityLabel="Buka menu Tools"
          >
            <Wrench
              size={18}
              strokeWidth={isToolRouteActive || toolsOpen ? 2.1 : 1.75}
              color={
                isToolRouteActive || toolsOpen
                  ? COLORS.pineDeep
                  : COLORS.inkSecondary
              }
            />
            <Text
              numberOfLines={1}
              style={[
                styles.tabLabel,
                (isToolRouteActive || toolsOpen) && styles.tabLabelActive,
              ]}
            >
              Tools
            </Text>
          </Pressable>
        </View>

        <Pressable
          testID="floating-add-fab"
          onPress={() => {
            setToolsOpen(false);
            onPressAdd();
          }}
          style={styles.detachedFab}
          accessibilityRole="button"
          accessibilityLabel="Catat transaksi baru"
        >
          <Plus size={24} strokeWidth={2.3} color={COLORS.inkOnDark} />
        </Pressable>
      </View>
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

      <View style={styles.railDivider} />

      <View style={styles.railSection}>
        <Text style={styles.railSectionLabel}>Tools</Text>
        <View style={styles.railList} accessibilityRole="tablist">
          {TOOLS_ITEMS.map(({ route, title, Icon }) => {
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
    </View>
  );
}

const styles = StyleSheet.create({
  floatingDock: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    flexDirection: 'column',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  dockRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  mobileToolsPopover: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.surfaceWhite,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSage,
    padding: SPACING.md,
    gap: SPACING.xs,
    ...ELEVATION.floating,
  },
  mobileToolsHeader: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: COLORS.inkSecondary,
    paddingHorizontal: SPACING.sm,
    paddingBottom: SPACING.xs,
  },
  mobileToolsItem: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
  },
  mobileToolsItemActive: {
    backgroundColor: COLORS.matchaSoft,
  },
  mobileToolsLabel: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 14,
    color: COLORS.inkSecondary,
  },
  mobileToolsLabelActive: {
    color: COLORS.pineDeep,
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
    color: COLORS.inkOnDark,
  },
  railList: {
    gap: SPACING.xs,
  },
  railDivider: {
    height: 1,
    backgroundColor: COLORS.borderSage,
    marginHorizontal: SPACING.xs,
  },
  railSection: {
    gap: SPACING.sm,
  },
  railSectionLabel: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: COLORS.inkSecondary,
    paddingHorizontal: SPACING.md,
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
  },
  railLabelActive: {
    color: COLORS.pineDeep,
  },
});
