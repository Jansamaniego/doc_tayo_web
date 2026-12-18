import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getApiClient, requestHeaders } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';
import type { components } from '@/api/schema';

export type ShareLink = components['schemas']['PrescriptionShareLinkResponse'];

const linkKey = ({ tenantId, encounterId }: { tenantId: string; encounterId: string }) => [
  tenantId,
  'prescription-share-link',
  encounterId,
];

/**
 * The prescription's active share link, or `null` (plans/10-prescription-sharing.md, 10.20). Its URL
 * opens the prescription without signing in, so it is read only while the share-link dialog is open
 * and dropped the moment the dialog closes (PS-4).
 */
export function useShareLink({ tenantId, encounterId }: { tenantId: string; encounterId: string }) {
  return useQuery({
    queryKey: linkKey({ tenantId, encounterId }),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<ShareLink | null> => {
      const result = await getApiClient().GET(
        '/api/v1/encounters/{encounterId}/prescription/share-link',
        { params: { path: { encounterId } }, headers: requestHeaders({ tenantId }) },
      );
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data ?? null;
    },
  });
}

/** Makes the link, or answers the active one: the API never makes a second while one is active. */
export function useCreateShareLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ tenantId, encounterId }: { tenantId: string; encounterId: string }) => {
      const result = await getApiClient().POST(
        '/api/v1/encounters/{encounterId}/prescription/share-link',
        { params: { path: { encounterId } }, headers: requestHeaders({ tenantId }) },
      );
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: (link, variables) => {
      queryClient.setQueryData(linkKey(variables), link);
    },
  });
}

/** The link stops opening at once. A `404` means it was already gone: the dialog reads it again. */
export function useRevokeShareLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ tenantId, encounterId }: { tenantId: string; encounterId: string }) => {
      await getApiClient().DELETE('/api/v1/encounters/{encounterId}/prescription/share-link', {
        params: { path: { encounterId } },
        headers: requestHeaders({ tenantId }),
      });
    },
    onSuccess: (_answer, variables) => {
      queryClient.setQueryData(linkKey(variables), null);
    },
    onError: (_error, variables) => {
      void queryClient.invalidateQueries({ queryKey: linkKey(variables) });
    },
  });
}
