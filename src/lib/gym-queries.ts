import {
  addGymDays,
  DEFAULT_GYM_TIMEZONE,
  getGymDateRangeIso,
  gymDateTime,
} from '@/lib/date-time';
import {
  ensureClassesGeneratedForDate,
  ensureExpiredPTRequestsFinalized,
} from '@/lib/maintenance-rpcs';
import {
  normalizeClientPackageRow,
  normalizePackageRow,
  RawClientPackageRow,
  unwrapRelation,
} from '@/lib/supabase-helpers';
import {
  ClientPackageRow,
  isFirstClassFreePackage,
  isUnlimitedPackage,
  PackageRow,
  SERVICE_TYPES,
  ServiceSummary,
  sortClientPackages,
  summarizePackagesByService,
} from '@/utils/gym-logic';
import { supabase } from '@/utils/supabase';

export type ClientRecord = {
  id: number;
  first_name: string;
  last_name: string;
  phone: string | null;
  instagram_handle: string | null;
  email?: string | null;
  name: string;
  client_packages: ClientPackageRow[];
  packageSummaries: ServiceSummary[];
};

export type ClientClassHistoryRecord = {
  id: number;
  classId: number;
  clientPackageId: number | null;
  title: string;
  classType: string;
  scheduledDate: string;
  startTime: string;
  packageName: string;
  serviceType: string | null;
};

export type ClientOption = {
  id: number;
  name: string;
  groupStatusLabel: string;
  groupStatusTone: 'ok' | 'attention' | 'last';
};

export type SessionType = {
  id: number;
  time: string;
  title: string;
  type: string;
  clientId?: number;
  checkedIn?: boolean;
};

export type CoachAvailabilitySlot = {
  id: number;
  startsAt: string;
  endsAt: string;
};

export type AdminPTRequest = {
  id: number;
  clientId: number;
  clientName: string;
  availabilitySlotId: number;
  startsAt: string;
  endsAt: string;
  coachName: string;
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired';
  requestedAt: string;
  isUnlimited: boolean;
};

export type PTRequestDecision = 'accepted' | 'declined';

export type RosterItem = {
  id: number;
  clientId: number;
  name: string;
  checkedIn: boolean;
  clientPackageId: number | null;
  remainingAfter: number | null;
  isUnlimited: boolean;
  status: RosterStatus;
};

export type RosterStatus = 'reserved' | 'checked_in' | 'last_class' | 'first_class' | 'no_active_package' | 'already_checked_in';

type RawClientRow = {
  id: number;
  first_name: string;
  last_name: string;
  phone: string | null;
  instagram_handle: string | null;
  email?: string | null;
  client_packages?: RawClientPackageRow[] | null;
};

const SERVICE_ORDER = [SERVICE_TYPES.GROUP, SERVICE_TYPES.PERSONAL_TRAINING];

export const gymQueryKeys = {
  all: ['gym'] as const,
  clients: ['gym', 'clients'] as const,
  packages: ['gym', 'packages'] as const,
  classes: ['gym', 'classes'] as const,
  classesByDate: (date: string) => ['gym', 'classes', date] as const,
  clientClassHistories: ['gym', 'client-class-history'] as const,
  clientClassHistory: (clientId: number | null | undefined) => ['gym', 'client-class-history', clientId ?? 'none'] as const,
  rosters: ['gym', 'rosters'] as const,
  roster: (classId: number | null | undefined) => ['gym', 'rosters', classId ?? 'none'] as const,
  coachAvailability: ['gym', 'coach-availability'] as const,
  coachAvailabilityByDate: (date: string, timezone: string = DEFAULT_GYM_TIMEZONE) => ['gym', 'coach-availability', date, timezone] as const,
  ptRequests: ['gym', 'pt-requests'] as const,
};

export function decorateClient(client: RawClientRow): ClientRecord {
  const ledger = sortClientPackages((client.client_packages ?? []).map(normalizeClientPackageRow));

  return {
    id: client.id,
    first_name: client.first_name,
    last_name: client.last_name,
    phone: client.phone,
    instagram_handle: client.instagram_handle,
    email: client.email,
    name: `${client.first_name} ${client.last_name}`.trim(),
    client_packages: ledger,
    packageSummaries: SERVICE_ORDER.map((serviceType) => summarizePackagesByService(ledger, serviceType)),
  };
}

