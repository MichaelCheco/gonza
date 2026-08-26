import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Href, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AppSymbol } from '@/components/app-symbol';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  bookClientSession,
  clientQueryKeys,
  fetchBookableSchedule,
  fetchClientGymSettings,
  fetchClientProfile,
  SessionKind,
} from '@/lib/client-queries';
import { dayjs, DEFAULT_GYM_TIMEZONE, gymDate, gymTime } from '@/lib/date-time';
import { useAuth } from '@/providers/auth-provider';

export default function ConfirmBookingScreen() {
  const theme = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { clientId } = useAuth();
  const params = useLocalSearchParams<{ kind?: string; id?: string; date?: string }>();
  const kind = params.kind === 'personal_training' ? 'personal_training' : 'group';
  const sessionId = typeof params.id === 'string' ? params.id : '';

  const settingsQuery = useQuery({
    queryKey: clientQueryKeys.settings,
    queryFn: fetchClientGymSettings,
  });
  const timezone = settingsQuery.data?.timezone ?? DEFAULT_GYM_TIMEZONE;
  const date = typeof params.date === 'string'
    ? params.date
    : gymTime(dayjs(), timezone).format('YYYY-MM-DD');
  const endDateExclusive = gymDate(date, timezone).add(1, 'day').format('YYYY-MM-DD');

  const scheduleQuery = useQuery({
    queryKey: clientQueryKeys.schedule(date, endDateExclusive, timezone),
    queryFn: () => fetchBookableSchedule(date, endDateExclusive, timezone),
    enabled: settingsQuery.isSuccess,
  });
  const profileQuery = useQuery({
    queryKey: clientQueryKeys.profile(clientId),
    queryFn: () => fetchClientProfile(clientId!),
    enabled: !!clientId,
  });
  const session = scheduleQuery.data?.find((item) => item.kind === kind && item.id === sessionId);
  const profile = profileQuery.data;
  const entitlement = kind === 'group' ? profile?.groupSummary : profile?.ptSummary;
  const hasCredit = !!entitlement && (entitlement.hasUnlimited || entitlement.usableClasses > 0);
  const cancellationHours = settingsQuery.data?.cancellationWindowHours ?? 24;
  const cutoff = session
    ? gymTime(session.startsAt, timezone).subtract(cancellationHours, 'hour')
    : null;
  const afterCutoff = cutoff ? dayjs().isAfter(cutoff) : false;

  const bookingMutation = useMutation({
    mutationFn: ({ sessionKind, id }: { sessionKind: SessionKind; id: string }) => (
      bookClientSession(sessionKind, id)
    ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: clientQueryKeys.schedules }),
        queryClient.invalidateQueries({ queryKey: clientQueryKeys.profile(clientId) }),
        queryClient.invalidateQueries({ queryKey: clientQueryKeys.bookings(clientId) }),
      ]);
      router.replace('/bookings' as Href);
    },
    onError: () => {
      Alert.alert('Booking Not Completed', 'The session may have changed. Refresh the schedule and try again.');
      scheduleQuery.refetch();
      profileQuery.refetch();
    },
  });

  const confirmBooking = () => {
    if (!session || bookingMutation.isPending) return;

    Alert.alert(
      'Confirm Booking',
      afterCutoff
        ? 'This session is inside the cancellation window. Booking now means this credit will not be refunded if you cancel.'
        : `One ${kind === 'group' ? 'group class' : 'PT'} credit will be applied. Cancel at least ${cancellationHours} hours before the session for a refund.`,
      [
        { text: 'Not Yet', style: 'cancel' },
        {
          text: 'Book Session',
          onPress: () => bookingMutation.mutate({ sessionKind: kind, id: session.id }),
        },
      ]
    );
  };

  const loading = scheduleQuery.isLoading || profileQuery.isLoading || settingsQuery.isLoading;

  if (loading) {
    return (
      <ThemedView type="screen" style={styles.centered}>
        <ActivityIndicator color={theme.primary} />
        <ThemedText themeColor="textSecondary">Checking availability…</ThemedText>
      </ThemedView>
    );
  }

  if (scheduleQuery.error || profileQuery.error || settingsQuery.error) {
    return (
      <ThemedView type="screen" style={styles.container}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.missingContent}>
          <AppSymbol name="exclamationmark.triangle.fill" size={32} tintColor={theme.warning} />
          <ThemedText style={styles.missingTitle}>Booking details unavailable</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.missingText}>
            We couldn&apos;t confirm the latest availability or pass balance. Check your connection and try again.
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            style={[styles.primaryButton, { backgroundColor: theme.primary }]}
            onPress={() => void Promise.all([
              scheduleQuery.refetch(),
              profileQuery.refetch(),
              settingsQuery.refetch(),
            ])}
          >
            <ThemedText style={[styles.primaryButtonText, { color: theme.onPrimary }]}>Try Again</ThemedText>
          </Pressable>
        </ScrollView>
      </ThemedView>
    );
  }

  if (!session) {
    return (
      <ThemedView type="screen" style={styles.container}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.missingContent}>
          <AppSymbol name="exclamationmark.triangle.fill" size={32} tintColor={theme.warning} />
          <ThemedText style={styles.missingTitle}>Session no longer available</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.missingText}>
            Another member may have booked this slot, or the schedule changed. Return to the schedule for current options.
          </ThemedText>
          <Pressable accessibilityRole="button" style={[styles.primaryButton, { backgroundColor: theme.primary }]} onPress={() => router.back()}>
            <ThemedText style={[styles.primaryButtonText, { color: theme.onPrimary }]}>Back to Schedule</ThemedText>
          </Pressable>
        </ScrollView>
      </ThemedView>
    );
  }

  const start = gymTime(session.startsAt, timezone);
  const end = gymTime(session.endsAt, timezone);
  const remainingLabel = entitlement?.hasUnlimited
    ? 'Unlimited membership'
    : `${entitlement?.usableClasses ?? 0} before booking`;
  const disabledReason = session.isBooked
    ? 'You already have this booking.'
    : !hasCredit
      ? `You need an active ${kind === 'group' ? 'group pass' : 'PT credit'} to book.`
      : null;

  return (
    <ThemedView type="screen" style={styles.container}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View style={[styles.heroCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.borderStrong }]}>
          <View style={[styles.iconCircle, { backgroundColor: kind === 'personal_training' ? theme.primary : theme.backgroundElement }]}>
            <AppSymbol
              name={kind === 'personal_training' ? 'person.3.fill' : 'calendar'}
              size={24}
              tintColor={kind === 'personal_training' ? theme.onPrimary : theme.primary}
            />
          </View>
          <View style={styles.heroText}>
            <ThemedText selectable style={styles.sessionTitle}>{session.title}</ThemedText>
            <ThemedText selectable themeColor="textSecondary" style={styles.sessionMeta}>
              {start.format('dddd, MMMM D')}
            </ThemedText>
            <ThemedText selectable themeColor="textSecondary" style={styles.sessionMeta}>
              {start.format('h:mm A')}–{end.format('h:mm A')} • {session.coachName}
            </ThemedText>
          </View>
        </View>

        <View style={styles.detailSection}>
          <ThemedText style={styles.sectionTitle}>Booking Summary</ThemedText>
          <View style={[styles.detailCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.borderStrong }]}>
            <View style={styles.detailRow}>
              <ThemedText themeColor="textSecondary" style={styles.detailLabel}>Session type</ThemedText>
              <ThemedText selectable style={styles.detailValue}>{kind === 'group' ? 'Group class' : '1-on-1 PT'}</ThemedText>
            </View>
            <View style={[styles.rowDivider, { backgroundColor: theme.backgroundSelected }]} />
            <View style={styles.detailRow}>
              <ThemedText themeColor="textSecondary" style={styles.detailLabel}>Pass balance</ThemedText>
              <ThemedText selectable style={styles.detailValue}>{remainingLabel}</ThemedText>
            </View>
            {!entitlement?.hasUnlimited && hasCredit && (
              <>
                <View style={[styles.rowDivider, { backgroundColor: theme.backgroundSelected }]} />
                <View style={styles.detailRow}>
                  <ThemedText themeColor="textSecondary" style={styles.detailLabel}>After booking</ThemedText>
                  <ThemedText selectable style={styles.detailValue}>{Math.max((entitlement?.usableClasses ?? 1) - 1, 0)} remaining</ThemedText>
                </View>
              </>
            )}
          </View>
        </View>

        <View style={styles.detailSection}>
          <ThemedText style={styles.sectionTitle}>Cancellation Policy</ThemedText>
          <View style={[
            styles.policyCard,
            { backgroundColor: afterCutoff ? theme.warningSoft : theme.surfaceElevated, borderColor: afterCutoff ? theme.warning : theme.borderStrong },
          ]}>
            <AppSymbol
              name={afterCutoff ? 'exclamationmark.triangle.fill' : 'clock.arrow.circlepath'}
              size={22}
              tintColor={afterCutoff ? theme.warning : theme.success}
            />
            <View style={styles.policyText}>
              <ThemedText style={styles.policyTitle}>
                {afterCutoff ? 'Inside the cancellation window' : `${cancellationHours}-hour credit refund`}
              </ThemedText>
              <ThemedText selectable themeColor="textSecondary" style={styles.policyBody}>
                {afterCutoff
                  ? 'You can still cancel before the session starts, but the credit will not be returned.'
                  : `Cancel by ${cutoff?.format('ddd, MMM D [at] h:mm A')} to automatically return the credit.`}
              </ThemedText>
            </View>
          </View>
        </View>

        {disabledReason && (
          <View style={[styles.notice, { backgroundColor: theme.warningSoft }]}>
            <ThemedText selectable style={[styles.noticeText, { color: theme.warning }]}>{disabledReason}</ThemedText>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !!disabledReason || bookingMutation.isPending }}
          onPress={confirmBooking}
          disabled={!!disabledReason || bookingMutation.isPending}
          style={[
            styles.primaryButton,
            { backgroundColor: disabledReason ? theme.backgroundSelected : theme.primary },
          ]}
        >
          {bookingMutation.isPending ? (
            <ActivityIndicator color={theme.onPrimary} />
          ) : (
            <ThemedText style={[
              styles.primaryButtonText,
              { color: disabledReason ? theme.textSecondary : theme.onPrimary },
            ]}>
              {session.isBooked ? 'Already Booked' : 'Confirm Booking'}
            </ThemedText>
          )}
        </Pressable>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  content: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.six, gap: Spacing.four },
  heroCard: { borderWidth: 1, borderRadius: Radius.large, borderCurve: 'continuous', padding: Spacing.three, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  iconCircle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  heroText: { flex: 1, minWidth: 0, gap: 2 },
  sessionTitle: { ...Typography.title },
  sessionMeta: { ...Typography.subhead },
  detailSection: { gap: Spacing.two },
  sectionTitle: { ...Typography.eyebrow, textTransform: 'uppercase' },
  detailCard: { borderWidth: 1, borderRadius: Radius.large, borderCurve: 'continuous', paddingHorizontal: Spacing.three },
  detailRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  detailLabel: { fontSize: 13, lineHeight: 17, fontWeight: '600' },
  detailValue: { flex: 1, textAlign: 'right', fontSize: 14, lineHeight: 18, fontWeight: '800' },
  rowDivider: { height: StyleSheet.hairlineWidth },
  policyCard: { borderWidth: 1, borderRadius: Radius.large, borderCurve: 'continuous', padding: Spacing.three, flexDirection: 'row', gap: Spacing.compact },
  policyText: { flex: 1, gap: 3 },
  policyTitle: { fontSize: 14, lineHeight: 18, fontWeight: '900' },
  policyBody: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  notice: { borderRadius: 12, padding: 12 },
  noticeText: { fontSize: 13, lineHeight: 18, fontWeight: '800', textAlign: 'center' },
  primaryButton: { minHeight: 52, borderRadius: 13, borderCurve: 'continuous', paddingHorizontal: Spacing.four, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { ...Typography.headline },
  missingContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
  missingTitle: { ...Typography.title, textAlign: 'center' },
  missingText: { ...Typography.subhead, maxWidth: 340, textAlign: 'center' },
});
