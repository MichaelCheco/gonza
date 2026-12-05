import { useQuery } from '@tanstack/react-query';

import { clientQueryKeys, fetchClientGymSettings } from '@/lib/client-queries';
import { DEFAULT_GYM_TIMEZONE } from '@/lib/date-time';

export function useGymTimezone() {
  const settingsQuery = useQuery({
    queryKey: clientQueryKeys.settings,
    queryFn: fetchClientGymSettings,
    staleTime: 5 * 60_000,
  });

  return settingsQuery.data?.timezone ?? DEFAULT_GYM_TIMEZONE;
}
