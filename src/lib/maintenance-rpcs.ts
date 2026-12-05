import { addGymDays } from '@/lib/date-time';
import { supabase } from '@/utils/supabase';

const TEMPLATE_GENERATION_TTL_MS = 15 * 60_000;
const EXPIRED_PT_REQUESTS_TTL_MS = 60_000;
const PAST_BOOKINGS_TTL_MS = 60_000;

type GeneratedWindow = {
  startDate: string;
  endDate: string;
  generatedAt: number;
};

const generatedTemplateWindows: GeneratedWindow[] = [];
const inFlightTemplateGenerations = new Map<string, Promise<void>>();

let lastExpiredPTFinalizeAt = 0;
let inFlightExpiredPTFinalize: Promise<void> | null = null;

const lastPastBookingsFinalizeByClient = new Map<number, number>();
const inFlightPastBookingsFinalizeByClient = new Map<number, Promise<void>>();

export async function ensureClassesGeneratedForDate(selectedDate: string): Promise<void> {
  const now = Date.now();
  const isAlreadyCovered = generatedTemplateWindows.some((window) => (
    now - window.generatedAt < TEMPLATE_GENERATION_TTL_MS
    && window.startDate <= selectedDate
    && selectedDate <= window.endDate
  ));

  if (isAlreadyCovered) return;

  const startDate = addGymDays(selectedDate, -14);
  const endDate = addGymDays(selectedDate, 14);
  const key = `${startDate}:${endDate}`;
  const existing = inFlightTemplateGenerations.get(key);
  if (existing) return existing;

  const task = (async () => {
    const { error } = await supabase.rpc('generate_classes_from_templates', {
      p_start_date: startDate,
      p_end_date: endDate,
    });

    if (error) {
      console.error('Template Schedule Error:', error.message);
      return;
    }

    generatedTemplateWindows.push({
      startDate,
      endDate,
      generatedAt: Date.now(),
    });
  })().finally(() => {
    inFlightTemplateGenerations.delete(key);
  });

  inFlightTemplateGenerations.set(key, task);
  return task;
}

export async function ensureExpiredPTRequestsFinalized(): Promise<void> {
  if (Date.now() - lastExpiredPTFinalizeAt < EXPIRED_PT_REQUESTS_TTL_MS) return;
  if (inFlightExpiredPTFinalize) return inFlightExpiredPTFinalize;

  const task = (async () => {
    const { error } = await supabase.rpc('finalize_expired_pt_requests');
    if (error) throw error;
    lastExpiredPTFinalizeAt = Date.now();
  })().finally(() => {
    inFlightExpiredPTFinalize = null;
  });

  inFlightExpiredPTFinalize = task;
  return task;
}

export async function ensurePastBookingsFinalized(clientId: number): Promise<void> {
  const lastCompletedAt = lastPastBookingsFinalizeByClient.get(clientId) ?? 0;
  if (Date.now() - lastCompletedAt < PAST_BOOKINGS_TTL_MS) return;

  const existing = inFlightPastBookingsFinalizeByClient.get(clientId);
  if (existing) return existing;

  const task = (async () => {
    const { error } = await supabase.rpc('finalize_my_past_bookings');
    if (error) throw error;
    lastPastBookingsFinalizeByClient.set(clientId, Date.now());
  })().finally(() => {
    inFlightPastBookingsFinalizeByClient.delete(clientId);
  });

  inFlightPastBookingsFinalizeByClient.set(clientId, task);
  return task;
}

export function resetMaintenanceRpcThrottles(): void {
  generatedTemplateWindows.length = 0;
  inFlightTemplateGenerations.clear();
  lastExpiredPTFinalizeAt = 0;
  inFlightExpiredPTFinalize = null;
  lastPastBookingsFinalizeByClient.clear();
  inFlightPastBookingsFinalizeByClient.clear();
}
