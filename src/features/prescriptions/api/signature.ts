import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getApiClient, requestHeaders } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';
import type { components } from '@/api/schema';
import { useActiveTenantId } from '@/api/session/session-store.ts';

export type Signature = components['schemas']['SignatureResponse'];

const signatureKey = ({ tenantId, profileId }: { tenantId: string | null; profileId: string }) => [
  tenantId,
  'prescription-signature',
  profileId,
];

/**
 * The doctor's stored signature, `null` when there is none. It is the most sensitive image in the
 * system (P10-63): read only when the section that shows it opens, never prefetched, never read again
 * by itself, and dropped from the cache the moment nothing shows it.
 */
export function useSignature(profileId: string) {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: signatureKey({ tenantId, profileId }),
    enabled: tenantId !== null,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const result = await getApiClient().GET('/api/v1/practitioners/{profileId}/signature', {
        params: { path: { profileId } },
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
  });
}

/** A signature changes what a prescription can be signed with: the template's warning and the specimen are read again. */
function useRefreshAfterChange() {
  const queryClient = useQueryClient();
  return ({ tenantId, profileId }: { tenantId: string; profileId: string }) => {
    void queryClient.invalidateQueries({
      queryKey: [tenantId, 'prescription-template', profileId],
    });
    void queryClient.invalidateQueries({
      queryKey: [tenantId, 'prescription-specimen', profileId],
    });
  };
}

/** Stores or replaces the signature. `currentPassword` is never kept anywhere. */
export function useStoreSignature() {
  const queryClient = useQueryClient();
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: async ({
      profileId,
      tenantId,
      imageBase64,
      currentPassword,
    }: {
      profileId: string;
      tenantId: string;
      imageBase64: string;
      currentPassword: string;
    }) => {
      const result = await getApiClient().PUT('/api/v1/practitioners/{profileId}/signature', {
        params: { path: { profileId } },
        body: { imageBase64, currentPassword },
        headers: requestHeaders({ tenantId }),
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
    onSuccess: (stored, { profileId, tenantId }) => {
      queryClient.setQueryData(signatureKey({ tenantId, profileId }), stored);
      refresh({ tenantId, profileId });
    },
  });
}

/** Removes a doctor's signature: their own, or (for `practitioners.manage`) anyone's, never read. */
export function useRemoveSignature() {
  const queryClient = useQueryClient();
  const refresh = useRefreshAfterChange();
  return useMutation({
    mutationFn: async ({ profileId, tenantId }: { profileId: string; tenantId: string }) => {
      const result = await getApiClient().DELETE('/api/v1/practitioners/{profileId}/signature', {
        params: { path: { profileId } },
        headers: requestHeaders({ tenantId }),
      });
      if (result.error !== undefined) throw networkError(new Error('Empty answer.'));
    },
    onSettled: (_data, error, { profileId, tenantId }) => {
      // Gone, or there was none (404): either way the signature is not there now.
      if (error === null) queryClient.setQueryData(signatureKey({ tenantId, profileId }), null);
      else {
        void queryClient.invalidateQueries({ queryKey: signatureKey({ tenantId, profileId }) });
      }
      refresh({ tenantId, profileId });
    },
  });
}
