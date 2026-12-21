import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { getApiClient } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';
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
 * Every search is itself logged by the API (OP-3), so it is made only when the person asks: once per
 * `round`, and once per further page. Never again on focus or reconnect, never retried by itself, and
 * not kept once the page is left.
 */
export function useAuditLog({ filters, round }: { filters: AuditFilters; round: number }) {
  const tenantId = useActiveTenantId();
  return useInfiniteQuery({
    queryKey: [tenantId, 'audit', 'log', filters, round],
    enabled: tenantId !== null,
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
    initialPageParam: '',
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
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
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
