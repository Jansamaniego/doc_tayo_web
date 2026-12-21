import { useMutation } from '@tanstack/react-query';

import { getApiClient, requestHeaders } from '@/api/client.ts';
import { asApiError, networkError } from '@/api/errors.ts';

export interface ExportRequest {
  /** The clinic the dialog was opened in: another one is refused. */
  tenantId: string;
  currentPassword: string;
  includeMedicalRecords: boolean;
}

export interface ExportedFile {
  blob: Blob;
  /** The server's name for the file, when it sent one. */
  fileName: string | undefined;
}

/**
 * The clinic's data as a ZIP. Three attempts a day, each logged and mailed to every owner: never
 * repeated by itself. `gcTime: 0` so the password does not stay in the mutation cache.
 */
export function useClinicExport() {
  return useMutation({
    gcTime: 0,
    retry: false,
    mutationFn: async ({ tenantId, ...body }: ExportRequest): Promise<ExportedFile> => {
      let result;
      try {
        result = await getApiClient().POST('/api/v1/tenant/export', {
          body,
          headers: requestHeaders({ tenantId }),
          parseAs: 'blob',
        });
      } catch (error) {
        // A download that breaks off fails while the body is read, outside the client's handling.
        throw asApiError(error);
      }
      // The contract types the file as text; `parseAs` makes it a Blob.
      const blob: unknown = result.data;
      if (!(blob instanceof Blob)) throw networkError(new Error('Empty answer.'));
      const disposition = result.response.headers.get('content-disposition') ?? '';
      return { blob, fileName: /filename="([^"]+)"/.exec(disposition)?.[1] };
    },
  });
}
