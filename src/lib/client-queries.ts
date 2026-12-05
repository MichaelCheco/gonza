import { getGymDateRangeIso } from '@/lib/date-time';
import {
  ensureExpiredPTRequestsFinalized,
  ensurePastBookingsFinalized,
} from '@/lib/maintenance-rpcs';
import { normalizeClientPackageRow, unwrapRelation } from '@/lib/supabase-helpers';
import {
  ClientPackageRow,
  SERVICE_TYPES,
  ServiceSummary,
  sortClientPackages,
  summarizePackagesByService,
} from '@/utils/gym-logic';
import { supabase } from '@/utils/supabase';

export type SessionKind = 'group' | 'personal_training';

export type BookableSession = {
  kind: SessionKind;
  id: number;
  title: string;
  serviceType: SessionKind;
  startsAt: string;
  endsAt: string;
  coachName: string;
  isBooked: boolean;
  requestId: number | null;
  requestStatus: PTRequestStatus | null;
};

export type BookingStatus = 'booked' | 'attended' | 'no_show' | 'cancelled';
export type PTRequestStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired';

export type ClientBooking = {
  id: number;
  serviceType: SessionKind;
  sessionTitle: string;
  startsAt: string;
  endsAt: string;
  coachName: string | null;
  status: BookingStatus;
  cancellationCutoffAt: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
  creditRefundedAt: string | null;
};

export type ClientPTRequest = {
  id: number;
  availabilitySlotId: number;
  sessionTitle: string;
  startsAt: string;
  endsAt: string;
  coachName: string;
  status: PTRequestStatus;
  requestedAt: string;
  respondedAt: string | null;
  withdrawnAt: string | null;
  expiredAt: string | null;
  creditRefundedAt: string | null;
};

export type ClientProfile = {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  instagramHandle: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  clientPackages: ClientPackageRow[];
  groupSummary: ServiceSummary;
  ptSummary: ServiceSummary;
};

export type ClientProfileUpdate = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  instagramHandle: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
};

export type BookingMutationResult = {
  bookingId: number | null;
  requestId: number | null;
  remainingAfter: number | null;
  isUnlimited: boolean;
  cancellationCutoffAt: string | null;
};

export type CancellationResult = {
  bookingId: number;
  creditRefunded: boolean;
  cancellationStatus: string;
};

export type PTRequestWithdrawalResult = {
  requestId: number;
  requestStatus: PTRequestStatus;
  creditRefunded: boolean;
};

export type ClientGymSettings = {
  cancellationWindowHours: number;
  timezone: string;
};

export const clientQueryKeys = {
  all: ['client'] as const,
  profile: (clientId: number | null | undefined) => ['client', 'profile', clientId ?? 'none'] as const,
  schedules: ['client', 'schedule'] as const,
  schedule: (startDate: string, endDateExclusive: string, timezone: string) => (
    ['client', 'schedule', startDate, endDateExclusive, timezone] as const
  ),
  bookings: (clientId: number | null | undefined) => ['client', 'bookings', clientId ?? 'none'] as const,
  ptRequests: (clientId: number | null | undefined) => ['client', 'pt-requests', clientId ?? 'none'] as const,
  settings: ['client', 'settings'] as const,
};

export async function fetchClientGymSettings(): Promise<ClientGymSettings> {
  const { data, error } = await supabase
    .from('gym_settings')
    .select('cancellation_window_hours, timezone')
    .eq('id', true)
    .single();

  if (error) throw error;

  return {
    cancellationWindowHours: data.cancellation_window_hours,
    timezone: data.timezone,
  };
}

export async function fetchBookableSchedule(
  startDate: string,
  endDateExclusive: string,
  timezone: string
): Promise<BookableSession[]> {
  const { startAt, endAt } = getGymDateRangeIso(startDate, endDateExclusive, timezone);
  const { data, error } = await supabase.rpc('get_bookable_schedule', {
    p_start_at: startAt,
    p_end_at: endAt,
  });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    kind: row.session_kind as SessionKind,
    id: row.session_id,
    title: row.title,
    serviceType: row.service_type as SessionKind,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    coachName: row.coach_name,
    isBooked: row.is_booked,
    requestId: row.request_id ?? null,
    requestStatus: (row.request_status as PTRequestStatus | null) ?? null,
  }));
}

export async function fetchClientProfile(clientId: number): Promise<ClientProfile> {
  const { data, error } = await supabase
    .from('clients')
    .select(`
      id,
      first_name,
      last_name,
      email,
      phone,
      instagram_handle,
      emergency_contact_name,
      emergency_contact_phone,
      client_packages (
        id,
        client_id,
        package_id,
        classes_remaining,
        start_date,
        expiration_date,
        payment_status,
        packages (
          id,
          name,
          price,
          total_classes,
          expires_in_weeks,
          service_type,
          is_unlimited,
          package_kind
        )
      )
    `)
    .eq('id', clientId)
    .single();

  if (error) throw error;

  const clientPackages = sortClientPackages((data.client_packages ?? []).map(normalizeClientPackageRow));

  return {
    id: data.id,
    firstName: data.first_name ?? '',
    lastName: data.last_name ?? '',
    email: data.email ?? '',
    phone: data.phone ?? '',
    instagramHandle: data.instagram_handle ?? '',
    emergencyContactName: data.emergency_contact_name ?? '',
    emergencyContactPhone: data.emergency_contact_phone ?? '',
    clientPackages,
    groupSummary: summarizePackagesByService(clientPackages, SERVICE_TYPES.GROUP),
    ptSummary: summarizePackagesByService(clientPackages, SERVICE_TYPES.PERSONAL_TRAINING),
  };
}

