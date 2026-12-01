import React from 'react';
import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { DesktopSideRail, FloatingNavPill } from '../FloatingNavShell';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 12, left: 0 }),
}));

describe('FloatingNavShell (mobile floating pill + detached FAB and desktop rail)', () => {
  test('FloatingNavPill renders 3 tabs with active #E4F4D6 highlight and detached + FAB', async () => {
    const onSelectTab = jest.fn();
    const onPressAdd = jest.fn();

    const view = await render(
      <FloatingNavPill
        activeRoute="index"
        onSelectTab={onSelectTab}
        onPressAdd={onPressAdd}
      />
    );

    expect(view.getByText('Kuota')).toBeTruthy();
    expect(view.getByText('Analitik')).toBeTruthy();
    expect(view.getByText('Setelan')).toBeTruthy();

    const activeTab = view.getByTestId('nav-tab-index');
    const styleFlat = Array.isArray(activeTab.props.style)
      ? Object.assign({}, ...activeTab.props.style)
      : activeTab.props.style;
    expect(styleFlat.backgroundColor).toBe('#E4F4D6');

    await fireEvent.press(view.getByText('Analitik'));
    expect(onSelectTab).toHaveBeenCalledWith('insights');

    await fireEvent.press(view.getByLabelText('Catat transaksi baru'));
    expect(onPressAdd).toHaveBeenCalledTimes(1);
  });

  test('DesktopSideRail renders wordmark, + Catat pill CTA, and 3 stacked tabs', async () => {
    const onSelectTab = jest.fn();
    const onPressAdd = jest.fn();

    const view = await render(
      <DesktopSideRail
        activeRoute="insights"
        onSelectTab={onSelectTab}
        onPressAdd={onPressAdd}
      />
    );

    expect(view.getByText('Frugalcial')).toBeTruthy();
    await fireEvent.press(view.getByText('Catat'));
    expect(onPressAdd).toHaveBeenCalledTimes(1);

    await fireEvent.press(view.getByText('Setelan'));
    expect(onSelectTab).toHaveBeenCalledWith('settings');
  });
});
