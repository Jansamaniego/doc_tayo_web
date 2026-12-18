import { useMutation, useQuery } from '@tanstack/react-query';

import { getApiClient } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';
import type { components } from '@/api/schema';

export type SharedPrescription = components['schemas']['SharedPrescriptionResponse'];

/**
 * A prescription opened from its share link, with no sign-in (plans/10-prescription-sharing.md, 10.21).
 * The client sends no session and no clinic to a public route. Every open is logged for the clinic,
 * and the answer is patient data, so it is read once, never again by itself, and not kept (PS-10).
 */
export function useSharedPrescription(token: string) {
  return useQuery({
    queryKey: ['public', 'shared-prescription', token],
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async (): Promise<SharedPrescription> => {
      const result = await getApiClient().GET('/api/v1/public/prescriptions/{token}', {
        params: { path: { token } },
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data.data;
    },
  });
}

/** Its PDF, on press only (each download is logged), not kept (PS-2). */
export function useSharedPrescriptionPdf() {
  return useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: async (token: string): Promise<Blob> => {
      const result = await getApiClient().GET('/api/v1/public/prescriptions/{token}/pdf', {
        params: { path: { token } },
        parseAs: 'blob',
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data;
    },
  });
}
