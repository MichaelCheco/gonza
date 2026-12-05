import { createClient } from 'npm:@supabase/supabase-js@2.106.2';

type RequestStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired';

type PTRequestRecord = {
  id: number;
  client_id: number;
  admin_user_id: string;
  starts_at: string;
  status: RequestStatus;
};

type WebhookPayload = {
  type: 'INSERT' | 'UPDATE';
  table: 'pt_booking_requests';
  schema: 'public';
  record: PTRequestRecord;
  old_record: PTRequestRecord | null;
};

type ExpoPushTicket = {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
};

const DEFAULT_GYM_TIMEZONE = 'America/Los_Angeles';

const formatStartsAt = (startsAtIso: string, timezone: string) => {
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  };

  try {
    return new Date(startsAtIso).toLocaleString('en-US', {
      ...options,
      timeZone: timezone,
    });
  } catch {
    return new Date(startsAtIso).toLocaleString('en-US', {
      ...options,
      timeZone: DEFAULT_GYM_TIMEZONE,
    });
  }
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const webhookSecret = Deno.env.get('PUSH_WEBHOOK_SECRET');
  if (!webhookSecret || request.headers.get('x-webhook-secret') !== webhookSecret) {
    return json({ error: 'Unauthorized' }, 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) return json({ error: 'Supabase secrets are missing' }, 500);

  const payload = await request.json() as WebhookPayload;
  const record = payload.record;
  const isNewRequest = payload.type === 'INSERT' && record.status === 'pending';
  const isDecision = payload.type === 'UPDATE'
    && payload.old_record?.status === 'pending'
    && (record.status === 'accepted' || record.status === 'declined');

  if (!isNewRequest && !isDecision) return json({ skipped: true });

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: requestData, error: requestError } = await admin
    .from('pt_booking_requests')
    .select('id, starts_at, status, admin_user_id, clients(user_id, first_name, last_name)')
    .eq('id', record.id)
    .single();

  if (requestError || !requestData) {
    console.error('Could not load PT request for push', requestError);
    return json({ error: 'Request not found' }, 404);
  }

  const clientData = Array.isArray(requestData.clients)
    ? requestData.clients[0]
    : requestData.clients;
  const recipientUserId = isNewRequest ? requestData.admin_user_id : clientData?.user_id;
  if (!recipientUserId) return json({ skipped: true, reason: 'Recipient has no Auth user' });

  const { data: tokens, error: tokensError } = await admin
    .from('push_tokens')
    .select('id, expo_push_token')
    .eq('user_id', recipientUserId);

  if (tokensError) {
    console.error('Could not load push tokens', tokensError);
    return json({ error: 'Push tokens unavailable' }, 500);
  }

  if (!tokens?.length) return json({ skipped: true, reason: 'No registered devices' });

  const { data: settingsData, error: settingsError } = await admin
    .from('gym_settings')
    .select('timezone')
    .eq('id', true)
    .maybeSingle();

  if (settingsError) {
    console.error('Could not load gym_settings timezone, falling back to default', settingsError);
  }

  const gymTimezone = settingsData?.timezone || DEFAULT_GYM_TIMEZONE;
  const clientName = `${clientData?.first_name ?? ''} ${clientData?.last_name ?? ''}`.trim() || 'A client';
  const startsAt = formatStartsAt(requestData.starts_at, gymTimezone);
  const title = isNewRequest
    ? 'New PT booking request'
    : requestData.status === 'accepted' ? 'PT request accepted' : 'PT request declined';
  const body = isNewRequest
    ? `${clientName} requested ${startsAt}.`
    : requestData.status === 'accepted'
      ? `Your personal training session for ${startsAt} is booked.`
      : `Your personal training request for ${startsAt} was declined. Your credit was returned.`;
  const url = isNewRequest ? `/requests?requestId=${requestData.id}` : '/bookings';
  const expoAccessToken = Deno.env.get('EXPO_ACCESS_TOKEN');
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(expoAccessToken ? { Authorization: `Bearer ${expoAccessToken}` } : {}),
    },
    body: JSON.stringify(tokens.map((token) => ({
      to: token.expo_push_token,
      sound: 'default',
      channelId: 'booking-requests',
      title,
      body,
      data: { url, requestId: requestData.id.toString() },
    }))),
  });
  const result = await response.json() as { data?: ExpoPushTicket[] };

  if (!response.ok) {
    console.error('Expo push request failed', response.status, result);
    return json({ error: 'Expo push request failed' }, 502);
  }

  const invalidTokenIds = (result.data ?? [])
    .map((ticket, index) => ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered'
      ? tokens[index]?.id
      : null)
    .filter((id): id is number => typeof id === 'number');

  if (invalidTokenIds.length) {
    const { error: cleanupError } = await admin.from('push_tokens').delete().in('id', invalidTokenIds);
    if (cleanupError) console.error('Invalid push token cleanup failed', cleanupError);
  }

  return json({ sent: tokens.length, invalidTokensRemoved: invalidTokenIds.length });
});
