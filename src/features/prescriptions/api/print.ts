import { useQuery } from '@tanstack/react-query';

import { getApiClient } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';
import type { components } from '@/api/schema';
import { useActiveTenantId } from '@/api/session/session-store.ts';

export type PrescriptionPrint = components['schemas']['PrescriptionPrintDocumentResponse'];

/**
 * The prescription as a document to print. Every read is written to the clinic's audit log and holds
 * patient data (and maybe the signature image), so it is read only when the print page opens: never
 * again on focus, never retried by itself (a `500` can mean the log could not be written), and
 * dropped from the cache the moment the page is left (plans/10-consultations.md, P10-52, P10-63).
 */
export function usePrescriptionPrint(encounterId: string) {
  const tenantId = useActiveTenantId();
  return useQuery({
    queryKey: [tenantId, 'prescription-print', encounterId],
    enabled: tenantId !== null,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async () => {
      const result = await getApiClient().GET(
        '/api/v1/encounters/{encounterId}/prescription/print',
        { params: { path: { encounterId } } },
      );
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
  });
}
