import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AppSymbol } from '@/components/app-symbol';
import {
  SessionServiceLabel,
  SessionStatus,
  SessionSummaryCard,
} from '@/components/session-summary-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  cancelClientBooking,
  ClientBooking,
  clientQueryKeys,
  fetchClientBookings,
  fetchClientGymSettings,
} from '@/lib/client-queries';
import { dayjs, DEFAULT_GYM_TIMEZONE, gymTime } from '@/lib/date-time';
import { useAuth } from '@/providers/auth-provider';

type BookingView = 'upcoming' | 'history';

const getHistoryStatus = (booking: ClientBooking) => {
  if (booking.status === 'attended') return { label: 'Attended', tone: 'success' as const };
  if (booking.status === 'no_show') return { label: 'No show', tone: 'warning' as const };
  if (booking.status === 'cancelled' && booking.creditRefundedAt) return { label: 'Cancelled • Refunded', tone: 'muted' as const };
  if (booking.status === 'cancelled') return { label: 'Late cancellation', tone: 'warning' as const };
  if (dayjs(booking.startsAt).isBefore(dayjs())) return { label: 'Attendance pending', tone: 'muted' as const };
  return { label: 'Booked', tone: 'success' as const };
};

export default function ClientBookingsScreen() {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { clientId } = useAuth();
  const [view, setView] = useState<BookingView>('upcoming');
  const bookingsQuery = useQuery({
    queryKey: clientQueryKeys.bookings(clientId),
    queryFn: () => fetchClientBookings(clientId!),
    enabled: !!clientId,
  });
  const settingsQuery = useQuery({
    queryKey: clientQueryKeys.settings,
    queryFn: fetchClientGymSettings,
  });
  const timezone = settingsQuery.data?.timezone ?? DEFAULT_GYM_TIMEZONE;

  const { upcoming, history } = useMemo(() => {
    const now = dayjs();
    const allBookings = bookingsQuery.data ?? [];

    return {
      upcoming: allBookings
        .filter((booking) => (
          (booking.status === 'booked' || booking.status === 'attended')
          && dayjs(booking.startsAt).isAfter(now)
        ))
        .sort((a, b) => dayjs(a.startsAt).valueOf() - dayjs(b.startsAt).valueOf()),
      history: allBookings
        .filter((booking) => (
          booking.status === 'cancelled'
          || booking.status === 'no_show'
          || dayjs(booking.startsAt).isSame(now)
          || dayjs(booking.startsAt).isBefore(now)
        ))
        .sort((a, b) => dayjs(b.startsAt).valueOf() - dayjs(a.startsAt).valueOf()),
    };
  }, [bookingsQuery.data]);

  const cancellationMutation = useMutation({
    mutationFn: cancelClientBooking,
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: clientQueryKeys.bookings(clientId) }),
        queryClient.invalidateQueries({ queryKey: clientQueryKeys.profile(clientId) }),
        queryClient.invalidateQueries({ queryKey: clientQueryKeys.schedules }),
      ]);
      Alert.alert(
        'Booking Cancelled',
        result.creditRefunded
          ? 'Your credit was returned automatically.'
          : 'This was a late cancellation, so the credit was not returned.'
      );
    },
    onError: () => Alert.alert(
      'Cancellation Failed',
      'We couldn\'t cancel this booking. Refresh your bookings and try again.'
    ),
  });

  const requestCancellation = (booking: ClientBooking) => {
    const refundable = dayjs().isBefore(dayjs(booking.cancellationCutoffAt))
      || dayjs().isSame(dayjs(booking.cancellationCutoffAt));

    Alert.alert(
      'Cancel Booking?',
      refundable
        ? 'This booking is outside the cancellation window, so your credit will be returned.'
        : 'This booking is inside the cancellation window. You can cancel, but the credit will not be returned.',
      [
        { text: 'Keep Booking', style: 'cancel' },
        {
          text: 'Cancel Booking',
          style: 'destructive',
          onPress: () => cancellationMutation.mutate(booking.id),
        },
      ]
    );
  };

  const renderBooking = (booking: ClientBooking) => {
    const start = gymTime(booking.startsAt, timezone);
    const end = gymTime(booking.endsAt, timezone);
    const status = getHistoryStatus(booking);
    const isCancelling = cancellationMutation.isPending && cancellationMutation.variables === booking.id;
    const hasRedundantGroupLabel = booking.serviceType === 'group'
      && booking.sessionTitle.trim().toLocaleLowerCase() === 'group class';

    return (
      <SessionSummaryCard
        accessibilityLabel={[
          booking.sessionTitle,
          booking.serviceType === 'personal_training' ? '1-on-1 personal training' : 'group class',
          start.format('dddd, MMMM D [at] h:mm A'),
          status.label,
        ].join(', ')}
        groupAccessibility={false}
        compact
        key={booking.id}
        leading={(
          <View style={styles.dateColumn}>
            <ThemedText type="captionStrong" themeColor="textSecondary">{start.format('MMM')}</ThemedText>
            <ThemedText selectable style={styles.dayText}>{start.format('D')}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">{start.format('ddd')}</ThemedText>
          </View>
        )}
      >
        {!hasRedundantGroupLabel ? <SessionServiceLabel kind={booking.serviceType} /> : null}
        <ThemedText selectable type="headline" numberOfLines={2}>{booking.sessionTitle}</ThemedText>
        <ThemedText selectable type="caption" themeColor="textSecondary">
          {start.format('h:mm A')}–{end.format('h:mm A')}{booking.coachName ? ` • ${booking.coachName}` : ''}
        </ThemedText>

        {view === 'upcoming' ? (
          <View style={styles.upcomingFooter}>
              <ThemedText selectable type="caption" themeColor="textSecondary" style={styles.cutoffText}>
                Refund cutoff: {gymTime(booking.cancellationCutoffAt, timezone).format('ddd h:mm A')}
              </ThemedText>
              {booking.status === 'booked' ? (
                <Pressable
                  accessibilityLabel={`Cancel ${booking.sessionTitle}`}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: cancellationMutation.isPending }}
                  onPress={() => requestCancellation(booking)}
                  disabled={cancellationMutation.isPending}
                  hitSlop={Spacing.two}
                  style={({ pressed }) => [
                    styles.cancelButton,
                    { backgroundColor: theme.primarySoft, opacity: pressed ? 0.68 : 1 },
                  ]}
                >
                  {isCancelling ? (
                    <ActivityIndicator size="small" color={theme.primary} />
                  ) : (
                    <ThemedText
                      type="captionStrong"
                      style={[styles.cancelButtonText, { color: theme.primary }]}
                    >
                      Cancel
                    </ThemedText>
                  )}
                </Pressable>
              ) : (
                <SessionStatus label="Checked in" tone="success" />
              )}
          </View>
        ) : (
          <SessionStatus label={status.label} tone={status.tone} />
        )}
      </SessionSummaryCard>
    );
  };

  const visibleBookings = view === 'upcoming' ? upcoming : history;

  return (
    <ThemedView type="screen" style={styles.container}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={(
          <RefreshControl
            refreshing={bookingsQuery.isRefetching || settingsQuery.isRefetching}
            onRefresh={() => void Promise.all([bookingsQuery.refetch(), settingsQuery.refetch()])}
            tintColor={theme.primary}
          />
        )}
        contentContainerStyle={styles.content}
      >
        <View accessibilityRole="tablist" style={[styles.segmentedControl, { backgroundColor: theme.backgroundElement }]}>
          {(['upcoming', 'history'] as BookingView[]).map((option) => {
            const selected = view === option;
            const count = option === 'upcoming' ? upcoming.length : history.length;
            return (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                key={option}
                onPress={() => setView(option)}
                style={[
                  styles.segmentButton,
                  { backgroundColor: selected ? theme.surfaceElevated : 'transparent' },
                ]}
              >
                <ThemedText style={styles.segmentText}>
                  {option === 'upcoming' ? 'Upcoming' : 'History'}
                </ThemedText>
                <View style={[styles.countBadge, { backgroundColor: selected ? theme.primary : theme.backgroundSelected }]}>
                  <ThemedText style={[styles.countText, { color: selected ? theme.onPrimary : theme.textSecondary }]}>{count}</ThemedText>
                </View>
              </Pressable>
            );
          })}
        </View>

        {bookingsQuery.isLoading || settingsQuery.isLoading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator color={theme.primary} />
            <ThemedText themeColor="textSecondary">Loading bookings…</ThemedText>
          </View>
        ) : bookingsQuery.error || settingsQuery.error ? (
          <View style={styles.stateBox}>
            <AppSymbol name="exclamationmark.triangle.fill" size={28} tintColor={theme.warning} />
            <ThemedText style={styles.stateTitle}>Bookings unavailable</ThemedText>
            <ThemedText selectable themeColor="textSecondary" style={styles.stateText}>
              We couldn&apos;t load your bookings. Check your connection and try again.
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={() => void Promise.all([bookingsQuery.refetch(), settingsQuery.refetch()])}
              style={[styles.retryButton, { backgroundColor: theme.primary }]}
            >
              <ThemedText type="headline" style={{ color: theme.onPrimary }}>Try Again</ThemedText>
            </Pressable>
          </View>
        ) : visibleBookings.length === 0 ? (
          <View style={[styles.stateBox, styles.emptyBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.borderStrong }]}>
            <AppSymbol name={view === 'upcoming' ? 'calendar' : 'clock.arrow.circlepath'} size={30} tintColor={theme.textSecondary} />
            <ThemedText style={styles.stateTitle}>
              {view === 'upcoming' ? 'Nothing booked yet' : 'No session history'}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.stateText}>
              {view === 'upcoming'
                ? 'Choose a group class or personal training slot from the Schedule tab.'
                : 'Past attendance and cancellations will appear here.'}
            </ThemedText>
          </View>
        ) : (
          <View style={styles.bookingList}>{visibleBookings.map(renderBooking)}</View>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.six, gap: Spacing.three },
  segmentedControl: { flexDirection: 'row', padding: Spacing.one, borderRadius: Radius.medium, borderCurve: 'continuous' },
  segmentButton: { flex: 1, minHeight: Spacing.touch, borderRadius: Radius.small, borderCurve: 'continuous', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  segmentText: { ...Typography.captionStrong },
  countBadge: { minWidth: 24, height: 24, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.one },
  countText: { ...Typography.captionStrong, ...Typography.tabular },
  bookingList: { gap: Spacing.two },
  dateColumn: { alignItems: 'center', gap: Spacing.half },
  dayText: { ...Typography.title, ...Typography.tabular },
  upcomingFooter: { minHeight: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  cutoffText: { flex: 1 },
  cancelButton: { alignSelf: 'center', minWidth: 68, height: 36, borderRadius: Radius.medium, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.compact },
  cancelButtonText: { textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false },
  stateBox: { minHeight: 220, padding: Spacing.four, alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  emptyBox: { borderWidth: 1, borderRadius: Radius.large, borderCurve: 'continuous' },
  stateTitle: { ...Typography.headline, textAlign: 'center' },
  stateText: { ...Typography.subhead, maxWidth: 300, textAlign: 'center' },
  retryButton: { minHeight: Spacing.touch, borderRadius: Radius.medium, paddingHorizontal: Spacing.four, alignItems: 'center', justifyContent: 'center' },
});
