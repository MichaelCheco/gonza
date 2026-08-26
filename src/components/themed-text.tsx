import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?:
    | 'default'
    | 'title'
    | 'small'
    | 'smallBold'
    | 'subtitle'
    | 'link'
    | 'linkPrimary'
    | 'code'
    | 'headline'
    | 'body'
    | 'subhead'
    | 'callout'
    | 'caption'
    | 'captionStrong'
    | 'eyebrow';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();

  return (
    <Text
      style={[
        { color: theme[themeColor ?? 'text'] },
        type === 'default' && styles.default,
        type === 'title' && styles.title,
        type === 'small' && styles.small,
        type === 'smallBold' && styles.smallBold,
        type === 'subtitle' && styles.subtitle,
        type === 'link' && styles.link,
        type === 'linkPrimary' && styles.linkPrimary,
        type === 'code' && styles.code,
        type === 'headline' && Typography.headline,
        type === 'body' && Typography.body,
        type === 'subhead' && Typography.subhead,
        type === 'callout' && Typography.callout,
        type === 'caption' && Typography.caption,
        type === 'captionStrong' && Typography.captionStrong,
        type === 'eyebrow' && styles.eyebrow,
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  small: {
    fontSize: 13, // Down from 14
    lineHeight: 18,
    fontWeight: '500',
  },
  smallBold: {
    fontSize: 13, // Down from 14
    lineHeight: 18,
    fontWeight: '700',
  },
  default: {
    fontSize: 15, // Down from 16
    lineHeight: 22,
    fontWeight: '500',
  },
  title: {
    fontSize: 32, // Down from 48
    fontWeight: '700',
    lineHeight: 36,
  },
  subtitle: {
    fontSize: 22, // Down from 32
    lineHeight: 28,
    fontWeight: '700',
  },
  link: {
    lineHeight: 22,
    fontSize: 13,
  },
  linkPrimary: {
    lineHeight: 22,
    fontSize: 13,
    color: '#3c87f7',
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: '700' }) ?? '500',
    fontSize: 12,
  },
  eyebrow: {
    ...Typography.eyebrow,
    textTransform: 'uppercase',
  },
});