function getGroupRosterPreview(client: ClientRecord): Pick<ClientOption, 'groupStatusLabel' | 'groupStatusTone'> {
  const groupSummary = client.packageSummaries.find((summary) => summary.serviceType === SERVICE_TYPES.GROUP);

  if (!groupSummary || groupSummary.totalCount === 0) {
    return { groupStatusLabel: 'No package', groupStatusTone: 'attention' };
  }

  if (groupSummary.unpaidCount > 0) {
    return { groupStatusLabel: 'Unpaid', groupStatusTone: 'attention' };
  }

  if (groupSummary.hasUnlimited) {
    return { groupStatusLabel: 'Unlimited', groupStatusTone: 'ok' };
  }

  if (groupSummary.usableClasses <= 0) {
    return { groupStatusLabel: 'No active package', groupStatusTone: 'attention' };
  }

  if (groupSummary.usableClasses === 1) {
    return { groupStatusLabel: 'Last class', groupStatusTone: 'last' };
  }

  return { groupStatusLabel: `${groupSummary.usableClasses} left`, groupStatusTone: 'ok' };
}

export function toClientOption(client: ClientRecord): ClientOption {
  const groupPreview = getGroupRosterPreview(client);

  return {
    id: client.id,
    name: client.name,
    ...groupPreview,
  };
}

export async function fetchClients(): Promise<ClientRecord[]> {
  const { data, error } = await supabase
    .from('clients')
    .select(`
      id, first_name, last_name, phone, instagram_handle, email,
      client_packages (
        id, client_id, package_id, classes_remaining, start_date, expiration_date, payment_status,
        packages ( id, name, price, total_classes, expires_in_weeks, service_type, is_unlimited, package_kind )
      )
    `)
    .order('first_name', { ascending: true });

  if (error) throw error;
  return (data ?? []).map(decorateClient);
}

export async function fetchClientClassHistory(
  clientId: number,
  timezone: string = DEFAULT_GYM_TIMEZONE
): Promise<ClientClassHistoryRecord[]> {
  const { data, error } = await supabase
    .from('attendance')
    .select(`
      id,
      class_id,
      client_package_id,
      classes ( id, title, class_type, scheduled_date, start_time ),
      client_packages (
        id,
        packages ( id, name, service_type )
      )
    `)
    .eq('client_id', clientId)
    .not('checked_in_at', 'is', null);

  if (error) throw error;

  return (data ?? [])
    .map((attendanceRow) => {
      const classData = unwrapRelation(attendanceRow.classes);
      const clientPackageData = unwrapRelation(attendanceRow.client_packages);
      const packageData = unwrapRelation(clientPackageData?.packages);

      return {
        id: attendanceRow.id,
        classId: attendanceRow.class_id,
        clientPackageId: attendanceRow.client_package_id,
        title: classData?.title ?? 'Class',
        classType: classData?.class_type ?? 'Class',
        scheduledDate: classData?.scheduled_date ?? '',
        startTime: classData?.start_time ?? '',
        packageName: packageData?.name ?? 'Unknown package',
        serviceType: packageData?.service_type ?? null,
      };
    })
    .sort((a, b) => {
      const aTime = gymDateTime(a.scheduledDate, a.startTime, timezone).valueOf();
      const bTime = gymDateTime(b.scheduledDate, b.startTime, timezone).valueOf();

      return bTime - aTime;
    });
}

export async function fetchPackages(): Promise<PackageRow[]> {
  const { data, error } = await supabase
    .from('packages')
    .select('id, name, price, total_classes, expires_in_weeks, service_type, is_unlimited')
    .order('service_type', { ascending: true })
    .order('id', { ascending: true });

  if (error) throw error;
  return (data ?? []).map(normalizePackageRow);
}

export async function fetchClassesByDate(
  selectedDate: string,
  timezone: string = DEFAULT_GYM_TIMEZONE
): Promise<SessionType[]> {
  await ensureClassesGeneratedForDate(selectedDate);

  const { data, error } = await supabase
    .from('classes')
    .select(`
      id,
      title,
      class_type,
      start_time,
      attendance (
        client_package_id,
        checked_in_at,
        client_id,
        clients (id, first_name, last_name)
      )
    `)
    .eq('scheduled_date', selectedDate)
    .order('start_time', { ascending: true });

  if (error) throw error;

  return (data ?? []).map((session) => {
    const isPT = session.class_type === 'Personal Training';
    const firstAttendee = unwrapRelation(session.attendance?.[0]?.clients);

    return {
      id: session.id,
      time: gymDateTime(selectedDate, session.start_time, timezone).format('h:mm A'),
      title: isPT && firstAttendee ? `${firstAttendee.first_name} ${firstAttendee.last_name}` : session.title,
      type: session.class_type,
      clientId: firstAttendee?.id,
      checkedIn: !!session.attendance?.[0]?.checked_in_at,
    };
  });
}

