import { ReactNode } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Shadows, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { SessionKind } from '@/lib/client-queries';

type SessionSummaryCardProps = {
  accessibilityHint?: string;
  accessibilityLabel: string;
  children: ReactNode;
  compact?: boolean;
  disabled?: boolean;
  groupAccessibility?: boolean;
  leading: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  trailing?: ReactNode;
};

export function SessionSummaryCard({
  accessibilityHint,
  accessibilityLabel,
  children,
  compact = false,
  disabled = false,
  groupAccessibility = true,
  leading,
  onPress,
  style,
  trailing,
}: SessionSummaryCardProps) {
  const theme = useTheme();
  const cardStyle = [
    styles.card,
    compact && styles.compactCard,
    {
      backgroundColor: theme.surfaceElevated,
      borderColor: theme.borderStrong,
      boxShadow: Shadows.card,
    },
    style,
  ];
  const content = (
    <>
      <View style={[styles.leading, compact && styles.compactLeading]}>{leading}</View>
      <View style={[styles.content, compact && styles.compactContent]}>{children}</View>
      {trailing ? (
        <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.trailing}>
          {trailing}
        </View>
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View
        accessible={groupAccessibility}
        accessibilityLabel={groupAccessibility ? accessibilityLabel : undefined}
        style={cardStyle}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      pressRetentionOffset={Spacing.two}
      style={({ pressed }) => [cardStyle, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

export function SessionServiceLabel({ kind }: { kind: SessionKind }) {
  const theme = useTheme();
  const isPt = kind === 'personal_training';

  return (
    <View accessible={false} style={styles.serviceLabel}>
      <View style={[styles.serviceDot, { backgroundColor: isPt ? theme.primary : theme.textSecondary }]} />
      <ThemedText type="captionStrong" style={{ color: isPt ? theme.primary : theme.textSecondary }}>
        {isPt ? '1-on-1 personal training' : 'Group class'}
      </ThemedText>
    </View>
  );
}

export function SessionStatus({
  label,
  tone,
}: {
  label: string;
  tone: 'success' | 'warning' | 'muted';
}) {
  const theme = useTheme();
  const color = tone === 'success'
    ? theme.success
    : tone === 'warning'
      ? theme.warning
      : theme.textSecondary;

  return (
    <View accessible={false} style={styles.status}>
      <View style={[styles.statusDot, { backgroundColor: color }]} />
      <ThemedText type="captionStrong" style={{ color }}>{label}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 104,
    borderWidth: 1,
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    padding: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.compact,
  },
  compactCard: {
    minHeight: 0,
    paddingHorizontal: Spacing.compact,
    paddingVertical: Spacing.two,
    gap: Spacing.two,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.985 }],
  },
  leading: {
    width: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactLeading: {
    width: Spacing.touch,
  },
  content: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.one,
  },
  compactContent: {
    gap: Spacing.half,
  },
  trailing: {
    minWidth: Spacing.four,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  serviceLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  serviceDot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
  },
  status: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: Radius.full,
  },
});
