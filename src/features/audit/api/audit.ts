import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { getApiClient } from '@/api/client.ts';
import { networkError, type ApiError } from '@/api/errors.ts';
import type { components, paths } from '@/api/schema';
import { useActiveTenantId } from '@/api/session/session-store.ts';

export type AuditEntry = components['schemas']['AuditLogEntryResponse'];
export type AuditAction = components['schemas']['AuditActionResponse'];

type SearchQuery = NonNullable<paths['/api/v1/audit-logs']['get']['parameters']['query']>;

export interface AuditFilters {
  from: string;
  to: string;
  actions: string[];
  /** '' is everyone. */
  actorMembershipId: string;
}

/**
 * Every read of the log is itself logged by the API (OP-3), so it is made only when the person asks:
 * once, and once per further page. Never again on focus or reconnect, never retried by itself, and not
 * kept once the screen is left.
 */
const LOGGED_READ = {
  gcTime: 0,
  staleTime: Infinity,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  retry: false,
  initialPageParam: '',
  getNextPageParam: (last: { meta: { nextCursor: string | null } }) =>
    last.meta.nextCursor ?? undefined,
} as const;

/** A `4xx` would answer the same again; anything else may work on another try. */
export const retryable = ({ status }: ApiError): boolean => status < 400 || status >= 500;

/** A search of the clinic's log: once per `round`. */
export function useAuditLog({ filters, round }: { filters: AuditFilters; round: number }) {
  const tenantId = useActiveTenantId();
  return useInfiniteQuery({
    ...LOGGED_READ,
    queryKey: [tenantId, 'audit', 'log', filters, round],
    enabled: tenantId !== null,
    queryFn: async ({ pageParam }) => {
      const { from, to, actions, actorMembershipId } = filters;
      const result = await getApiClient().GET('/api/v1/audit-logs', {
        params: {
          query: {
            from,
            to,
            // The keys come from `GET /audit-logs/actions`, which types them as any text.
            ...(actions.length > 0 && { action: actions as NonNullable<SearchQuery['action']> }),
            ...(actorMembershipId && { actorMembershipId }),
            ...(pageParam && { cursor: pageParam }),
          },
        },
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data;
    },
  });
}

/** Everything recorded about one patient. Mounted only after **Show access history** is pressed. */
export function useAccessLog(patientId: string) {
  const tenantId = useActiveTenantId();
  return useInfiniteQuery({
    ...LOGGED_READ,
    queryKey: [tenantId, 'audit', 'access', patientId],
    enabled: tenantId !== null,
    queryFn: async ({ pageParam }) => {
      const result = await getApiClient().GET('/api/v1/patients/{patientId}/access-log', {
        params: { path: { patientId }, query: pageParam ? { cursor: pageParam } : {} },
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data;
    },
  });
}

/** What can be filtered on. Not a logged read; the list does not change while signed in. */
export function useAuditActions() {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: [tenantId, 'audit', 'actions'],
    enabled: tenantId !== null,
    staleTime: Infinity,
    queryFn: async () => {
      const result = await getApiClient().GET('/api/v1/audit-logs/actions');
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
  });
}
