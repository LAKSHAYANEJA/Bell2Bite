import { useCallback } from 'react';
import type {
  EventIngestResponse,
  FoodInteractionEventInput,
  MeResponse,
} from '@bell2bite/contracts';
import { apiClient } from '../lib/api';

/**
 * Emits coarse CRAVEGRAPH telemetry only when the user has explicitly granted
 * analytics_consent on their authoritative server profile. Core API also enforces
 * consent server-side. Failures are non-blocking.
 */
export function useAnalyticsCapture(me?: MeResponse) {
  const captureEvent = useCallback(
    async (
      input: FoodInteractionEventInput
    ): Promise<EventIngestResponse | null> => {
      if (!me?.consent.analytics_consent) {
        return {
          recorded: false,
          event_id: null,
          reason: 'analytics_consent_not_granted',
          time_bucket: null,
          coarse_area: input.coarse_area,
        };
      }
      try {
        return await apiClient.cravegraph.recordEvent(input);
      } catch {
        return null;
      }
    },
    [me?.consent.analytics_consent]
  );

  return { captureEvent };
}
