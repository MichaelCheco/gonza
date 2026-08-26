import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Href, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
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
import { Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  BookableSession,
  clientQueryKeys,
  fetchBookableSchedule,
  fetchClientGymSettings,
  fetchClientProfile,
} from '@/lib/client-queries';
import {
  dayjs,
  DEFAULT_GYM_TIMEZONE,
  getDurationLabel,
  getTimeZoneDisplayName,
  gymTime,
} from '@/lib/date-time';
import { useAuth } from '@/providers/auth-provider';

const getBalanceLabel = (hasUnlimited: boolean, usableClasses: number) => {
  if (hasUnlimited) return 'Unlimited';
  if (usableClasses === 1) return '1 credit';
  return `${usableClasses} credits`;
};

const getRangeLabel = (start: dayjs.Dayjs, end: dayjs.Dayjs) => (
  start.month() === end.month()
    ? `${start.format('MMM D')}–${end.format('D')}`
    : `${start.format('MMM D')}–${end.format('MMM D')}`
);

export default function ClientScheduleScreen() {
  const theme = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { clientId } = useAuth();
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [weekOffset, setWeekOffset] = useState(0);
  const [navigatingWeek, setNavigatingWeek] = useState<-1 | 1 | null>(null);

  const settingsQuery = useQuery({
    queryKey: clientQueryKeys.settings,
    queryFn: fetchClientGymSettings,
  });
  const timezone = settingsQuery.data?.timezone ?? DEFAULT_GYM_TIMEZONE;
  const gymToday = useMemo(() => gymTime(dayjs(), timezone).startOf('day'), [timezone]);
  const getWeekRange = useCallback((offset: number) => {
    const start = gymToday.add(offset * 7, 'day');
    return {
      start,
      startDate: start.format('YYYY-MM-DD'),
      endDateExclusive: start.add(7, 'day').format('YYYY-MM-DD'),
    };
  }, [gymToday]);
  const weekRange = getWeekRange(weekOffset);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => weekRange.start.add(index, 'day')),
    [weekRange.start]
  );
  const selectedDay = weekDays[selectedDayIndex];
  const selectedDate = selectedDay.format('YYYY-MM-DD');

  const scheduleQuery = useQuery({
    queryKey: clientQueryKeys.schedule(
      weekRange.startDate,
      weekRange.endDateExclusive,
      timezone
    ),
    queryFn: () => fetchBookableSchedule(
      weekRange.startDate,
      weekRange.endDateExclusive,
      timezone
    ),
    enabled: settingsQuery.isSuccess,
  });
  const profileQuery = useQuery({
    queryKey: clientQueryKeys.profile(clientId),
    queryFn: () => fetchClientProfile(clientId!),
    enabled: !!clientId,
  });

  const sessionsByDate = useMemo(() => {
    const grouped = new Map<string, BookableSession[]>();
    for (const session of scheduleQuery.data ?? []) {
      const dateKey = gymTime(session.startsAt, timezone).format('YYYY-MM-DD');
      const sessions = grouped.get(dateKey) ?? [];
      sessions.push(session);
      grouped.set(dateKey, sessions);
    }
    return grouped;
  }, [scheduleQuery.data, timezone]);
  const sessions = sessionsByDate.get(selectedDate) ?? [];
  const profile = profileQuery.data;
  const groupHasCredit = !!profile
    && (profile.groupSummary.hasUnlimited || profile.groupSummary.usableClasses > 0);
  const ptHasCredit = !!profile
    && (profile.ptSummary.hasUnlimited || profile.ptSummary.usableClasses > 0);
  const refreshing = scheduleQuery.isRefetching
    || profileQuery.isRefetching
    || settingsQuery.isRefetching;

  const prefetchWeek = useCallback((offset: number) => {
    const range = getWeekRange(offset);
    return queryClient.prefetchQuery({
      queryKey: clientQueryKeys.schedule(range.startDate, range.endDateExclusive, timezone),
      queryFn: () => fetchBookableSchedule(range.startDate, range.endDateExclusive, timezone),
      staleTime: 30_000,
    });
  }, [getWeekRange, queryClient, timezone]);

  useEffect(() => {
    if (scheduleQuery.isSuccess) {
      void prefetchWeek(weekOffset + 1);
    }
  }, [prefetchWeek, scheduleQuery.isSuccess, weekOffset]);

  const handleRefresh = () => {
    void Promise.all([
      scheduleQuery.refetch(),
      profileQuery.refetch(),
      settingsQuery.refetch(),
    ]);
  };

  const openConfirmation = (session: BookableSession) => {
    router.push({
      pathname: '/confirm',
      params: {
        kind: session.kind,
        id: session.id,
        date: selectedDate,
      },
    } as unknown as Href);
  };

  const changeWeek = async (direction: -1 | 1) => {
    const nextOffset = Math.max(0, weekOffset + direction);
    if (nextOffset === weekOffset || navigatingWeek) return;

    setNavigatingWeek(direction);
    await prefetchWeek(nextOffset);
    setWeekOffset(nextOffset);
    setSelectedDayIndex(0);
    setNavigatingWeek(null);
  };

  const goToToday = () => {
    setWeekOffset(0);
    setSelectedDayIndex(0);
  };

  const renderSession = ({ item: session }: { item: BookableSession }) => {
    const start = gymTime(session.startsAt, timezone);
    const duration = getDurationLabel(session.startsAt, session.endsAt);
    const serviceLabel = session.kind === 'personal_training'
      ? '1-on-1 personal training'
      : 'group class';
    const hasCredit = session.kind === 'personal_training' ? ptHasCredit : groupHasCredit;
    const statusLabel = session.isBooked ? 'Booked' : !hasCredit ? 'Pass required' : null;
    const metadata = [duration, session.coachName].filter(Boolean).join(' · ');
    const accessibilityLabel = [
      session.title,
      serviceLabel,
      start.format('dddd, MMMM D [at] h:mm A'),
      duration,
      session.coachName,
      statusLabel,
      session.isBooked ? 'View booking' : 'Reserve',
    ].filter(Boolean).join(', ');

    return (
      <SessionSummaryCard
        accessibilityHint={session.isBooked
          ? 'Opens your booking details'
          : !hasCredit
            ? 'Opens session details and pass requirements'
            : 'Opens booking confirmation'}
        accessibilityLabel={accessibilityLabel}
        leading={(
          <View accessible={false} style={styles.timeColumn}>
            <ThemedText style={styles.timeText}>{start.format('h:mm')}</ThemedText>
            <ThemedText type="captionStrong" themeColor="textSecondary">
              {start.format('A')}
            </ThemedText>
          </View>
        )}
        onPress={() => openConfirmation(session)}
        trailing={(
          <View style={[
            styles.reserveButton,
            { backgroundColor: session.isBooked ? theme.backgroundElement : theme.primary },
          ]}>
            <ThemedText
              type="captionStrong"
              style={{ color: session.isBooked ? theme.text : theme.onPrimary }}
            >
              {session.isBooked ? 'View' : 'Reserve'}
            </ThemedText>
          </View>
        )}
      >
        <SessionServiceLabel kind={session.kind} />
        <ThemedText type="headline" numberOfLines={2}>{session.title}</ThemedText>
        <ThemedText type="caption" themeColor="textSecondary" numberOfLines={2}>
          {metadata}
        </ThemedText>
        {statusLabel ? (
          <SessionStatus
            label={statusLabel}
            tone={session.isBooked ? 'success' : 'warning'}
          />
        ) : null}
      </SessionSummaryCard>
    );
  };

  const renderEmptyState = () => {
    if (settingsQuery.isLoading || scheduleQuery.isLoading) {
      return (
        <View style={styles.stateBox}>
          <ActivityIndicator color={theme.primary} />
          <ThemedText type="subhead" themeColor="textSecondary">Loading schedule…</ThemedText>
        </View>
      );
    }

    if (settingsQuery.error || scheduleQuery.error) {
      return (
        <View style={[styles.stateBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.borderStrong }]}>
          <AppSymbol name="exclamationmark.triangle.fill" size={26} tintColor={theme.warning} />
          <ThemedText type="headline">Schedule unavailable</ThemedText>
          <ThemedText selectable type="subhead" themeColor="textSecondary" style={styles.centeredText}>
            We couldn&apos;t load the current schedule. Check your connection and try again.
          </ThemedText>
          <Pressable
            accessibilityRole="button"
            onPress={handleRefresh}
            style={({ pressed }) => [
              styles.retryButton,
              { backgroundColor: theme.primary, opacity: pressed ? 0.78 : 1 },
            ]}
          >
            <ThemedText type="headline" style={{ color: theme.onPrimary }}>Try Again</ThemedText>
          </Pressable>
        </View>
      );
    }

    const weekHasSessions = (scheduleQuery.data?.length ?? 0) > 0;
    return (
      <View style={[styles.stateBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.borderStrong }]}>
        <AppSymbol name="calendar" size={30} tintColor={theme.textSecondary} />
        <ThemedText type="headline">No sessions on this day</ThemedText>
        <ThemedText type="subhead" themeColor="textSecondary" style={styles.centeredText}>
          {weekHasSessions
            ? 'Choose a day with a red availability dot.'
            : 'There are no open sessions in this range. Try the next 7 days.'}
        </ThemedText>
      </View>
    );
  };

  const rangeLabel = getRangeLabel(weekDays[0], weekDays[6]);
  const selectedSessionCount = sessions.length;
  const listHeader = (
    <View style={styles.headerContent}>
      <View style={styles.weekNavigator}>
        <View style={styles.rangeText}>
          <ThemedText type="headline" selectable>{rangeLabel}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">7-day schedule</ThemedText>
        </View>
        <View style={styles.weekActions}>
          {weekOffset > 0 ? (
            <Pressable
              accessibilityLabel="Return to today"
              accessibilityRole="button"
              hitSlop={Spacing.one}
              onPress={goToToday}
              style={({ pressed }) => [styles.todayButton, { opacity: pressed ? 0.65 : 1 }]}
            >
              <ThemedText type="captionStrong" style={{ color: theme.primary }}>Today</ThemedText>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityLabel="Previous 7 days"
            accessibilityRole="button"
            accessibilityState={{ disabled: weekOffset === 0 || !!navigatingWeek }}
            disabled={weekOffset === 0 || !!navigatingWeek}
            hitSlop={Spacing.one}
            onPress={() => void changeWeek(-1)}
            style={({ pressed }) => [
              styles.weekArrow,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.borderStrong,
                opacity: weekOffset === 0 ? 0.38 : pressed ? 0.68 : 1,
              },
            ]}
          >
            {navigatingWeek === -1 ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <AppSymbol name="chevron.left" size={18} tintColor={theme.text} />
            )}
          </Pressable>
          <Pressable
            accessibilityLabel="Next 7 days"
            accessibilityRole="button"
            accessibilityState={{ disabled: !!navigatingWeek }}
            disabled={!!navigatingWeek}
            hitSlop={Spacing.one}
            onPress={() => void changeWeek(1)}
            style={({ pressed }) => [
              styles.weekArrow,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.borderStrong,
                opacity: pressed ? 0.68 : 1,
              },
            ]}
          >
            {navigatingWeek === 1 ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <AppSymbol name="chevron.right" size={18} tintColor={theme.text} />
            )}
          </Pressable>
        </View>
      </View>

      <ScrollView
        accessibilityRole="tablist"
        contentContainerStyle={styles.weekRow}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {weekDays.map((date, index) => {
          const dateKey = date.format('YYYY-MM-DD');
          const selected = index === selectedDayIndex;
          const isToday = dateKey === gymToday.format('YYYY-MM-DD');
          const count = sessionsByDate.get(dateKey)?.length ?? 0;
          const dayLabel = [
            date.format('dddd, MMMM D'),
            isToday ? 'today' : null,
            count === 1 ? '1 session available' : `${count} sessions available`,
          ].filter(Boolean).join(', ');

          return (
            <Pressable
              accessibilityLabel={dayLabel}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              key={dateKey}
              onPress={() => setSelectedDayIndex(index)}
              style={({ pressed }) => [
                styles.dayButton,
                {
                  backgroundColor: selected ? theme.primary : theme.surfaceElevated,
                  borderColor: selected ? theme.primary : theme.borderStrong,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <ThemedText
                type="captionStrong"
                style={{ color: selected ? theme.onPrimary : theme.textSecondary }}
              >
                {date.format('ddd')}
              </ThemedText>
              <ThemedText
                style={[styles.dayNumber, { color: selected ? theme.onPrimary : theme.text }]}
              >
                {date.format('D')}
              </ThemedText>
              <View
                style={[
                  styles.availabilityDot,
                  {
                    backgroundColor: count > 0
                      ? selected ? theme.onPrimary : theme.primary
                      : 'transparent',
                  },
                ]}
              />
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[
        styles.balanceCard,
        {
          backgroundColor: theme.surfaceElevated,
          borderColor: profileQuery.error ? theme.warning : theme.borderStrong,
          boxShadow: Shadows.card,
        },
      ]}>
        {profileQuery.isLoading ? (
          <View style={styles.inlineState}>
            <ActivityIndicator size="small" color={theme.primary} />
            <ThemedText type="caption" themeColor="textSecondary">Loading pass balance…</ThemedText>
          </View>
        ) : profileQuery.error ? (
          <View style={styles.balanceError}>
            <View style={styles.balanceErrorText}>
              <ThemedText type="captionStrong" style={{ color: theme.warning }}>Pass balance unavailable</ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">Schedule availability is still current.</ThemedText>
            </View>
            <Pressable
              accessibilityLabel="Retry pass balance"
              accessibilityRole="button"
              hitSlop={Spacing.one}
              onPress={() => void profileQuery.refetch()}
              style={({ pressed }) => [styles.balanceRetry, { opacity: pressed ? 0.6 : 1 }]}
            >
              <ThemedText type="captionStrong" style={{ color: theme.primary }}>Retry</ThemedText>
            </Pressable>
          </View>
        ) : (
          <>
            <ThemedText type="eyebrow" themeColor="textSecondary">Available passes</ThemedText>
            <View style={styles.balanceValues}>
              <ThemedText selectable type="callout">
                <ThemedText type="captionStrong">Group </ThemedText>
                {profile ? getBalanceLabel(profile.groupSummary.hasUnlimited, profile.groupSummary.usableClasses) : '—'}
              </ThemedText>
              <View style={[styles.balanceDivider, { backgroundColor: theme.backgroundSelected }]} />
              <ThemedText selectable type="callout">
                <ThemedText type="captionStrong">PT </ThemedText>
                {profile ? getBalanceLabel(profile.ptSummary.hasUnlimited, profile.ptSummary.usableClasses) : '—'}
              </ThemedText>
            </View>
            {!groupHasCredit && !ptHasCredit ? (
              <ThemedText type="caption" themeColor="textSecondary">
                Contact the gym to add a pass before booking.
              </ThemedText>
            ) : null}
          </>
        )}
      </View>

      <View style={styles.sectionHeader}>
        <ThemedText selectable style={styles.dateTitle}>
          {selectedDay.format('dddd, MMMM D')}
        </ThemedText>
        {!settingsQuery.isLoading && !scheduleQuery.isLoading && !scheduleQuery.error ? (
          <ThemedText type="callout" themeColor="textSecondary">
            {selectedSessionCount} {selectedSessionCount === 1 ? 'session' : 'sessions'} available
          </ThemedText>
        ) : null}
        <ThemedText type="caption" themeColor="textSecondary">
          Times shown in {getTimeZoneDisplayName(timezone)} ({timezone.replaceAll('_', ' ')})
        </ThemedText>
      </View>
    </View>
  );

  return (
    <ThemedView type="screen" style={styles.container}>
      <FlatList
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        data={sessions}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        keyExtractor={(session) => `${session.kind}-${session.id}`}
        ListEmptyComponent={renderEmptyState}
        ListHeaderComponent={listHeader}
        refreshControl={(
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.primary}
          />
        )}
        renderItem={renderSession}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.six },
  headerContent: { gap: Spacing.three, paddingBottom: Spacing.three },
  weekNavigator: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  rangeText: { flex: 1, gap: Spacing.half },
  weekActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  todayButton: { minHeight: Spacing.touch, justifyContent: 'center', paddingHorizontal: Spacing.two },
  weekArrow: {
    width: Spacing.touch,
    height: Spacing.touch,
    borderWidth: 1,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekRow: { flexDirection: 'row', gap: Spacing.one },
  dayButton: {
    minWidth: 52,
    minHeight: 72,
    borderWidth: 1,
    borderRadius: Radius.medium,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.half,
    paddingVertical: Spacing.one,
  },
  dayNumber: { ...Typography.headline, ...Typography.tabular },
  availabilityDot: { width: 6, height: 6, borderRadius: Radius.full },
  balanceCard: {
    minHeight: 84,
    borderWidth: 1,
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    padding: Spacing.three,
    gap: Spacing.one,
    justifyContent: 'center',
  },
  balanceValues: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  balanceDivider: { width: 1, height: 18 },
  inlineState: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  balanceError: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  balanceErrorText: { flex: 1, gap: Spacing.half },
  balanceRetry: { minWidth: Spacing.touch, minHeight: Spacing.touch, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { gap: Spacing.half, paddingTop: Spacing.one },
  dateTitle: { ...Typography.title },
  separator: { height: Spacing.two },
  timeColumn: { alignItems: 'center', justifyContent: 'center' },
  timeText: { ...Typography.headline, ...Typography.tabular },
  reserveButton: {
    minHeight: 36,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.compact,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateBox: {
    minHeight: 200,
    borderWidth: 1,
    borderRadius: Radius.large,
    borderCurve: 'continuous',
    padding: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  centeredText: { maxWidth: 320, textAlign: 'center' },
  retryButton: {
    minHeight: Spacing.touch,
    borderRadius: Radius.medium,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
