import dayjs from 'dayjs';

import {
  ClientPackageRow,
  isFirstClassFreePackage,
  isUnlimitedPackage,
  PackageRow,
  SERVICE_TYPES,
  ServiceSummary,
  sortClientPackages,
  summarizePackagesByService,
} from '../../utils/gym-logic';
import { supabase } from '../../utils/supabase';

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
  id: string;
  classId: string;
  clientPackageId: string;
  title: string;
  classType: string;
  scheduledDate: string;
  startTime: string;
  packageName: string;
  serviceType: string | null;
};

export type ClientOption = {
  id: string;
  name: string;
  groupStatusLabel: string;
  groupStatusTone: 'ok' | 'attention' | 'last';
};

export type SessionType = {
  id: string;
  time: string;
  title: string;
  type: string;
  clientId?: string;
  checkedIn?: boolean;
};

export type CoachAvailabilitySlot = {
  id: string;
  startsAt: string;
  endsAt: string;
};

export type AdminPTRequest = {
  id: string;
  clientId: string;
  clientName: string;
  availabilitySlotId: string;
  startsAt: string;
  endsAt: string;
  coachName: string;
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired';
  requestedAt: string;
  isUnlimited: boolean;
};

export type PTRequestDecision = 'accepted' | 'declined';

export type RosterItem = {
  id: string;
  clientId: string;
  name: string;
  checkedIn: boolean;
  clientPackageId: string | null;
  remainingAfter: number | null;
  isUnlimited: boolean;
  status: RosterStatus;
};

export type RosterStatus = 'reserved' | 'checked_in' | 'last_class' | 'first_class' | 'no_active_package' | 'already_checked_in';

const SERVICE_ORDER = [SERVICE_TYPES.GROUP, SERVICE_TYPES.PERSONAL_TRAINING];

export const gymQueryKeys = {
  all: ['gym'] as const,
  clients: ['gym', 'clients'] as const,
  packages: ['gym', 'packages'] as const,
  classes: ['gym', 'classes'] as const,
  classesByDate: (date: string) => ['gym', 'classes', date] as const,
  clientClassHistories: ['gym', 'client-class-history'] as const,
  clientClassHistory: (clientId: string | number | null | undefined) => ['gym', 'client-class-history', clientId?.toString() ?? 'none'] as const,
  rosters: ['gym', 'rosters'] as const,
  roster: (classId: string | null | undefined) => ['gym', 'rosters', classId ?? 'none'] as const,
  coachAvailability: ['gym', 'coach-availability'] as const,
  coachAvailabilityByDate: (date: string) => ['gym', 'coach-availability', date] as const,
  ptRequests: ['gym', 'pt-requests'] as const,
};

export function decorateClient(client: any): ClientRecord {
  const ledger = sortClientPackages((client.client_packages || []) as ClientPackageRow[]);

  return {
    ...client,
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
    id: client.id.toString(),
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

export async function fetchClientClassHistory(clientId: string | number): Promise<ClientClassHistoryRecord[]> {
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
      const classData = Array.isArray(attendanceRow.classes) ? attendanceRow.classes[0] : attendanceRow.classes;
      const clientPackageData = Array.isArray(attendanceRow.client_packages) ? attendanceRow.client_packages[0] : attendanceRow.client_packages;
      const packageData = Array.isArray(clientPackageData?.packages) ? clientPackageData?.packages[0] : clientPackageData?.packages;

      return {
        id: attendanceRow.id.toString(),
        classId: attendanceRow.class_id.toString(),
        clientPackageId: attendanceRow.client_package_id!.toString(),
        title: classData?.title ?? 'Class',
        classType: classData?.class_type ?? 'Class',
        scheduledDate: classData?.scheduled_date ?? '',
        startTime: classData?.start_time ?? '',
        packageName: packageData?.name ?? 'Unknown package',
        serviceType: packageData?.service_type ?? null,
      };
    })
    .sort((a, b) => {
      const aTime = dayjs(`${a.scheduledDate}T${a.startTime}`).valueOf();
      const bTime = dayjs(`${b.scheduledDate}T${b.startTime}`).valueOf();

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
  return (data ?? []) as PackageRow[];
}

export async function fetchClassesByDate(selectedDate: string): Promise<SessionType[]> {
  const { error: templateError } = await supabase.rpc('generate_classes_from_templates', {
    p_start_date: dayjs(selectedDate).subtract(14, 'day').format('YYYY-MM-DD'),
    p_end_date: dayjs(selectedDate).add(14, 'day').format('YYYY-MM-DD'),
  });

  if (templateError) {
    console.error('Template Schedule Error:', templateError.message);
  }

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
    const firstAttendee = session.attendance?.[0]?.clients as any;

    return {
      id: session.id.toString(),
      time: dayjs(`${selectedDate}T${session.start_time}`).format('h:mm A'),
      title: isPT && firstAttendee ? `${firstAttendee.first_name} ${firstAttendee.last_name}` : session.title,
      type: session.class_type,
      clientId: firstAttendee?.id?.toString(),
      checkedIn: !!session.attendance?.[0]?.checked_in_at,
    };
  });
}

