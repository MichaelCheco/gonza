import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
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
import { SessionServiceLabel, SessionStatus, SessionSummaryCard } from '@/components/session-summary-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing, Typography } from '@/constants/theme';
import { useGymTimezone } from '@/hooks/use-gym-timezone';
import { useTheme } from '@/hooks/use-theme';
import { gymTime } from '@/lib/date-time';
import {
  AdminPTRequest,
  fetchPendingPTRequests,
  gymQueryKeys,
  PTRequestDecision,
  respondToPTRequest,
} from '@/lib/gym-queries';

export default function RequestsScreen() {
  const theme = useTheme();
  const timezone = useGymTimezone();
  const queryClient = useQueryClient();
  const requestsQuery = useQuery({
    queryKey: gymQueryKeys.ptRequests,
    queryFn: fetchPendingPTRequests,
  });
  const refetchRequests = requestsQuery.refetch;

  useFocusEffect(useCallback(() => {
    void refetchRequests();
  }, [refetchRequests]));

  const responseMutation = useMutation({
    mutationFn: ({ requestId, decision }: { requestId: number; decision: PTRequestDecision }) => (
      respondToPTRequest(requestId, decision)
    ),
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: gymQueryKeys.ptRequests }),
        queryClient.invalidateQueries({ queryKey: gymQueryKeys.classes }),
        queryClient.invalidateQueries({ queryKey: gymQueryKeys.coachAvailability }),
        queryClient.invalidateQueries({ queryKey: gymQueryKeys.clients }),
      ]);
      const expired = result.status === 'expired';
      Alert.alert(
        result.status === 'accepted'
          ? 'Request Accepted'
          : expired ? 'Request Expired' : 'Request Declined',
        result.status === 'accepted'
          ? 'The PT session is now on the schedule.'
          : expired
            ? 'The session time passed, so the request expired and its reserved credit was returned.'
            : 'The slot is available again and the reserved credit was returned.'
      );
    },
    onError: (error) => Alert.alert(
      'Request Not Updated',
      error instanceof Error ? error.message : 'Refresh the requests and try again.'
    ),
  });

  const respond = (request: AdminPTRequest, decision: PTRequestDecision) => {
    if (responseMutation.isPending) return;
    responseMutation.mutate({ requestId: request.id, decision });
  };

  const renderRequest = (request: AdminPTRequest) => {
    const start = gymTime(request.startsAt, timezone);
    const end = gymTime(request.endsAt, timezone);
    const isCurrent = responseMutation.isPending
      && responseMutation.variables?.requestId === request.id;

    return (
      <SessionSummaryCard
        accessibilityLabel={`${request.clientName}, personal training request, ${start.format('dddd, MMMM D [at] h:mm A')}`}
        compact
        groupAccessibility={false}
        key={request.id}
        leading={(
          <View style={styles.dateColumn}>
            <ThemedText type="captionStrong" themeColor="textSecondary">{start.format('MMM')}</ThemedText>
            <ThemedText selectable style={styles.dayText}>{start.format('D')}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">{start.format('ddd')}</ThemedText>
          </View>
        )}
      >
        <SessionServiceLabel kind="personal_training" />
        <ThemedText selectable type="headline">{request.clientName}</ThemedText>
        <ThemedText selectable type="caption" themeColor="textSecondary">
          {start.format('h:mm A')}–{end.format('h:mm A')} • {request.coachName}
        </ThemedText>
        <View style={styles.requestMeta}>
          <SessionStatus label="Credit reserved" tone="muted" />
          <ThemedText type="caption" themeColor="textSecondary">
            Requested {gymTime(request.requestedAt, timezone).format('MMM D, h:mm A')}
          </ThemedText>
        </View>
        <View style={styles.actionRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: responseMutation.isPending }}
            disabled={responseMutation.isPending}
            onPress={() => respond(request, 'declined')}
            style={({ pressed }) => [
              styles.actionButton,
              styles.declineButton,
              { borderColor: theme.borderStrong, opacity: pressed ? 0.68 : 1 },
            ]}
          >
            <ThemedText type="captionStrong">Decline</ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: responseMutation.isPending }}
            disabled={responseMutation.isPending}
            onPress={() => respond(request, 'accepted')}
            style={({ pressed }) => [
              styles.actionButton,
              { backgroundColor: theme.primary, opacity: pressed ? 0.75 : 1 },
            ]}
          >
            {isCurrent ? (
              <ActivityIndicator size="small" color={theme.onPrimary} />
            ) : (
              <ThemedText type="captionStrong" style={{ color: theme.onPrimary }}>Accept</ThemedText>
            )}
          </Pressable>
        </View>
      </SessionSummaryCard>
    );
  };

  return (
    <ThemedView type="screen" style={styles.container}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={(
          <RefreshControl
            refreshing={requestsQuery.isRefetching}
            onRefresh={() => void requestsQuery.refetch()}
            tintColor={theme.primary}
          />
        )}
      >
        <View style={styles.header}>
          <ThemedText style={styles.title}>PT Requests</ThemedText>
          <ThemedText type="subhead" themeColor="textSecondary">
            Review reserved personal training times.
          </ThemedText>
        </View>

        {requestsQuery.isLoading ? (
          <View style={styles.stateBox}>
            <ActivityIndicator color={theme.primary} />
            <ThemedText themeColor="textSecondary">Loading requests…</ThemedText>
          </View>
        ) : requestsQuery.error ? (
          <View style={styles.stateBox}>
            <AppSymbol name="exclamationmark.triangle.fill" size={28} tintColor={theme.warning} />
            <ThemedText type="headline">Requests unavailable</ThemedText>
            <Pressable
              accessibilityRole="button"
              onPress={() => void requestsQuery.refetch()}
              style={[styles.retryButton, { backgroundColor: theme.primary }]}
            >
              <ThemedText type="headline" style={{ color: theme.onPrimary }}>Try Again</ThemedText>
            </Pressable>
          </View>
        ) : requestsQuery.data?.length ? (
          <View style={styles.list}>{requestsQuery.data.map(renderRequest)}</View>
        ) : (
          <View style={[styles.stateBox, styles.emptyBox, { borderColor: theme.borderStrong, backgroundColor: theme.surfaceElevated }]}>
            <AppSymbol name="calendar" size={30} tintColor={theme.textSecondary} />
            <ThemedText type="headline">No pending requests</ThemedText>
            <ThemedText type="subhead" themeColor="textSecondary" style={styles.centeredText}>
              New personal training requests will appear here automatically.
            </ThemedText>
          </View>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: Spacing.three, paddingBottom: Spacing.six, gap: Spacing.three },
  header: { gap: Spacing.half },
  title: { ...Typography.title },
  list: { gap: Spacing.two },
  dateColumn: { alignItems: 'center', gap: Spacing.half },
  dayText: { ...Typography.title, ...Typography.tabular },
  requestMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  actionRow: { flexDirection: 'row', gap: Spacing.two, paddingTop: Spacing.one },
  actionButton: { flex: 1, minHeight: 42, borderRadius: Radius.medium, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  declineButton: { borderWidth: 1 },
  stateBox: { minHeight: 220, padding: Spacing.four, alignItems: 'center', justifyContent: 'center', gap: Spacing.two },
  emptyBox: { borderWidth: 1, borderRadius: Radius.large, borderCurve: 'continuous' },
  centeredText: { textAlign: 'center', maxWidth: 300 },
  retryButton: { minHeight: Spacing.touch, borderRadius: Radius.medium, paddingHorizontal: Spacing.four, alignItems: 'center', justifyContent: 'center' },
});
