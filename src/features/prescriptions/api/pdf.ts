import { useMutation } from '@tanstack/react-query';

import { getApiClient } from '@/api/client.ts';
import { networkError } from '@/api/errors.ts';

/**
 * The issued prescription as a PDF, asked for only when the person presses Share or Download. Each
 * request is written to the clinic's audit log, so it is never made in advance or repeated by
 * itself, and the file is not kept: `gcTime: 0` drops it from the mutation cache at once
 * (plans/10-prescription-sharing.md PS-2).
 */
export function usePrescriptionPdf() {
  return useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: async (encounterId: string): Promise<Blob> => {
      const result = await getApiClient().GET('/api/v1/encounters/{encounterId}/prescription/pdf', {
        params: { path: { encounterId } },
        parseAs: 'blob',
      });
      if (!result.data) throw networkError(new Error('Empty answer.'));
      return result.data;
    },
  });
}