export async function fetchCoachAvailabilityByDate(
  selectedDate: string,
  timezone: string = DEFAULT_GYM_TIMEZONE
): Promise<CoachAvailabilitySlot[]> {
  const { startAt, endAt } = getGymDateRangeIso(
    selectedDate,
    addGymDays(selectedDate, 1),
    timezone
  );
  const { data, error } = await supabase
    .from('coach_availability')
    .select('id, starts_at, ends_at')
    .eq('status', 'available')
    .gte('starts_at', startAt)
    .lt('starts_at', endAt)
    .order('starts_at', { ascending: true });

  if (error) throw error;

  return (data ?? []).map((slot) => ({
    id: slot.id,
    startsAt: slot.starts_at,
    endsAt: slot.ends_at,
  }));
}

export async function publishCoachAvailability(
  coachUserId: string,
  startsAt: string,
  endsAt: string
): Promise<void> {
  const { error } = await supabase.from('coach_availability').insert({
    coach_user_id: coachUserId,
    starts_at: startsAt,
    ends_at: endsAt,
    status: 'available',
  });

  if (error) throw error;
}

export async function removeCoachAvailability(slotId: number): Promise<void> {
  const { error } = await supabase
    .from('coach_availability')
    .delete()
    .eq('id', slotId)
    .eq('status', 'available');

  if (error) throw error;
}

export async function fetchPendingPTRequests(): Promise<AdminPTRequest[]> {
  await ensureExpiredPTRequestsFinalized();

  const { data, error } = await supabase
    .from('pt_booking_requests')
    .select(`
      id,
      client_id,
      availability_slot_id,
      starts_at,
      ends_at,
      coach_name,
      status,
      requested_at,
      is_unlimited,
      clients ( id, first_name, last_name )
    `)
    .eq('status', 'pending')
    .order('starts_at', { ascending: true });

  if (error) throw error;

  return (data ?? []).map((row) => {
    const clientData = unwrapRelation(row.clients);
    return {
      id: row.id,
      clientId: row.client_id,
      clientName: `${clientData?.first_name ?? ''} ${clientData?.last_name ?? ''}`.trim() || 'Client',
      availabilitySlotId: row.availability_slot_id,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      coachName: row.coach_name,
      status: row.status as AdminPTRequest['status'],
      requestedAt: row.requested_at,
      isUnlimited: row.is_unlimited,
    };
  });
}

export async function respondToPTRequest(
  requestId: number,
  decision: PTRequestDecision
): Promise<{ requestId: number; status: AdminPTRequest['status']; bookingId: number | null; creditRefunded: boolean }> {
  const { data, error } = await supabase.rpc('respond_to_pt_request', {
    p_request_id: requestId,
    p_decision: decision,
  });

  if (error) throw error;

  const row = unwrapRelation(data);
  if (!row) throw new Error('The personal training request could not be updated.');

  return {
    requestId: row.request_id,
    status: row.request_status as AdminPTRequest['status'],
    bookingId: row.booking_id ?? null,
    creditRefunded: row.credit_refunded,
  };
}

export async function fetchRoster(classId: number): Promise<RosterItem[]> {
  const { data, error } = await supabase
    .from('attendance')
    .select(`
      id,
      client_id,
      client_package_id,
      booking_id,
      checked_in_at,
      clients ( id, first_name, last_name ),
      client_packages (
        id,
        classes_remaining,
        packages ( id, name, service_type, is_unlimited )
      )
    `)
    .eq('class_id', classId);

  if (error) throw error;

  return (data ?? []).map((attendanceRow) => {
    const clientData = unwrapRelation(attendanceRow.clients);
    const clientPackage = unwrapRelation(attendanceRow.client_packages);
    const packageData = unwrapRelation(clientPackage?.packages);
    const remainingAfter = typeof clientPackage?.classes_remaining === 'number' ? clientPackage.classes_remaining : null;
    const isUnlimited = isUnlimitedPackage(packageData);
    const checkedIn = !!attendanceRow.checked_in_at;
    let status: RosterStatus = attendanceRow.booking_id && !checkedIn
      ? 'reserved'
      : checkedIn
        ? 'checked_in'
        : 'no_active_package';

    if (checkedIn && isFirstClassFreePackage(packageData)) {
      status = 'first_class';
    } else if (checkedIn && !isUnlimited && remainingAfter === 0) {
      status = 'last_class';
    }

    return {
      id: attendanceRow.id,
      clientId: attendanceRow.client_id,
      name: `${clientData?.first_name ?? ''} ${clientData?.last_name ?? ''}`.trim() || 'Client',
      checkedIn,
      clientPackageId: attendanceRow.client_package_id ?? null,
      remainingAfter,
      isUnlimited,
      status,
    };
  });
}