export async function fetchCoachAvailabilityByDate(selectedDate: string): Promise<CoachAvailabilitySlot[]> {
  const startAt = dayjs(selectedDate).startOf('day');
  const endAt = startAt.add(1, 'day');
  const { data, error } = await supabase
    .from('coach_availability')
    .select('id, starts_at, ends_at')
    .eq('status', 'available')
    .gte('starts_at', startAt.toISOString())
    .lt('starts_at', endAt.toISOString())
    .order('starts_at', { ascending: true });

  if (error) throw error;

  return (data ?? []).map((slot) => ({
    id: slot.id.toString(),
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

export async function removeCoachAvailability(slotId: string): Promise<void> {
  const { error } = await supabase
    .from('coach_availability')
    .delete()
    .eq('id', slotId)
    .eq('status', 'available');

  if (error) throw error;
}

export async function fetchPendingPTRequests(): Promise<AdminPTRequest[]> {
  const { error: finalizeError } = await supabase.rpc('finalize_expired_pt_requests');
  if (finalizeError) throw finalizeError;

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
    const clientData = Array.isArray(row.clients) ? row.clients[0] : row.clients;
    return {
      id: row.id.toString(),
      clientId: row.client_id.toString(),
      clientName: `${clientData?.first_name ?? ''} ${clientData?.last_name ?? ''}`.trim() || 'Client',
      availabilitySlotId: row.availability_slot_id.toString(),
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
  requestId: string,
  decision: PTRequestDecision
): Promise<{ requestId: string; status: AdminPTRequest['status']; bookingId: string | null; creditRefunded: boolean }> {
  const { data, error } = await supabase.rpc('respond_to_pt_request', {
    p_request_id: Number(requestId),
    p_decision: decision,
  });

  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('The personal training request could not be updated.');

  return {
    requestId: row.request_id.toString(),
    status: row.request_status as AdminPTRequest['status'],
    bookingId: row.booking_id?.toString() ?? null,
    creditRefunded: row.credit_refunded,
  };
}

export async function fetchRoster(classId: string): Promise<RosterItem[]> {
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
    const clientData = attendanceRow.clients as any;
    const clientPackageData = attendanceRow.client_packages as any;
    const clientPackage = Array.isArray(clientPackageData) ? clientPackageData[0] : clientPackageData;
    const remainingAfter = typeof clientPackage?.classes_remaining === 'number' ? clientPackage.classes_remaining : null;
    const isUnlimited = isUnlimitedPackage(clientPackage?.packages);
    const checkedIn = !!attendanceRow.checked_in_at;
    let status: RosterStatus = attendanceRow.booking_id && !checkedIn
      ? 'reserved'
      : checkedIn
        ? 'checked_in'
        : 'no_active_package';

    if (checkedIn && isFirstClassFreePackage(clientPackage?.packages)) {
      status = 'first_class';
    } else if (checkedIn && !isUnlimited && remainingAfter === 0) {
      status = 'last_class';
    }

    return {
      id: attendanceRow.id.toString(),
      clientId: attendanceRow.client_id.toString(),
      name: `${clientData.first_name} ${clientData.last_name}`.trim(),
      checkedIn,
      clientPackageId: attendanceRow.client_package_id?.toString() ?? null,
      remainingAfter,
      isUnlimited,
      status,
    };
  });
}
