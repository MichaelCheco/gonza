/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform, type TextStyle } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    screen: '#F4F4F7',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
    primary: '#D91C20',     // Accessible Gonza Red
    onPrimary: '#FFFFFF',
    success: '#1F8A3B',
    onSuccess: '#FFFFFF',
    warning: '#B86A00',
    surface: '#F4F4F4',     // Light card background
    surfaceElevated: '#FFFFFF',
    borderStrong: '#B8BAC2',
    primarySoft: '#FBE5E6',
    successSoft: '#E3F3E7',
    warningSoft: '#FFF0D9',
    control: '#F0F0F3',
    controlSelected: '#D91C20',
    onControlSelected: '#FFFFFF',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    screen: '#0D0D0F',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
    primary: '#E53A3E',
    onPrimary: '#000000',
    success: '#57D27A',
    onSuccess: '#07140B',
    warning: '#F0B85A',
    surface: '#1A1A1A',     // Dark card background
    surfaceElevated: '#1E1E22',
    borderStrong: '#5A5C65',
    primarySoft: '#3B1719',
    successSoft: '#15341E',
    warningSoft: '#3B2B14',
    control: '#212225',
    controlSelected: '#E53A3E',
    onControlSelected: '#000000',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  compact: 12,
  three: 16,
  roomy: 20,
  four: 24,
  five: 32,
  touch: 48,
  six: 64,
} as const;

export const Typography = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700' as const },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400' as const },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' as const },
  callout: { fontSize: 14, lineHeight: 19, fontWeight: '500' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const },
  captionStrong: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const },
  eyebrow: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const, letterSpacing: 0.3 },
  tabular: { fontVariant: ['tabular-nums'] as TextStyle['fontVariant'] },
} as const;

export const Radius = {
  small: 8,
  medium: 12,
  large: 16,
  full: 9999,
} as const;

export const Shadows = {
  card: '0 2px 8px rgba(0, 0, 0, 0.10)',
  raised: '0 6px 18px rgba(0, 0, 0, 0.14)',
} as const;

export const Motion = {
  fast: 120,
  base: 200,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