export async function updateClientProfile(clientId: number, update: ClientProfileUpdate): Promise<void> {
  const { error } = await supabase
    .from('clients')
    .update({
      first_name: update.firstName.trim(),
      last_name: update.lastName.trim(),
      email: update.email.trim() || null,
      phone: update.phone.trim() || null,
      instagram_handle: update.instagramHandle.trim().replace(/^@+/, '') || null,
      emergency_contact_name: update.emergencyContactName.trim() || null,
      emergency_contact_phone: update.emergencyContactPhone.trim() || null,
    })
    .eq('id', clientId);

  if (error) throw error;
}

export async function fetchClientBookings(clientId: number): Promise<ClientBooking[]> {
  await ensurePastBookingsFinalized(clientId);

  const { data, error } = await supabase
    .from('bookings')
    .select(`
      id,
      service_type,
      session_title,
      starts_at,
      ends_at,
      coach_name,
      status,
      cancellation_cutoff_at,
      cancelled_at,
      cancellation_reason,
      credit_refunded_at
    `)
    .eq('client_id', clientId)
    .order('starts_at', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id,
    serviceType: row.service_type as SessionKind,
    sessionTitle: row.session_title,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    coachName: row.coach_name,
    status: row.status as BookingStatus,
    cancellationCutoffAt: row.cancellation_cutoff_at,
    cancelledAt: row.cancelled_at,
    cancellationReason: row.cancellation_reason,
    creditRefundedAt: row.credit_refunded_at,
  }));
}

export async function fetchClientPTRequests(clientId: number): Promise<ClientPTRequest[]> {
  await ensureExpiredPTRequestsFinalized();

  const { data, error } = await supabase
    .from('pt_booking_requests')
    .select(`
      id,
      availability_slot_id,
      session_title,
      starts_at,
      ends_at,
      coach_name,
      status,
      requested_at,
      responded_at,
      withdrawn_at,
      expired_at,
      credit_refunded_at
    `)
    .eq('client_id', clientId)
    .neq('status', 'accepted')
    .order('starts_at', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id,
    availabilitySlotId: row.availability_slot_id,
    sessionTitle: row.session_title,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    coachName: row.coach_name,
    status: row.status as PTRequestStatus,
    requestedAt: row.requested_at,
    respondedAt: row.responded_at,
    withdrawnAt: row.withdrawn_at,
    expiredAt: row.expired_at,
    creditRefundedAt: row.credit_refunded_at,
  }));
}

export async function bookClientSession(kind: SessionKind, sessionId: number): Promise<BookingMutationResult> {
  if (kind === 'group') {
    const { data, error } = await supabase.rpc('book_my_group_class', {
      p_class_id: sessionId,
    });

    if (error) throw error;

    const row = unwrapRelation(data);
    if (!row) throw new Error('The booking could not be completed.');

    return {
      bookingId: row.booking_id,
      requestId: null,
      remainingAfter: row.remaining_after,
      isUnlimited: row.is_unlimited,
      cancellationCutoffAt: row.cancellation_cutoff_at,
    };
  }

  const { data, error } = await supabase.rpc('request_my_pt_slot', {
    p_availability_slot_id: sessionId,
  });

  if (error) throw error;

  const row = unwrapRelation(data);
  if (!row) throw new Error('The booking could not be completed.');

  return {
    bookingId: null,
    requestId: row.request_id,
    remainingAfter: row.remaining_after,
    isUnlimited: row.is_unlimited,
    cancellationCutoffAt: null,
  };
}

export async function withdrawPTRequest(requestId: number): Promise<PTRequestWithdrawalResult> {
  const { data, error } = await supabase.rpc('withdraw_my_pt_request', {
    p_request_id: requestId,
  });

  if (error) throw error;

  const row = unwrapRelation(data);
  if (!row) throw new Error('The personal training request could not be withdrawn.');

  return {
    requestId: row.request_id,
    requestStatus: row.request_status as PTRequestStatus,
    creditRefunded: row.credit_refunded,
  };
}

export async function cancelClientBooking(bookingId: number): Promise<CancellationResult> {
  const { data, error } = await supabase.rpc('cancel_my_booking', {
    p_booking_id: bookingId,
  });

  if (error) throw error;

  const row = unwrapRelation(data);
  if (!row) throw new Error('The booking could not be cancelled.');

  return {
    bookingId: row.booking_id,
    creditRefunded: row.credit_refunded,
    cancellationStatus: row.cancellation_status,
  };
}
